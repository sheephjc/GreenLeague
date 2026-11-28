import { awardArtwork } from "./award-art.js";
import { stats, ranked, percentile, level, metricNames } from "./stats.js";
import { icon } from "./icons.js";
const app = document.querySelector("#app"),
  modal = document.querySelector("#modal"),
  notice = document.querySelector("#notice");
const demo = new URLSearchParams(location.search).get("demo") === "1",
  api = "/api/" + (demo ? "demo/" : "");
const navs = [
  ["home", "联赛总览", "grid"],
  ["players", "雀士档案", "people"],
  ["games", "对局记录", "history"],
  ["ranks", "排行榜", "chart"],
  ["hall", "役满殿堂", "medal"],
];
let state,
  players,
  games,
  draft,
  pageName = "",
  pageKey = "",
  filters = {},
  timer;
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const fmt = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 1 }),
  signed = (v) => (v > 0 ? "+" : "") + fmt(v);
const sizeName = (n) => (n === 3 ? "三麻" : "四麻"),
  modeName = (m) => (m === "cup" ? "鬼神杯" : "段位场");
const modes = [
    ["ranked", "段位场"],
    ["cup", "鬼神杯"],
  ],
  sizes = [
    [4, "四麻"],
    [3, "三麻"],
  ];
const date = (time, full = false) =>
  new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    ...(full ? { year: "numeric" } : {}),
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(time));
const hour = (time) =>
  new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(time));
const dataId = (id) => String(id).padStart(4, "0");
const name = (id) => esc(players.get(id)?.name || "");
const suit = (m) => (m === "cup" ? "gold" : "green");
const tag = (m) => '<span class="tag ' + suit(m) + '">' + modeName(m) + "</span>";
function ava(p) {
  const content = p.avatar
    ? `<img src="${api}avatar/${encodeURIComponent(p.avatar)}" alt="">`
    : esc(Array.from(p.name)[0] || "");
  return `<span class="avatar a${p.id % 6}" aria-hidden="true">${content}</span>`;
}
const norm = (s) => s.normalize("NFKC").trim().toLocaleLowerCase();
function matches(n, q) {
  let pos = 0;
  const text = norm(n);
  for (const c of norm(q)) {
    const next = text.indexOf(c, pos);
    if (next < 0) return false;
    pos = next + 1;
  }
  return true;
}
function token() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-");
}
async function refresh() {
  const res = await fetch(api + "state", { cache: "no-store" });
  if (!res.ok) throw Error("读取失败，请重试。");
  state = await res.json();
  players = new Map(state.players.map((p) => [p.id, p]));
  games = new Map(state.games.map((g) => [g.id, g]));
}
async function post(path, body) {
  const res = await fetch(api + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const r = await res.json();
  if (!res.ok) throw Error(r.error || "保存失败，请重试。");
  await refresh();
  return r.id;
}
function toast(text) {
  notice.textContent = text;
  notice.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => notice.classList.remove("show"), 2700);
}
function route() {
  return (location.hash.slice(1) || "home").split("/");
}
function to(hash) {
  if (location.hash === "#" + hash) render();
  else location.hash = hash;
}
const btn = (act, title, ic = "", cls = "btn") =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  act +
  '">' +
  (ic ? icon(ic) : "") +
  title +
  "</button>";
const empty = (msg, action = "") =>
  '<div class="empty">' + msg + (action ? "<div>" + action + "</div>" : "") + "</div>";
const section = (txt, ic, action = "") =>
  '<div class="sectionhead"><h2>' + icon(ic, 20) + txt + "</h2>" + action + "</div>";
const link = (target, label) => '<a class="textlink" href="#' + target + '">' + label + "</a>";
const buttonLink = (id, label) =>
  '<button class="textlink" data-game="' + id + '">' + label + "</button>";
const intro = (title, actions = "") =>
  '<div class="pagehead"><h1>' + title + '</h1><div class="actions">' + actions + "</div></div>";
const opts = (items, val) =>
  items
    .map(
      ([v, l]) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (String(v) === String(val) ? "selected" : "") +
        ">" +
        esc(l) +
        "</option>",
    )
    .join("");
const sel = (key, items, val, label) =>
  '<label class="select"><span class="sr">' +
  label +
  '</span><select data-filter="' +
  key +
  '">' +
  opts(items, val) +
  "</select>" +
  icon("chevron", 14) +
  "</label>";
const seg = (key, items, val) =>
  '<div class="seg">' +
  items
    .map(
      ([v, l]) =>
        '<button data-key="' +
        key +
        '" data-value="' +
        v +
        '" aria-pressed="' +
        (v == val) +
        '" class="' +
        (v == val ? "selected" : "") +
        '">' +
        l +
        "</button>",
    )
    .join("") +
  "</div>";
function modeControls() {
  return seg("mode", modes, filters.mode) + seg("size", sizes, filters.size);
}
function showValue(s, k) {
  if (!s.games) return "—";
  if (["first", "avoid", "p2", "p3", "p4"].includes(k)) return s[k].toFixed(1) + "%";
  if (k === "avg") return s[k].toFixed(2);
  if (k === "pt") return signed(s.pt);
  return fmt(["mean"].includes(k) ? Math.round(s[k]) : s[k]);
}
function fieldName(key) {
  return key === "avoid" ? (filters.size === 3 ? "避三率" : "避四率") : metricNames[key];
}
function ranklist(pool, key, limit = Infinity) {
  const rows = ranked(pool, key).slice(0, limit);
  if (!rows.length) return empty("有了首场成绩，就能看到排名。");
  return (
    '<div class="ranklist">' +
    rows
      .map((p, i) => {
        let place = i;
        while (place > 0 && rows[place - 1][key] === p[key]) place--;
        return (
          '<a class="rankrow" href="#player/' +
          p.id +
          "/" +
          filters.size +
          "/" +
          filters.mode +
          '"><span class="ranknum r' +
          (place + 1) +
          '">' +
          String(place + 1).padStart(2, "0") +
          "</span>" +
          ava(p) +
          '<span class="rankperson"><b>' +
          esc(p.name) +
          "</b><small>" +
          (filters.mode === "ranked" ? level(state, p.levelPt) : "鬼神杯") +
          " · " +
          p.games +
          ' 场</small></span><strong class="metric">' +
          showValue(p, key) +
          "</strong></a>"
        );
      })
      .join("") +
    "</div>"
  );
}
function history(list, limit = Infinity) {
  if (!list.length) return empty("暂无符合条件的对局。", btn("start", "开始对局", "plus", "textlink"));
  return (
    '<div class="history"><div class="histrow tablehead"><span>对局时间</span><span>场别</span><span>一位雀士</span><span>终局点数</span></div>' +
    list
      .slice(0, limit)
      .map((g) => {
        const r = g.results[0],
          p = players.get(r.player);
        return (
          '<button class="histrow" data-game="' +
          g.id +
          '" aria-label="查看第 ' +
          g.id +
          ' 场对局"><span class="when"><b>' +
          date(g.time) +
          "</b><small>" +
          hour(g.time) +
          '</small></span><span class="format">' +
          tag(g.mode) +
          "<small>" +
          sizeName(g.size) +
          '</small></span><span class="winner">' +
          ava(p) +
          "<b>" +
          esc(p.name) +
          '</b></span><strong class="score">' +
          fmt(r.score) +
          "</strong></button>"
        );
      })
      .join("") +
    "</div>"
  );
}
const multiLabel = (n) =>
  n === 1
    ? "役满"
    : n === 2
      ? "双倍役满"
      : new Intl.NumberFormat("zh-CN-u-nu-hanidec").format(n) + "倍役满";
function sampleAwards() {
  return state.yaku.map((y, i) => ({
    id: "sample-" + i,
    sample: true,
    parts: [y],
    multiple: state.yakuValues[y],
  }));
}
function awardDetails(a) {
  const g = a.sample
    ? { time: "2026-11-28T12:00:00+08:00", size: 4, mode: "ranked" }
    : games.get(a.game);
  return {
    recipient: a.sample ? "示例雀士" : name(a.player),
    date: date(g.time, true),
    format: sizeName(g.size) + modeName(g.mode),
    art: awardArtwork(a.parts, g.size),
  };
}
function awardsCards(list) {
  if (!list.length) return empty("首张役满奖状，将在这里收藏。");
  return (
    '<div class="awardgrid">' +
    list
      .map((a) => {
        const details = awardDetails(a);
        const names = a.parts.map((y) => `<span>${esc(y)}</span>`).join(" ");
        return `<button class="awardcard" style="--award-art:url('${details.art}')" data-cert="${a.id}">
      <span class="awardart"><span class="awardtier">${multiLabel(a.multiple)}</span><strong>${names}</strong></span>
      <span class="awardby"><b>${details.recipient}</b><time>${details.date}</time></span>
    </button>`;
      })
      .join("") +
    "</div>"
  );
}
function home() {
  const cups = state.games.filter((g) => g.mode === "cup").length;
  const counters = [
    ["tile", "累计对局", state.games.length, "场", "games"],
    ["people", "在册雀士", players.size, "位", "players"],
    ["trophy", "鬼神杯对局", cups, "场", "games/cup"],
    ["medal", "役满达成", state.awards.length, "次", "hall"],
  ];
  const pool = stats(state, filters.size, "ranked");
  return (
    '<section class="hero"><div class="herocopy"><div class="hero-brand">GreenLeague</div><h1>联赛总览</h1><p>' +
    "格林兰庭日麻联赛" +
    '</p><div class="actions">' +
    btn("start", "开始对局", "plus", "btn ivory") +
    btn("new", "新建雀士", "person", "btn ghost") +
    "</div></div></section>" +
    '<div class="counters">' +
    counters
      .map(
        ([ic, label, n, unit, target], i) =>
          '<a class="counter tone' +
          i +
          '" href="#' +
          target +
          '"><span class="countericon">' +
          icon(ic, 24) +
          '</span><span><span class="counterlabel">' +
          label +
          '</span><span class="count"><b>' +
          fmt(n) +
          "</b><small>" +
          unit +
          "</small></span></span></a>",
      )
      .join("") +
    "</div>" +
    '<div class="dashboard"><section class="panel">' +
    section("近期对局", "history", link("games", "全部记录")) +
    history(state.games, 5) +
    '</section><section class="panel">' +
    section("段位场排行", "trophy", seg("size", sizes, filters.size)) +
    '<div class="rankcap"><span>雀士</span><span>总分 PT</span></div>' +
    ranklist(pool, "pt", 4) +
    '<div class="panelbottom">' +
    link("ranks/" + filters.size, "完整排行榜") +
    "</div></section></div>" +
    '<section class="hallpreview">' +
    section("役满殿堂", "medal", link("hall", "全部奖状")) +
    awardsCards(state.awards.slice(0, 3)) +
    "</section>"
  );
}
function searchBox(hint) {
  return (
    '<label class="search">' +
    icon("search", 17) +
    '<input id="list-search" type="search" placeholder="' +
    hint +
    '" aria-label="' +
    hint +
    '" value="' +
    esc(filters.q) +
    '"></label>'
  );
}
function playerCards() {
  const list = stats(state, filters.size, filters.mode).filter((p) => matches(p.name, filters.q));
  return list.length
    ? '<div class="playergrid">' +
        list
          .map(
            (p) =>
              '<a class="playercard" href="#player/' +
              p.id +
              "/" +
              filters.size +
              "/" +
              filters.mode +
              '"><div>' +
              ava(p) +
              "<b>" +
              esc(p.name) +
              "</b></div><span>" +
              (filters.mode === "ranked" ? level(state, p.levelPt) : "鬼神杯") +
              "</span><p>" +
              p.games +
              " 场 <strong>" +
              signed(p.pt) +
              " PT</strong></p></a>",
          )
          .join("") +
        "</div>"
    : empty("暂无匹配的雀士。", btn("new", "新建雀士", "person", "textlink"));
}
function gamesList() {
  const list = state.games.filter(
    (g) =>
      (filters.mode === "all" || g.mode === filters.mode) &&
      (filters.size === "all" || g.size === filters.size) &&
      g.results.some((r) => matches(players.get(r.player).name, filters.q)),
  );
  const max = Math.max(1, Math.ceil(list.length / 20));
  filters.page = Math.min(filters.page, max);
  return (
    history(list.slice((filters.page - 1) * 20, filters.page * 20)) +
    (max > 1
      ? '<div class="pagination"><button data-pg="-1" ' +
        (filters.page === 1 ? "disabled" : "") +
        ">上一页</button><span>" +
        filters.page +
        " / " +
        max +
        '</span><button data-pg="1" ' +
        (filters.page === max ? "disabled" : "") +
        ">下一页</button></div>"
      : "")
  );
}
function leaderboard() {
  const keys = Object.keys(metricNames).filter(
    (k) => (filters.mode === "ranked" || k !== "levelPt") && (filters.size === 4 || k !== "p4"),
  );
  if (!keys.includes(filters.metric)) filters.metric = "pt";
  return (
    intro("排行榜") +
    '<div class="toolbar">' +
    modeControls() +
    sel(
      "metric",
      keys.map((k) => [k, fieldName(k)]),
      filters.metric,
      "排名指标",
    ) +
    '</div><section class="panel">' +
    section(modeName(filters.mode) + " · " + sizeName(filters.size), "trophy") +
    '<div class="rankcap"><span>名次 / 雀士</span><span>' +
    fieldName(filters.metric) +
    "</span></div>" +
    ranklist(stats(state, filters.size, filters.mode), filters.metric) +
    "</section>"
  );
}
function render() {
  if (!state) return;
  const [pg, id, size, mode] = route();
  pageName = pg;
  if (pageKey !== location.hash) {
    pageKey = location.hash;
    filters = { mode: "ranked", size: 4, q: "", metric: "pt", page: 1 };
    if (pg === "games") {
      filters.mode = id === "cup" ? "cup" : "all";
      filters.size = "all";
    }
    if (pg === "player") {
      filters.size = Number(size) === 3 ? 3 : 4;
      filters.mode = mode === "cup" ? "cup" : "ranked";
    }
    if (pg === "ranks") filters.size = Number(id) === 3 ? 3 : 4;
    window.scrollTo(0, 0);
  }
  if (!filters.size) filters = { mode: "ranked", size: 4, q: "", metric: "pt", page: 1 };
  const active = pg === "player" ? "players" : pg;
  document.querySelector("nav").innerHTML = navs
    .map(
      ([key, label, ic]) =>
        '<a href="#' +
        key +
        '" ' +
        (key === active ? 'class="active" aria-current="page"' : "") +
        ">" +
        icon(ic, 16) +
        label +
        "</a>",
    )
    .join("");
  const rule = $(".rulebtn");
  rule.innerHTML = icon("book", 16) + "<span>计分规则</span>";
  rule.setAttribute("aria-label", "计分规则");
  let content;
  if (pg === "players")
    content =
      intro("雀士档案", btn("new", "新建雀士", "person", "btn primary")) +
      '<div class="toolbar">' +
      searchBox("搜索雀士名") +
      modeControls() +
      '</div><div id="listing">' +
      playerCards() +
      "</div>";
  else if (pg === "games")
    content =
      intro("对局记录", btn("start", "开始对局", "plus", "btn primary")) +
      '<div class="toolbar">' +
      searchBox("按雀士名搜索") +
      sel("mode", [["all", "全部场别"], ...modes], filters.mode, "场别") +
      sel("size", [["all", "全部人数"], ...sizes], filters.size, "人数") +
      '</div><section class="panel" id="listing">' +
      gamesList() +
      "</section>";
  else if (pg === "ranks") content = leaderboard();
  else if (pg === "hall")
    content =
      intro("役满殿堂", btn("award", "登记役满", "plus", "btn primary")) +
      awardsCards(state.awards) +
      `<details class="samplegallery"${app.querySelector(".samplegallery[open]") ? " open" : ""}>
        <summary><h2>${icon("medal", 20)}役满图鉴</h2>${icon("chevron", 18)}</summary>
        ${awardsCards(sampleAwards())}
      </details>`;
  else if (pg === "player") content = profile(Number(id));
  else content = home();
  document.title =
    (pg === "player" && players.has(Number(id))
      ? players.get(Number(id)).name
      : navs.find((n) => n[0] === active)?.[1] || "联赛总览") + " · GreenLeague";
  app.innerHTML = content + "<footer><span>" + icon("tile", 16) + " GreenLeague</span></footer>";
}
function setFilter(key, val) {
  filters[key] = key === "size" && val !== "all" ? Number(val) : val;
  if (key === "mode" && val === "cup") filters.size = 3;
  filters.page = 1;
  if (pageName === "player" && (key === "mode" || key === "size"))
    to("player/" + route()[1] + "/" + filters.size + "/" + filters.mode);
  else render();
}
function trend(s, key, size) {
  const data = s.series.slice(-30),
    w = 480,
    h = 155,
    x0 = 52,
    y0 = 12,
    ww = 409,
    hh = 102;
  if (!data.length) return empty("完成一场对局后显示走势。");
  const vals = data.map((d) => d[key]),
    isPlace = key === "place";
  const lo = isPlace ? 1 : Math.floor(Math.min(...vals) / 5000) * 5000,
    hi = isPlace ? size : Math.max(lo + 5000, Math.ceil(Math.max(...vals) / 5000) * 5000);
  const x = (i) => (data.length === 1 ? x0 + ww / 2 : x0 + (i * ww) / (data.length - 1)),
    y = (v) => y0 + hh * (isPlace ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo));
  const ticks = isPlace ? Array.from({ length: size }, (_, i) => 1 + i) : [lo, (lo + hi) / 2, hi];
  return (
    '<svg class="plot" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" role="img" aria-label="最近 ' +
    data.length +
    " 场" +
    (isPlace ? "顺位" : "终局点数") +
    '走势">' +
    ticks
      .map(
        (t) =>
          '<g><line x1="' +
          x0 +
          '" x2="' +
          (x0 + ww) +
          '" y1="' +
          y(t) +
          '" y2="' +
          y(t) +
          '"/><text x="' +
          (x0 - 8) +
          '" y="' +
          (y(t) + 4) +
          '" text-anchor="end">' +
          fmt(t) +
          "</text></g>",
      )
      .join("") +
    '<polyline points="' +
    data.map((d, i) => x(i) + "," + y(d[key])).join(" ") +
    '"/>' +
    data
      .map(
        (d, i) =>
          '<circle cx="' +
          x(i) +
          '" cy="' +
          y(d[key]) +
          '" r="3"><title>第 ' +
          d.id +
          " 场 · " +
          fmt(d[key]) +
          "</title></circle>",
      )
      .join("") +
    '<text x="' +
    x0 +
    '" y="143">#' +
    dataId(data[0].id) +
    "</text>" +
    (data.length > 1
      ? '<text x="' + (x0 + ww) + '" y="143" text-anchor="end">#' + dataId(data.at(-1).id) + "</text>"
      : "") +
    "</svg>"
  );
}
function radar(playerId) {
  const pool = stats(state);
  const s = pool.find((player) => player.id === playerId);
  if (!s.games) return empty("完成一场对局后显示相对表现。");
  const keys = ["first", "avoid", "mean", "high", "avg", "pt"],
    cx = 175,
    cy = 112,
    rad = 72;
  const pos = (i, scale) => [
    cx + rad * scale * Math.sin((i * Math.PI) / 3),
    cy - rad * scale * Math.cos((i * Math.PI) / 3),
  ];
  const points = (fn) => keys.map((k, i) => pos(i, fn(k)).join(",")).join(" ");
  return (
    '<svg class="radar" viewBox="20 4 310 217" role="img" aria-label="六维相对表现百分位">' +
    [0.25, 0.5, 0.75, 1].map((r) => '<polygon points="' + points(() => r) + '"/>').join("") +
    keys
      .map((k, i) => {
        const [x, y] = pos(i, 1);
        return '<line x1="' + cx + '" y1="' + cy + '" x2="' + x + '" y2="' + y + '"/>';
      })
      .join("") +
    '<polygon class="radarval" points="' +
    points((k) => percentile(s, pool, k) / 100) +
    '"/>' +
    keys
      .map((k, i) => {
        const [x, y] = pos(i, 1.27),
          v = percentile(s, pool, k);
        return (
          '<text text-anchor="' +
          (i === 0 || i === 3 ? "middle" : i < 3 ? "start" : "end") +
          '" x="' +
          x +
          '" y="' +
          (y + 4) +
          '">' +
          metricNames[k] +
          "<title>" +
          v.toFixed(1) +
          " 百分位</title></text>"
        );
      })
      .join("") +
    "</svg>"
  );
}
function profile(id) {
  const pool = stats(state, filters.size, filters.mode),
    s = pool.find((p) => p.id === id);
  if (!s) return empty("找不到这位雀士。", link("players", "返回雀士列表"));
  const next = state.levels.find((l) => l[0] > s.levelPt);
  const keys = [
    "games",
    "avg",
    "high",
    "low",
    "mean",
    "pt",
    "first",
    "p2",
    "p3",
    ...(filters.size === 4 ? ["p4"] : []),
  ];
  const mine = state.games.filter(
    (g) => g.size === filters.size && g.mode === filters.mode && g.results.some((r) => r.player === id),
  );
  const rankLine =
    filters.mode === "ranked"
      ? level(state, s.levelPt) + " · 境界分 " + fmt(s.levelPt) + (next ? " / " + fmt(next[0]) : "")
      : "鬼神杯 · " + signed(s.pt) + " PT";
  const metrics = keys
    .map(
      (k) =>
        `<div><small>${fieldName(k)}</small><b>${k === "games" ? s.games : showValue(s, k)}</b></div>`,
    )
    .join("");
  return `<div class="profilepage">
    <div class="profiletools">${link("players", "雀士档案")}<div class="toolbar">${modeControls()}</div></div>
    <div class="profileoverview">
      <div class="profilehead">${ava(s)}<div class="profiletitle"><h1>${esc(s.name)}</h1><p>${rankLine}</p></div>${btn("editprofile","编辑档案","edit","btn editprofile")}</div>
      <div class="radarpanel">${radar(id)}</div>
      <div class="profilemetrics">${metrics}</div>
    </div>
    <div class="profilecharts">
      <section class="panel">${section("终局分数曲线", "chart")}${trend(s, "score", filters.size)}</section>
      <section class="panel">${section("顺位曲线", "chart")}${trend(s, "place", filters.size)}</section>
    </div>
    <section class="panel">${section("对局记录", "history")}${personalGames(mine, id)}</section>
  </div>`;
}
function personalGames(list, id) {
  if (!list.length) return empty("这个场别还没有对局。");
  return (
    '<div class="tablewrap"><table><thead><tr><th>日期</th><th>对局</th><th>顺位</th><th>终局点数</th><th>本场 PT</th></tr></thead><tbody>' +
    list
      .map((g) => {
        const r = g.results.find((r) => r.player === id);
        return (
          "<tr><td>" +
          date(g.time, true) +
          "</td><td>" +
          buttonLink(g.id, "#" + dataId(g.id)) +
          "</td><td>" +
          r.place +
          " 位</td><td>" +
          fmt(r.score) +
          "</td><td>" +
          signed(r.pt10 / 10) +
          "</td></tr>"
        );
      })
      .join("") +
    "</tbody></table></div>"
  );
}

function dialog(title, html, cls = "") {
  modal.className = cls;
  modal.innerHTML = title === null ? html :
    '<div class="dialoghead"><h2 id="dialog-title">' +
    title +
    "</h2>" +
    btn("close", '<span class="sr">关闭</span>', "close", "xbtn") +
    '</div><div class="dialogbody">' +
    html +
    '<div class="formerror" role="alert"></div></div>';
  if (!modal.open) modal.showModal();
}
function rules() {
  dialog(
    "计分规则",
    '<div class="rules"><h3>终局点数与 PT</h3><p>三麻每人 35,000 点起，四麻每人 25,000 点起。按起始东、南、西、北家录入终局点数，以百点为单位，可填负数。剩余点棒（含供托）须在终局分配完毕。</p><div class="formula">本场 PT =（终局点数 − 起始点数）÷ 1,000 ＋ 顺位马</div><p>四麻顺位马为 +30 / +10 / −10 / −30，三麻为 +30 / 0 / −30。同点按起始座次优先，东家在先。</p><h3>段位场</h3><p>三麻、四麻各自从初心 0 分起步。境界分每场增加「本场 PT ＋ 赛前境界加分」，最低为 0。结算后按门槛升降。加分只计入境界分。</p><div class="tablewrap"><table><thead><tr><th>境界</th><th>晋升门槛</th><th>每场加分</th></tr></thead><tbody>' +
      state.levels
        .map(([v, l, bonus]) => `<tr><td>${l}</td><td>${fmt(v)}</td><td>+${bonus}</td></tr>`)
        .join("") +
      "</tbody></table></div><h3>鬼神杯</h3><p>默认三麻，支持四麻。杯赛单独累计 PT 和成绩统计，不影响段位场的境界。</p><h3>六维相对表现</h3><p>合并每位雀士的全部对局，比较全站其他所有雀士。每项取胜过他人的比例，同值计半。未参赛者总 PT 为 0，其余五项并列在有成绩者之后。均顺越低越好，避末率指避开三麻第三位或四麻第四位的比例。</p></div>",
  );
}
async function prepareAvatar(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = 120;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f7f7f2";
    ctx.fillRect(0, 0, side, side);
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2,
      crop, crop, 0, 0, side, side);
    const rgba = ctx.getImageData(0, 0, side, side).data;
    const rgb = new Uint8Array(side * side * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4) {
      rgb[j++] = rgba[i];
      rgb[j++] = rgba[i + 1];
      rgb[j++] = rgba[i + 2];
    }
    return { payload: btoa(String.fromCharCode(...rgb)), preview: canvas.toDataURL("image/png") };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function editProfile() {
  const p = players.get(Number(route()[1]));
  if (!p) return;
  dialog("编辑档案", `<form id="editprofile">
    <div class="editavatar"><div class="avatarpreview">${ava(p)}</div>
      <label class="btn filebtn">更换头像<input class="sr" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="更换头像"></label>
      <button type="button" class="textlink resetavatar">恢复默认头像</button></div>
    <label class="field">雀士名<input name="name" value="${esc(p.name)}" required maxlength="48" autocomplete="off"></label>
    <div class="dialogactions">${btn("close","取消")}<button class="btn primary" type="submit">保存</button></div></form>`);
  const form = $("#editprofile"), field = form.elements.namedItem("name");
  const preview = form.querySelector(".avatarpreview"), file = form.querySelector("input[type=file]");
  const reset = form.querySelector(".resetavatar"), save = form.querySelector("[type=submit]");
  const error = modal.querySelector(".formerror");
  let avatar, previewUrl, revision = 0, loading = false;
  function update() {
    const changedName = field.value.trim() !== p.name;
    preview.innerHTML = ava({...p, name: field.value.trim(), avatar: avatar === undefined ? p.avatar : null});
    if (previewUrl) {
      const img = new Image(); img.src = previewUrl; img.alt = "";
      preview.firstElementChild.replaceChildren(img);
    }
    reset.hidden = !(previewUrl || (avatar === undefined && p.avatar));
    save.disabled = loading || !field.value.trim() || (!changedName && avatar === undefined);
  }
  field.addEventListener("input", update);
  file.addEventListener("change", async () => {
    const selected = file.files[0];
    if (!selected) return;
    const current = ++revision;
    file.value = "";
    loading = true; error.textContent = ""; update();
    try {
      const result = await prepareAvatar(selected);
      if (current === revision) { avatar = result.payload; previewUrl = result.preview; }
    } catch {
      if (current === revision) error.textContent = "无法读取这张图片，请选择 JPG、PNG、WebP 或 GIF 图片。";
    } finally {
      if (current === revision) { loading = false; update(); }
    }
  });
  reset.addEventListener("click", () => {
    revision++; loading = false; avatar = p.avatar ? null : undefined;
    previewUrl = null; error.textContent = ""; update();
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (save.disabled) return;
    const body = {id: p.id};
    if (field.value.trim() !== p.name) body.name = field.value;
    if (avatar !== undefined) body.avatar = avatar;
    persist(async () => {
      await post("profile", body);
      modal.close(); render(); toast("档案已更新");
    });
  });
  update();
}

function newPlayer(back = false) {
  dialog(
    "新建雀士",
    '<form id="playerform" data-back="' +
      (back ? 1 : 0) +
      '"><label class="field">雀士名<input id="newname" required maxlength="48" autocomplete="off" placeholder="输入雀士名"></label><p class="hint">最多 24 个字符，不能与已有雀士重名。</p><div class="dialogactions">' +
      btn(back ? "pick" : "close", "返回") +
      '<button class="btn primary">建立档案</button></div></form>',
  );
  $("#newname").focus();
}
function start() {
  draft = {
    mode: "ranked",
    size: 4,
    ids: [null, null, null, null],
    seat: 0,
    q: "",
    scores: ["", "", ""],
    awards: [],
    token: token(),
  };
  if (filters.mode === "cup") {
    draft.mode = "cup";
    setSize(3);
  } else if (filters.size === 3) setSize(3);
  pick();
}
const winds = ["东", "南", "西", "北"];
function setSize(n) {
  draft.size = n;
  draft.ids = Array.from({ length: n }, (_, i) => draft.ids[i] || null);
  draft.scores = Array.from({ length: n - 1 }, (_, i) => draft.scores[i] ?? "");
  draft.seat = Math.min(draft.seat, n - 1);
  draft.awards = draft.awards.filter((a) => draft.ids.includes(a.player));
}
function pick() {
  dialog(
    "开始对局",
    '<div class="steplabel">1 / 2　选择雀士</div><div class="formline"><label>场别</label>' +
      seg("dmode", modes, draft.mode) +
      '</div><div class="formline"><label>人数</label>' +
      seg("dsize", sizes, draft.size) +
      '</div><h3 class="fieldtitle">起始座次</h3><div class="seats">' +
      draft.ids
        .map(
          (id, i) =>
            '<button data-seat="' +
            i +
            '" class="' +
            (draft.seat === i ? "current" : "") +
            '"><small>' +
            winds[i] +
            "家</small><b>" +
            (id ? name(id) : "待选") +
            "</b></button>",
        )
        .join("") +
      '</div><div class="pickerhead"><label for="picksearch">选择' +
      winds[draft.seat] +
      "家</label>" +
      btn("picknew", "新建雀士", "plus", "textlink") +
      '</div><label class="search">' +
      icon("search", 17) +
      '<input id="picksearch" type="search" placeholder="搜索雀士名" value="' +
      esc(draft.q) +
      '"></label><div id="candidates" class="candidates">' +
      candidates() +
      '</div><div class="dialogactions"><button class="btn primary" data-do="score" ' +
      (draft.ids.every(Boolean) ? "" : "disabled") +
      ">下一步 · 录入点数</button></div>",
  );
}
function candidates() {
  const pool = state.players.filter((p) => matches(p.name, draft.q));
  return pool.length
    ? pool
        .map((p) => {
          const seat = draft.ids.indexOf(p.id);
          return (
            '<button data-choice="' +
            p.id +
            '" ' +
            (seat >= 0 && seat !== draft.seat ? "disabled" : "") +
            ">" +
            ava(p) +
            "<span>" +
            esc(p.name) +
            "</span>" +
            (seat >= 0 ? "<small>" + winds[seat] + "家</small>" : "") +
            "</button>"
          );
        })
        .join("")
    : '<div class="nobody">没有匹配的雀士。</div>';
}
function yakuPicker(selected, group) {
  const choices = state.yaku
    .map((y) => {
      const checked = selected.includes(y);
      const blocked = state.yakuConflicts[y].some((other) => selected.includes(other));
      return `<label class="yakuchoice"><input type="checkbox" value="${esc(y)}" ${checked ? "checked" : ""} ${blocked ? "disabled" : ""}><span>${esc(y)}</span></label>`;
    })
    .join("");
  const n = selected.reduce((sum, y) => sum + state.yakuValues[y], 0);
  return `<fieldset class="yakupicker" data-group="${group}"><legend>本次和牌的牌型</legend><div class="yakuchoices">${choices}</div><output aria-live="polite">${n ? multiLabel(n) : "请选择牌型"}</output></fieldset>`;
}
function awardInputs(a, i) {
  const options = opts(
    draft.ids.map((id) => [id, players.get(id).name]),
    a.player,
  );
  return `<div class="handentry"><div class="handheading"><label>达成雀士 <select data-aw-player="${i}">${options}</select></label>
    <button type="button" class="xbtn" data-erase="${i}" aria-label="移除本次和牌">${icon("close", 16)}</button></div>
    ${yakuPicker(a.yaku, i)}</div>`;
}
function computed() {
  if (!draft.scores.every((s) => /^-?\d{1,5}$/.test(s))) return null;
  const values = draft.scores.map((s) => Number(s) * 100);
  const last = draft.size * state.rules[draft.size].start - values.reduce((a, b) => a + b, 0);
  return Math.abs(last) <= 9999900 ? last : null;
}
function scoreForm() {
  dialog(
    "录入终局点数",
    '<div class="steplabel">2 / 2　' +
      modeName(draft.mode) +
      " · " +
      sizeName(draft.size) +
      '</div><p class="hint">输入百点位，例如 325 表示 32,500 点。末家自动补全。</p><div class="scorerows">' +
      draft.ids
        .map(
          (id, i) =>
            '<div class="scorerow"><span class="wind">' +
            winds[i] +
            '</span><label for="sc' +
            i +
            '">' +
            name(id) +
            "</label>" +
            (i === draft.size - 1
              ? '<output id="remainder"></output>'
              : '<span class="scoreinput"><button type="button" class="sign" aria-label="切换正负点数" data-sign="' +
                i +
                '">±</button><input id="sc' +
                i +
                '" data-score="' +
                i +
                '" type="text" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="0" value="' +
                esc(draft.scores[i]) +
                '"><span>00</span></span>') +
            "</div>",
        )
        .join("") +
      '</div><div class="pickerhead"><h3>本局役满</h3>' +
      btn("appendaward", draft.awards.length ? "另记一次和牌" : "添加役满", "plus", "textlink") +
      "</div>" +
      draft.awards.map(awardInputs).join("") +
      '<div class="dialogactions">' +
      btn("pick", "上一步") +
      '<button class="btn primary" id="savematch" data-do="savegame">保存</button></div>',
    "score-dialog",
  );
  syncRemainder();
}
function syncRemainder() {
  const val = computed();
  $("#remainder").textContent = val === null ? "自动计算" : fmt(val) + " 点";
  $("#savematch").disabled = val === null || draft.awards.some((a) => !a.yaku.length);
}
function detail(id) {
  const g = games.get(id);
  if (!g) return;
  const awards = state.awards.filter((a) => a.game === id);
  dialog(
    "对局 #" + dataId(g.id),
    '<div class="detailmeta">' +
      tag(g.mode) +
      "<span>" +
      sizeName(g.size) +
      " · " +
      date(g.time, true) +
      " " +
      hour(g.time) +
      '</span></div><div class="tablewrap"><table><thead><tr><th>顺位</th><th>雀士</th><th>座次</th><th>点数</th><th>PT</th></tr></thead><tbody>' +
      g.results
        .map(
          (r) =>
            "<tr><td><b>" +
            r.place +
            '</b></td><td><a data-dismiss href="#player/' +
            r.player +
            "/" +
            g.size +
            "/" +
            g.mode +
            '">' +
            name(r.player) +
            "</a></td><td>" +
            winds[r.seat] +
            "</td><td>" +
            fmt(r.score) +
            '</td><td class="pt">' +
            signed(r.pt10 / 10) +
            "</td></tr>",
        )
        .join("") +
      '</tbody></table></div><div class="pickerhead"><h3>本局役满</h3><button class="textlink" data-addfor="' +
      id +
      '">' +
      icon("plus", 16) +
      "登记役满</button></div>" +
      (awards.length ? awardsCards(awards) : '<p class="hint">尚无役满记录。</p>'),
  );
}
let awToken, retroParts;
function registerAward(id, fresh = true) {
  if (!state.games.length) {
    dialog(
      "登记役满",
      empty("先保存一场对局，即可为参赛雀士颁发奖状。", btn("start", "开始对局", "plus", "btn primary")),
    );
    return;
  }
  if (fresh) {
    awToken = token();
    retroParts = [];
  }
  const g = games.get(id) || state.games[0];
  dialog(
    "登记役满",
    '<form id="awardform"><label class="field">所属对局<select id="awardgame">' +
      opts(
        state.games.map((v) => [
          v.id,
          "#" + dataId(v.id) + " · " + date(v.time) + " " + modeName(v.mode) + " · " + sizeName(v.size),
        ]),
        g.id,
      ) +
      '</select></label><label class="field">达成雀士<select id="awardplayer">' +
      opts(
        g.results.map((r) => [r.player, players.get(r.player).name]),
        0,
      ) +
      "</select></label>" +
      yakuPicker(retroParts, "retro") +
      '<div class="dialogactions"><button id="issueaward" class="btn primary" ' +
      (retroParts.length ? "" : "disabled") +
      ">颁发奖状</button></div></form>",
  );
}
function certificate(id) {
  const a = String(id).startsWith("sample-")
    ? sampleAwards().find((item) => item.id === id)
    : state.awards.find((item) => item.id === Number(id));
  if (!a) return;
  const details = awardDetails(a);
  const parts = a.parts.map((y) => `<em>${esc(y)}</em>`).join(" ");
  dialog(
    null,
    `<article class="certificate"><div class="certborder">
      <div class="certbanner">
        <img class="certart" src="${details.art}" width="1254" height="416" alt="">
        <h3 id="dialog-title">役满证书</h3>
      </div>
      <div class="certbody">
        <p>授予雀士</p><strong>${details.recipient}</strong>
        <p class="certcitation">以 ${parts} 役满，贯通牌理。</p>
        <h4>${multiLabel(a.multiple)}</h4>
      </div>
      <div class="certfoot"><span>${details.date} · ${details.format}</span><b>G.League</b></div>
    </div></article>`,
    "certdialog",
  );
}
async function saveGame() {
  if (computed() === null) return;
  const id = await post("games", {
    mode: draft.mode,
    players: draft.ids,
    scores: draft.scores.map((s) => Number(s) * 100),
    awards: draft.awards,
    token: draft.token,
  });
  render();
  detail(id);
  toast("对局已保存");
}
let saving = false;
async function persist(fn) {
  if (saving) return;
  saving = true;
  modal.setAttribute("aria-busy", "true");
  try {
    await fn();
  } catch (e) {
    const el = modal.querySelector(".formerror");
    if (el) el.textContent = e.message;
    else toast(e.message);
  } finally {
    saving = false;
    modal.removeAttribute("aria-busy");
  }
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button,a[data-dismiss]");
  if (!b || b.disabled || saving) return;
  const d = b.dataset;
  if (b.hasAttribute("data-dismiss")) {
    modal.close();
    return;
  }
  if (d.do) {
    const acts = {
      rules,
      editprofile: editProfile,
      new: () => newPlayer(),
      start,
      close: () => modal.close(),
      pick,
      picknew: () => newPlayer(true),
      score: scoreForm,
      appendaward: () => {
        draft.awards.push({ player: draft.ids[0], yaku: [] });
        scoreForm();
      },
      savegame: () => persist(saveGame),
      award: () => registerAward(),
      retry: boot,
    };
    acts[d.do]?.();
    return;
  }
  if (d.key === "dmode") {
    draft.mode = d.value;
    if (d.value === "cup") setSize(3);
    pick();
    return;
  }
  if (d.key === "dsize") {
    setSize(+d.value);
    pick();
    return;
  }
  if (d.key) {
    setFilter(d.key, d.value);
    return;
  }
  if (d.seat !== undefined) {
    draft.seat = +d.seat;
    draft.q = "";
    pick();
    return;
  }
  if (d.choice) {
    draft.ids[draft.seat] = +d.choice;
    const next = draft.ids.indexOf(null);
    if (next >= 0) draft.seat = next;
    draft.awards = draft.awards.filter((a) => draft.ids.includes(a.player));
    draft.q = "";
    pick();
    return;
  }
  if (d.sign !== undefined) {
    const i = +d.sign,
      el = $("#sc" + i);
    el.value = el.value.startsWith("-") ? el.value.slice(1) : "-" + el.value;
    draft.scores[i] = el.value;
    syncRemainder();
    el.focus();
    return;
  }
  if (d.erase !== undefined) {
    draft.awards.splice(+d.erase, 1);
    scoreForm();
    return;
  }
  if (d.game) {
    detail(+d.game);
    return;
  }
  if (d.cert) {
    certificate(d.cert);
    return;
  }
  if (d.addfor) {
    registerAward(+d.addfor);
    return;
  }
  if (d.pg) {
    filters.page += +d.pg;
    render();
  }
});
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "list-search") {
    filters.q = el.value;
    filters.page = 1;
    $("#listing").innerHTML = pageName === "games" ? gamesList() : playerCards();
  }
  if (el.id === "picksearch") {
    draft.q = el.value;
    $("#candidates").innerHTML = candidates();
  }
  if (el.dataset.score !== undefined) {
    draft.scores[+el.dataset.score] = el.value.trim();
    syncRemainder();
  }
});
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.filter) setFilter(el.dataset.filter, el.value);
  if (el.dataset.awPlayer !== undefined) draft.awards[+el.dataset.awPlayer].player = +el.value;
  const picker = el.closest(".yakupicker");
  if (picker && el.type === "checkbox") {
    const retro = picker.dataset.group === "retro";
    const previous = retro ? retroParts : draft.awards[Number(picker.dataset.group)].yaku;
    const selected = el.checked ? [...previous, el.value] : previous.filter(y => y !== el.value);
    for (const input of picker.querySelectorAll("input")) {
      input.disabled = state.yakuConflicts[input.value].some((y) => selected.includes(y));
    }
    const total = selected.reduce((sum, y) => sum + state.yakuValues[y], 0);
    picker.querySelector("output").textContent = total ? multiLabel(total) : "请选择牌型";
    if (retro) {
      retroParts = selected;
      $("#issueaward").disabled = !total;
    } else {
      draft.awards[Number(picker.dataset.group)].yaku = selected;
      syncRemainder();
    }
  }
  if (el.id === "awardgame") registerAward(+el.value, false);
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "playerform") {
    const back = e.target.dataset.back === "1",
      val = $("#newname").value;
    persist(async () => {
      const id = await post("players", { name: val });
      render();
      if (back) {
        draft.ids[draft.seat] = id;
        const n = draft.ids.indexOf(null);
        if (n >= 0) draft.seat = n;
        draft.q = "";
        pick();
      } else {
        modal.close();
        to("player/" + id + "/4/ranked");
      }
      toast("雀士档案已建立");
    });
  }
  if (e.target.id === "awardform") {
    const body = {
      game: +$("#awardgame").value,
      player: +$("#awardplayer").value,
      yaku: retroParts,
      token: awToken,
    };
    persist(async () => {
      const id = await post("awards", body);
      render();
      certificate(id);
    });
  }
});
modal.addEventListener("click", (e) => {
  if (e.target === modal && modal.classList.contains("certdialog")) modal.close();
});
modal.addEventListener("cancel", (e) => {
  if (saving) e.preventDefault();
});
window.addEventListener("hashchange", () => {
  if (modal.open) modal.close();
  render();
});
window.addEventListener("focus", async () => {
  if (state && !modal.open && !saving) {
    try {
      await refresh();
      if (!modal.open) render();
    } catch {
      toast("同步失败，请检查连接。");
    }
  }
});
async function boot() {
  try {
    await refresh();
    render();
  } catch {
    app.innerHTML = empty("暂时无法读取联赛记录。", btn("retry", "重新加载"));
  }
}
boot();
