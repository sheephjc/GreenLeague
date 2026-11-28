export const metricNames = {
  pt: "总分 PT",
  levelPt: "境界分",
  games: "总场次",
  first: "一位率",
  avoid: "避末率",
  mean: "平均得分",
  high: "最高得分",
  low: "最低得分",
  avg: "平均顺位",
  p2: "二位率",
  p3: "三位率",
  p4: "四位率",
};
export function stats(state, size = null, mode = null) {
  const pool = state.players.map((p) => ({
    ...p,
    games: 0,
    lastPlaces: 0,
    counts: [0, 0, 0, 0],
    pt: 0,
    levelPt: 0,
    sum: 0,
    high: null,
    low: null,
    series: [],
  }));
  const byId = new Map(pool.map((p) => [p.id, p]));
  for (const g of [...state.games].reverse()) {
    if ((size !== null && g.size !== size) || (mode !== null && g.mode !== mode)) continue;
    for (const r of g.results) {
      const s = byId.get(r.player);
      s.games++;
      if (r.place === g.size) s.lastPlaces++;
      s.counts[r.place - 1]++;
      s.sum += r.score;
      s.high = s.high === null ? r.score : Math.max(s.high, r.score);
      s.low = s.low === null ? r.score : Math.min(s.low, r.score);
      s.pt += r.pt10;
      if (mode === "ranked") {
        const bonus = rankTier(state, s.levelPt / 10)[2];
        s.levelPt = Math.max(0, s.levelPt + r.pt10 + bonus * 10);
      }
      s.series.push({ id: g.id, score: r.score, place: r.place, pt: s.pt / 10 });
    }
  }
  for (const s of pool) {
    s.pt /= 10;
    s.levelPt /= 10;
    if (!s.games) continue;
    const rates = s.counts.map((c) => (c / s.games) * 100);
    [s.first, s.p2, s.p3, s.p4] = rates;
    s.avoid = ((s.games - s.lastPlaces) / s.games) * 100;
    s.mean = s.sum / s.games;
    s.avg = s.counts.reduce((a, c, i) => a + c * (i + 1), 0) / s.games;
  }
  return pool;
}
export function ranked(pool, key) {
  const sign = key === "avg" ? 1 : -1;
  return pool
    .filter((p) => p.games)
    .sort((a, b) => sign * (a[key] - b[key]) || b.games - a.games || a.id - b.id);
}
export function percentile(s, pool, key) {
  const list = pool.filter((p) => p.id !== s.id);
  if (!list.length) return 50;
  const direction = key === "avg" ? -1 : 1;
  const sum = list.reduce(
    (a, p) => {
      if (key !== "pt" && (!s.games || !p.games)) {
        return a + (s.games === p.games ? 0.5 : Number(s.games > 0));
      }
      return a + (p[key] === s[key] ? 0.5 : Number((s[key] - p[key]) * direction > 0));
    },
    0,
  );
  return (sum / list.length) * 100;
}
function rankTier(state, pt) {
  return state.levels.filter(([minimum]) => pt >= minimum).at(-1);
}
export function level(state, pt) {
  return rankTier(state, pt)[1];
}
