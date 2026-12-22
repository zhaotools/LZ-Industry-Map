export const unique = (a) => [...new Set(a)];
export const members = (i) => unique(i.groups.flatMap((g) => g.codes));
export const Friday = (time = Date.now()) => {
  const d = new Date(time - 22 * 3600000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7));
  return d.toISOString().slice(0, 10);
};
export const shift = (day, n) =>
  new Date(Date.parse(day) + n * 604800000).toISOString().slice(0, 10);
export function summary(rows, prev, codes) {
  const all = unique(codes),
    ok = all.filter((c) => rows[c]),
    pair = ok.filter((c) => prev?.[c]);
  const count = (xs, set, s) => xs.filter((c) => set[c].stage === s).length;
  const pct = (x, n) => (n ? (100 * x) / n : null);
  const n = ok.length,
    total = all.length,
    base = pair.length;
  const enter = pair.filter((c) => rows[c].stage === 2 && prev[c].stage !== 2);
  const exit = pair.filter((c) => rows[c].stage !== 2 && prev[c].stage === 2);
  const s2 = pct(count(ok, rows, 2), n),
    s4 = pct(count(ok, rows, 4), n);
  const delta = pct(enter.length - exit.length, base);
  const prior = pct(count(pair, prev, 2), base);
  const rank = n >= 10 && n >= total * 0.9,
    comparable = rank && base >= 10 && base >= total * 0.9;
  const season = !comparable
    ? "样本不足"
    : delta === 0
      ? "持平"
      : s2 === 50
        ? "临界"
        : delta > 0
          ? s2 > 50
            ? "夏 · 扩张"
            : "春 · 复苏"
          : s2 > 50
            ? "秋 · 降温"
            : "冬 · 收缩";
  return {
    s2,
    s4,
    n,
    total,
    base,
    delta,
    prior,
    rank,
    comparable,
    enter,
    exit,
    season,
  };
}
export function stats(data, k, market = "全部") {
  const snap = data.history[k],
    old = data.history[k - 4];
  const select = (codes) =>
    codes.filter((c) => market === "全部" || snap.stocks[c].market === market);
  const get = (codes) => summary(snap.rows, old?.rows, select(codes));
  const total = get(Object.keys(snap.stocks));
  const list = snap.industries.map((i) => {
    const codes = select(members(i)),
      s = get(codes);
    const groups = i.groups
      .map((g) => ({ ...g, ...get(g.codes), codes: select(g.codes) }))
      .filter((g) => g.total);
    const improved = groups.filter((g) => g.delta > 0).length;
    const tags = [];
    if (s.comparable) {
      if (s.prior < 50 && s.s2 >= 50 && s.delta > 0) tags.push("启动");
      if (improved >= 2 && s.delta > 0) tags.push("扩散");
      if (s.delta < 0) tags.push(s.prior >= 50 ? "高位转弱" : "弱化");
      if (s.enter.length && s.exit.length) tags.push("分化");
    }
    return {
      ...i,
      ...s,
      codes,
      groups,
      improved,
      tags,
      relative: s.n ? s.s2 - total.s2 : null,
    };
  });
  return { ...snap, total, list, get };
}
