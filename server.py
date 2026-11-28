"""GreenLeague — shared, self-hosted riichi scorebook."""
import argparse
import json
import mimetypes
import os
import sqlite3
import unicodedata
import uuid
from contextlib import closing
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

BASE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("GREENLEAGUE_DATA", BASE / "data"))
PUBLIC = BASE / "public"
RULES = {"3": {"start": 35000, "uma": [30, 0, -30]}, "4": {"start": 25000, "uma": [30, 10, -10, -30]}}
# Minimum rank points, rank name, and participation bonus per ranked game.
LEVELS = [
    [0, "初心", 18], [100, "筑根初入", 15], [250, "筑根巅峰", 12],
    [450, "心转手初入", 10], [700, "心转手巅峰", 8], [1000, "上层初入", 6],
    [1400, "上层巅峰", 4], [2000, "鬼神", 2],
]
YAKU = ["国士无双", "四暗刻", "大三元", "字一色", "绿一色", "清老头", "小四喜", "大四喜", "四杠子",
        "九莲宝灯", "天和", "地和", "国士无双十三面", "四暗刻单骑", "纯正九莲宝灯"]
DOUBLE_YAKU = {"国士无双十三面", "四暗刻单骑", "大四喜", "纯正九莲宝灯"}
YAKU_VALUES = {name: 2 if name in DOUBLE_YAKU else 1 for name in YAKU}
# A single completed hand cannot contain two members of the same group.
EXCLUSIVE_GROUPS = [
    ("四暗刻", "四暗刻单骑"), ("天和", "地和", "四杠子"),
    ("大三元", "小四喜", "大四喜", "绿一色", "清老头"),
    ("字一色", "清老头", "绿一色"),
]
SPECIAL_HANDS = {"国士无双", "国士无双十三面", "九莲宝灯", "纯正九莲宝灯"}
CONFLICTS = {name: [other for other in YAKU if other != name
                    and (any(name in group and other in group for group in EXCLUSIVE_GROUPS)
                         or (bool({name, other} & SPECIAL_HANDS)
                             and not {name, other} & {"天和", "地和"}))]
             for name in YAKU}
SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS player(id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS game(id INTEGER PRIMARY KEY, mode TEXT NOT NULL, size INTEGER NOT NULL, time TEXT NOT NULL, token TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS result(game INTEGER REFERENCES game(id), player INTEGER REFERENCES player(id), seat INTEGER NOT NULL,
 score INTEGER NOT NULL, place INTEGER NOT NULL, pt10 INTEGER NOT NULL, PRIMARY KEY(game,player), UNIQUE(game,seat));
CREATE TABLE IF NOT EXISTS award(id INTEGER PRIMARY KEY, game INTEGER REFERENCES game(id), player INTEGER REFERENCES player(id), yaku TEXT NOT NULL, token TEXT UNIQUE NOT NULL);
"""


def connect(demo=False):
    con = sqlite3.connect(DATA / ("demo.sqlite3" if demo else "league.sqlite3"), timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    return con


def check(condition, msg):
    if not condition:
        raise ValueError(msg)


def namekey(name):
    return unicodedata.normalize("NFKC", name).strip().casefold()


def add_player(con, name):
    check(isinstance(name, str), "请输入雀士名。")
    name = name.strip()
    check(0 < len(name) <= 24 and not any(unicodedata.category(c).startswith("C") for c in name), "雀士名须为 1 至 24 个可见字符。")
    try:
        return con.execute("INSERT INTO player(name,key) VALUES(?,?)", (name, namekey(name))).lastrowid
    except sqlite3.IntegrityError:
        raise ValueError("这个名字已被使用，请换一个。") from None


def token_of(body):
    try:
        return str(uuid.UUID(body.get("token", "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("提交标识无效，请重新打开表单。") from None


def add_award(con, game, player, yaku, token):
    # Legacy submissions and rows contain a single name.
    parts = [yaku] if isinstance(yaku, str) else yaku
    check(isinstance(parts, list) and 0 < len(parts) <= len(YAKU), "请为本次和牌至少选择一个牌型。")
    check(all(isinstance(y, str) and y in YAKU_VALUES for y in parts), "役满牌型无效。")
    check(len(set(parts)) == len(parts), "同一和牌中不能重复计算相同牌型。")
    for y in parts:
        check(not set(parts).intersection(CONFLICTS[y]), f"{y} 与所选牌型无法复合。")
    yaku = "＋".join(parts)
    check(type(game) is int and type(player) is int and con.execute(
        "SELECT 1 FROM result WHERE game=? AND player=?", (game, player)).fetchone(), "请选择本局参赛雀士。")
    return con.execute("INSERT INTO award(game,player,yaku,token) VALUES(?,?,?,?)", (game, player, yaku, token)).lastrowid


def add_game(con, b):
    token = token_of(b)
    old = con.execute("SELECT id FROM game WHERE token=?", (token,)).fetchone()
    if old:
        return old[0]
    players, scores, mode = b.get("players"), b.get("scores"), b.get("mode")
    check(isinstance(players, list) and len(players) in (3, 4), "请选择三名或四名雀士。")
    size = len(players)
    check(all(type(p) is int for p in players) and len(set(players)) == size, "同一位雀士不能重复入座。")
    check(all(con.execute("SELECT 1 FROM player WHERE id=?", (p,)).fetchone() for p in players), "雀士不存在。")
    check(mode in ("ranked", "cup"), "场别无效。")
    rule = RULES[str(size)]
    check(isinstance(scores, list) and len(scores) == size - 1 and all(type(s) is int and s % 100 == 0 and abs(s) <= 9999900 for s in scores), "点数须为有效的整百数。")
    scores = [*scores, size * rule["start"] - sum(scores)]
    check(abs(scores[-1]) <= 9999900, "自动补全的末家点数超出范围。")
    order = sorted(range(size), key=lambda i: -scores[i])
    game = con.execute("INSERT INTO game(mode,size,time,token) VALUES(?,?,?,?)",
        (mode, size, datetime.now(timezone.utc).isoformat(), token)).lastrowid
    for index, seat in enumerate(order):
        pt10 = (scores[seat] - rule["start"]) // 100 + rule["uma"][index] * 10
        con.execute("INSERT INTO result VALUES(?,?,?,?,?,?)", (game, players[seat], seat, scores[seat], index + 1, pt10))
    awards = b.get("awards", [])
    check(isinstance(awards, list) and len(awards) <= 100, "役满记录无效。")
    for index, a in enumerate(awards):
        check(isinstance(a, dict), "役满记录无效。")
        add_award(con, game, a.get("player"), a.get("yaku"), f"{token}/{index}")
    return game


def snapshot(con):
    players = [dict(p) for p in con.execute("SELECT id,name FROM player ORDER BY id")]
    games = {g["id"]: {**dict(g), "results": []} for g in con.execute("SELECT id,mode,size,time FROM game ORDER BY id DESC")}
    for r in con.execute("SELECT * FROM result ORDER BY game,place"):
        games[r["game"]]["results"].append({k: r[k] for k in ("player", "seat", "score", "place", "pt10")})
    awards = [dict(a) for a in con.execute("SELECT id,game,player,yaku FROM award ORDER BY id DESC")]
    for a in awards:
        a["parts"] = a["yaku"].split("＋")
        a["multiple"] = sum(YAKU_VALUES[y] for y in a["parts"])
    return {"players": players, "games": list(games.values()), "awards": awards,
            "rules": RULES, "levels": LEVELS, "yaku": YAKU,
            "yakuValues": YAKU_VALUES, "yakuConflicts": CONFLICTS}


def initialize(demo):
    with closing(connect(demo)) as con, con:
        con.executescript(SCHEMA)


class Handler(SimpleHTTPRequestHandler):
    def reply(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def api(self, write):
        parts = urlsplit(self.path).path.strip("/").split("/")
        demo = len(parts) == 3 and parts[1] == "demo"
        if len(parts) != (3 if demo else 2) or parts[0] != "api":
            return self.reply(404, {"error": "接口不存在。"})
        try:
            with closing(connect(demo)) as con, con:
                if not write and parts[-1] == "state":
                    con.execute("BEGIN")
                    return self.reply(200, snapshot(con))
                if not write or parts[-1] not in ("players", "games", "awards"):
                    return self.reply(404, {"error": "接口不存在。"})
                check(self.headers.get("Content-Type", "").split(";")[0] == "application/json", "仅接受 JSON 请求。")
                length = int(self.headers.get("Content-Length", 0))
                check(0 < length <= 65536, "提交内容过大或为空。")
                b = json.loads(self.rfile.read(length))
                check(isinstance(b, dict), "提交格式无效。")
                con.execute("BEGIN IMMEDIATE")
                if parts[-1] == "players":
                    key = add_player(con, b.get("name"))
                elif parts[-1] == "games":
                    key = add_game(con, b)
                else:
                    token = token_of(b)
                    old = con.execute("SELECT id FROM award WHERE token=?", (token,)).fetchone()
                    key = old[0] if old else add_award(con, b.get("game"), b.get("player"), b.get("yaku"), token)
                con.commit()
                return self.reply(201, {"id": key})
        except (ValueError, UnicodeError) as exc:
            self.reply(400, {"error": str(exc)})
        except sqlite3.Error:
            self.reply(503, {"error": "暂时无法读写数据库，请重试。"})

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self.api(False)
        return super().do_GET()

    def do_POST(self):
        self.api(True)

    def list_directory(self, path):
        self.send_error(404)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    DATA.mkdir(parents=True, exist_ok=True)
    for sample in (False, True):
        initialize(sample)
    mimetypes.add_type("text/javascript", ".js")
    server = ThreadingHTTPServer((args.host, args.port), partial(Handler, directory=str(PUBLIC)))
    print(f"GreenLeague  http://{args.host}:{server.server_port}", flush=True)
    server.serve_forever()
