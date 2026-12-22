import { load, prefs } from "./access.mjs?v=auth3";
import { stats, Friday, unique } from "./model.mjs";
const $ = (q) => document.querySelector(q),
  main = $("main"),
  dialog = $("dialog");
const names = [
  "产业全景",
  "产业地图",
  "产业轮动",
  "产业对比",
  "产业雷达",
  "我的产业",
];
const colors = {
  ai: "#345ae8",
  semi: "#8960d6",
  bio: "#13967f",
  robot: "#e78a29",
  power: "#0a96cb",
  crypto: "#df5976",
};
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const pct = (x) => (x == null ? "—" : +x.toFixed(1) + "%");
const gap = (x) =>
  x == null
    ? "—"
    : `<b class="${x > 0 ? "up" : x < 0 ? "down" : ""}">${x > 0 ? "+" : ""}${+x.toFixed(1)} pp</b>`;
const btn = (action, label, cls = "") =>
  `<button data-do="${action}" class="${cls}">${label}</button>`;
const dot = (i) => `<i style="background:${colors[i.id]}"></i>${i.name}`;
const industry = (i) => btn("map:" + i.id, dot(i), "industry");
const tabs = (cmd, items, value) =>
  `<div class="tabs">${items.map((x) => btn(cmd + ":" + x, x, x === value ? "active" : "")).join("")}</div>`;
const popup = (html) => {
  dialog.innerHTML = btn("close", "×", "x") + html;
  dialog.showModal();
};
$("#help").onclick = () =>
  popup(`<h2>统计口径</h2><p>首版研究样本覆盖美股、A 股与港股，以交易地分组。加密产业只含上市公司。每只证券等权，产业内及全景去重，允许跨产业归属。</p>
<p>仅读取已完成周线的确认阶段。S1 筑底，S2 上升，S3 高位整理，S4 下降。广度为该阶段家数除以有效家数。四周变化按两端均有数据且都在样本的公司计算，pp 表示百分点。相对广度为产业与当前市场全部样本的 S2 占比之差。</p>
<p>有效数至少 10 家、覆盖至少 90% 才排名。变化和象限对共同样本应用同样门槛。小样本仍可查看原始统计。缺失不计为零，不跨周补值。回算采用当前样本，存在幸存者偏差。</p>
<p>横轴 S2 广度以 50% 划分高低，纵轴四周变化以零划分改善与降温。季节描述群体趋势，与个股四阶段分别计算。启动指广度由低于 50% 转为至少 50% 且变化为正，扩散指至少两个环节和产业同步改善，分化指同时有进入和退出。</p><p>来源为腾讯日线，优先取前复权，具体见个股详情。阶段由 LZ-4Stage Core 计算。样本归属为研究分类，未经独立审定。</p>`);
let data,
  series,
  s,
  k = 55,
  market = "全部",
  page = 0,
  current = "ai",
  sort = "S2 占比",
  filter = "全部",
  saved = {},
  pair = ["ai", "semi"],
  timer,
  span = 13,
  trail = 4;
const at = (id, j = k) => series[j]?.list.find((i) => i.id === id);
const fav = (id) => saved.fav?.includes(id);
const star = (i) => btn("star:" + i.id, fav(i.id) ? "★" : "☆", "star");
function metrics(t, count) {
  return `<section class="metrics">${[...count, ["有效公司", t.n + " / " + t.total], ["S2 上升占比", pct(t.s2), "up"], ["S4 下降占比", pct(t.s4), "down"], ["S2 四周变化", gap(t.delta)]].map(([label, value, cl]) => `<div><small>${label}</small><strong class="${cl || ""}">${value}</strong></div>`).join("")}</section>`;
}
function ranks(list = s.list) {
  const field = { "S2 占比": "s2", 四周变化: "delta", "S4 占比": "s4" }[sort];
  const value = (i) =>
    (field === "delta" ? i.comparable : i.rank) ? i[field] : -Infinity;
  return `<section><div class="row"><h2>产业趋势排名</h2>${tabs("sort", ["S2 占比", "四周变化", "S4 占比"], sort)}</div><div class="scroll"><table><thead><tr><th>产业</th><th>有效</th><th>S2 占比</th><th>四周变化</th><th>S4 占比</th><th>相对广度</th></tr></thead><tbody>${[
    ...list,
  ]
    .sort((a, b) => value(b) - value(a))
    .map(
      (i, j) =>
        `<tr><td><small>${value(i) === -Infinity ? "–" : j + 1}</small> ${industry(i)}</td><td>${i.n}/${i.total}</td><td><div class="bar" style="--w:${i.s2 || 0}%">${pct(i.s2)}</div></td><td>${gap(i.delta)}</td><td>${pct(i.s4)}</td><td>${gap(i.relative)}</td></tr>`,
    )
    .join(
      "",
    )}</tbody></table></div><small>— 无数据或未入榜　·　pp 为百分点</small></section>`;
}
function quadrant() {
  const width = 540,
    height = 310,
    points = [],
    labels = [];
  const bound =
    Math.max(
      30,
      ...s.list.flatMap((i) =>
        Array.from({ length: trail + 1 }, (_, j) =>
          Math.abs(at(i.id, k - j)?.delta || 0),
        ),
      ),
    ) + 5;
  for (const i of s.list) {
    if (!i.comparable) continue;
    let path = "",
      pen = "M",
      x,
      y;
    for (let j = Math.max(4, k - trail); j <= k; j++) {
      const p = at(i.id, j);
      if (!p?.comparable) {
        pen = "M";
        continue;
      }
      x = 30 + 4.8 * p.s2;
      y = 155 - (127 * p.delta) / bound;
      path += pen + x + "," + y;
      pen = "L";
    }
    const c = colors[i.id];
    let a = x > 410 ? x - 93 : x + 13,
      b = y;
    for (
      let n = 0;
      n < 25 &&
      labels.some((l) => Math.abs(l.a - a) < 88 && Math.abs(l.b - b) < 22);
      n++
    )
      b = y + (n % 2 ? 1 : -1) * Math.ceil((n + 1) / 2) * 23;
    b = Math.max(30, Math.min(280, b));
    labels.push({ a, b });
    points.push(
      `<path d="${path}" fill="none" stroke="${c}" stroke-width="2" opacity=".48"/><g data-do="map:${i.id}" tabindex="0" role="button"><title>${i.name} · ${pct(i.s2)} · ${i.delta.toFixed(1)} pp</title><path d="M${x} ${y}L${a + 34} ${b}" stroke="${c}" opacity=".5"/><circle cx="${x}" cy="${y}" r="8" fill="${c}" stroke="white" stroke-width="2"/><text x="${a}" y="${b + 5}" class="label" fill="${c}">${i.name}</text></g>`,
    );
  }
  return `<section><div class="row"><h2>产业四季轮动</h2>${page === 2 ? tabs("trail", [0, 4, 8, 13], trail) : btn("nav:2", "历史回放 →", "link")}</div>
 <svg class="quad" viewBox="0 0 ${width} ${height}">${["春 · 复苏", "夏 · 扩张", "冬 · 收缩", "秋 · 降温"].map((n, j) => `<rect x="${(j % 2) * 271}" y="${j > 1 ? 156 : 0}" width="269" height="154" rx="8" fill="${["#eff5ff", "#eaf9f3", "#fff2f3", "#fff7e9"][j]}"/><text x="${j % 2 ? 462 : 14}" y="${j > 1 ? 295 : 21}" fill="${["#5486c8", "#22936b", "#c9626c", "#b07816"][j]}">${n}</text>`).join("")}<path d="M270 0V310M0 155H540" stroke="#a3afc6" stroke-dasharray="5 5"/>${points.join("")}</svg>
 <small>横轴 S2 广度 0–100%　纵轴 4 周变化 ±${Math.ceil(bound)} pp　轨迹 ${trail} 周</small>${!points.length ? "<p>暂无符合覆盖要求的产业</p>" : ""}</section>`;
}
function heat() {
  const start = Math.max(4, k - span + 1);
  const w = series.slice(start, k + 1);
  return `<section><div class="row"><h2>历史广度热力图</h2>${tabs("span", [8, 13, 26, 52], span)}</div><div class="scroll"><div class="heat" style="grid-template-columns:104px repeat(${w.length},minmax(54px,1fr))"><small>S2 占比</small>${w.map((x) => "<small>" + x.day.slice(5) + "</small>").join("")}${s.list
    .map(
      (i) =>
        industry(i) +
        w
          .map((x, j) => {
            const p = at(i.id, start + j)?.s2;
            return `<button data-do="cell:${i.id}:${start + j}" title="${x.day} · ${i.name}" style="background:${p == null ? "#eee" : "hsl(161 53% " + (97 - p * 0.65) + "%)"};color:${p > 56 ? "white" : "#164a42"}">${pct(p)}</button>`;
          })
          .join(""),
    )
    .join(
      "",
    )}</div></div><small>最近 ${w.length} 周 · 颜色越深，S2 占比越高。点击色块查看当周产业地图。</small></section>`;
}
function notes() {
  const top = s.list.filter((i) => i.rank).sort((a, b) => b.s2 - a.s2)[0],
    sorted = s.list
      .filter((i) => i.comparable)
      .sort((a, b) => b.delta - a.delta);
  return `<section class="notes">${[
    ["广度领先", top],
    ["改善最快", sorted.find((i) => i.delta > 0)],
    ["高位转弱", sorted.reverse().find((i) => i.prior >= 50 && i.delta < 0)],
  ]
    .map(
      ([n, i], j) =>
        `<div><small>${n}</small>${i ? industry(i) + (j ? gap(i.delta) : "<b>" + pct(i.s2) + "</b>") : "暂无"}</div>`,
    )
    .join("")}</section>`;
}
function lines(items) {
  const start = Math.max(4, k - 51);
  return `<section><h2>趋势广度 · 近 ${k - start + 1} 周</h2><div class="legend">${items.map(([name, c]) => `<span><i style="background:${c}"></i>${name}</span>`).join("")}</div><svg viewBox="0 0 760 210">${[0, 25, 50, 75, 100].map((n) => `<text x="2" y="${174 - 1.52 * n}">${n}%</text><path d="M48 ${170 - 1.52 * n}h690" stroke="#dfe6ed"/>`).join("")}${items
    .map(([name, c, get]) => {
      let path = "",
        pen = "M",
        dots = "";
      for (let j = start; j <= k; j++) {
        const y = get(j);
        if (y == null) {
          pen = "M";
          continue;
        }
        const a = 48 + (690 * (j - start)) / Math.max(1, k - start),
          b = 170 - y * 1.52;
        path += pen + a + " " + b;
        pen = "L";
        dots += `<circle cx="${a}" cy="${b}" r="3" fill="${c}"><title>${series[j].day} · ${name} ${pct(y)}</title></circle>`;
      }
      return `<path d="${path}" stroke="${c}" stroke-width="2.8" fill="none"/>${dots}`;
    })
    .join(
      "",
    )}<text x="48" y="201">${series[start].day}</text><text x="652" y="201">${s.day}</text></svg></section>`;
}
const companies = (codes) =>
  codes
    .map((code) => {
      const r = s.rows[code],
        a = s.stocks[code];
      return btn(
        "stock:" + code,
        `<b>${a.name}</b><small>${code}</small><em>${r?.sub || "缺失"} ${r ? r.weeks + "周" : ""}</em>`,
        "stock t" + r?.stage,
      );
    })
    .join("");
function map() {
  const i = at(current) || s.list[0];
  return (
    tabs(
      "choose",
      s.list.map((x) => x.name),
      i.name,
    ) +
    `<div class="row"><h2>${dot(i)} ${star(i)}<small>${i.desc}</small></h2>${i.season}</div>` +
    metrics(i, [
      ["细分环节", i.groups.length],
      ["共同样本", i.base],
    ]) +
    `<section><h2>近四周阶段变动</h2><p>进入 S2　${i.enter.map((c) => s.stocks[c].name).join("、") || "—"}</p><p>退出 S2　${i.exit.map((c) => s.stocks[c].name).join("、") || "—"}</p></section>
 <div class="row"><h2>产业链分布</h2><small>S1 筑底　S2 上升　S3 整理　S4 下降</small></div>
 <div class="chain">${i.groups.map((g) => `<section><div class="row"><h3>${g.label}</h3><span>${g.n}/${g.total} 有效　S2 ${pct(g.s2)}　${gap(g.delta)}</span></div><div class="grid">${companies(g.codes)}</div></section>`).join("") || "<section>该市场没有此产业样本</section>"}</div>` +
    lines([
      [i.name, colors[i.id], (j) => at(i.id, j)?.s2],
      ["全样本", "#8997ae", (j) => series[j].total.s2],
    ])
  );
}
function compare() {
  const picks = pair.map((id) => at(id));
  const pick = (i, j) =>
    `<section><select aria-label="对比产业${j + 1}" id="pick${j}">${s.list.map((x) => `<option value="${x.id}" ${x.id === i.id ? "selected" : ""}>${x.name}</option>`).join("")}</select><h2>${dot(i)}　${pct(i.s2)}　${gap(i.delta)}</h2>${[
      "美股",
      "A股",
      "港股",
      "A股及港股",
    ]
      .map((m) => {
        const v = s.get(
          i.codes.filter((c) =>
            m === "A股及港股"
              ? s.stocks[c].market !== "美股"
              : s.stocks[c].market === m,
          ),
        );
        return `<p class="row"><b>${m}</b> ${v.n}/${v.total} 有效 <span>S2　${pct(v.s2)}</span> ${gap(v.delta)}</p>`;
      })
      .join("")}</section>`;
  const overlap = picks[0].codes.filter((c) => picks[1].codes.includes(c));
  return (
    '<div class="chain">' +
    picks.map(pick).join("") +
    "</div>" +
    lines(picks.map((i) => [i.name, colors[i.id], (j) => at(i.id, j)?.s2])) +
    `<section><h2>共同成分 · ${overlap.length}</h2><div class="grid">${companies(overlap)}</div></section>` +
    lines(
      ["美股", "A股及港股"].map((m, n) => [
        picks[0].name + " · " + m,
        n ? "#d58327" : "#3461d3",
        (j) =>
          series[j].get(
            (at(pair[0], j)?.codes || []).filter(
              (c) => (series[j].stocks[c].market === "美股") === !n,
            ),
          ).s2,
      ]),
    )
  );
}
function radar() {
  return (
    tabs(
      "filter",
      ["全部", "启动", "扩散", "分化", "高位转弱", "弱化"],
      filter,
    ) +
    (s.list
      .filter((i) => filter === "全部" || i.tags.includes(filter))
      .map(
        (
          i,
        ) => `<section><div class="row"><h2>${industry(i)}　${i.tags.join(" · ") || i.season}</h2>${gap(i.delta)}</div>
 <p>${i.base} 家共同样本 · ${i.improved} 个环节改善　${i.groups
   .filter((g) => g.delta > 0)
   .map((g) => g.label)
   .join("、")}</p>
 <p>进入 S2　${i.enter.map((c) => s.stocks[c].name).join("、") || "—"}</p><p>退出 S2　${i.exit.map((c) => s.stocks[c].name).join("、") || "—"}</p></section>`,
      )
      .join("") || "<section>当周无匹配产业</section>")
  );
}
function mine() {
  const list = s.list.filter((i) => fav(i.id));
  return (
    `<section><h2>关注产业</h2>${s.list.map((i) => star(i) + industry(i)).join("　")}</section>` +
    (list.length ? ranks(list) : "") +
    `<section><h2>自定义产业组合</h2><form id="basket"><input placeholder="组合名称" maxlength="25" required name="title">${s.list.map((i) => `<label><input type="checkbox" name="industry" value="${i.id}">${i.name}</label>`).join("")}<button class="primary">保存组合</button></form></section>` +
    (saved.groups || [])
      .map((g, j) => {
        const get = (n) =>
          series[n].get(unique(g.ids.flatMap((id) => at(id, n)?.codes || [])));
        const t = get(k);
        return (
          `<section><div class="row"><h2>${esc(g.name)}</h2>${btn("delete:" + j, "移除")}</div><p>${g.ids.map((id) => at(id)?.name).join(" + ")}　去重 ${t.n}/${t.total} 家　S2 ${pct(t.s2)}　S4 ${pct(t.s4)}　${gap(t.delta)}</p></section>` +
          lines([["组合 S2", "#355be2", (n) => get(n).s2]])
        );
      })
      .join("")
  );
}
function render() {
  s = series[k];
  $("nav").innerHTML = names
    .map((n, j) => btn("nav:" + j, n, j === page ? "on" : ""))
    .join("");
  main.innerHTML =
    `<div class="row title"><div><small>INDUSTRY MAP　 /　${s.day} 周</small><h1>${page ? names[page] : "全球产业全景"}</h1></div>${page === 3 ? "<small>按上市市场对比 · 全部市场</small>" : tabs("market", ["全部", "美股", "A股", "港股"], market)}</div>
 <div class="timeline">${btn("step:-1", "‹")}<input type="range" aria-label="回放周次" min="4" max="55" value="${k}" id="week">${btn("step:1", "›")}${btn("play", timer ? "暂停" : "播放")}${btn("now", "最新周")} <small>${s.backfill ? "当前样本回算" : "已完成周线"}${data.day < Friday() ? " · 数据待更新" : ""}</small></div>` +
    [
      () =>
        metrics(s.total, [
          ["覆盖产业", s.list.filter((i) => i.total).length],
          ["细分环节", s.list.reduce((a, i) => a + i.groups.length, 0)],
        ]) +
        notes() +
        '<div class="split">' +
        ranks() +
        quadrant() +
        "</div>" +
        heat() +
        radar(),
      map,
      () => quadrant() + heat() + ranks(),
      compare,
      radar,
      mine,
    ][page]() +
    `<small>样本版本 ${s.id}　·　数据截至 ${data.day}　·　${location.hostname === "127.0.0.1" ? "本地研究预览 · 收藏保存在本机" : "会员版"}</small>`;
}
function compute() {
  series = data.history.map((_, j) => stats(data, j, market));
  render();
}
function stop() {
  clearInterval(timer);
  timer = null;
}
async function save(value) {
  try {
    await prefs(value);
    saved = value;
    render();
  } catch (e) {
    popup(esc(e.message));
  }
}
document.addEventListener("submit", (e) => {
  if (e.target.id !== "basket") return;
  e.preventDefault();
  const f = new FormData(e.target),
    ids = f.getAll("industry"),
    name = f.get("title").trim();
  if (!ids.length || !name) return popup("请填写名称并选择产业");
  save({ ...saved, groups: [...(saved.groups || []), { ids, name }] });
});
document.addEventListener("change", (e) => {
  if (e.target.id === "week") {
    stop();
    k = +e.target.value;
    render();
  }
  if (e.target.id.startsWith("pick")) {
    pair[+e.target.id.at(-1)] = e.target.value;
    render();
  }
});
document.addEventListener("click", (e) => {
  const cmd = e.target.closest("[data-do]")?.dataset.do;
  if (!cmd) return;
  const [a, v, n] = cmd.split(":");
  const playing = timer;
  stop();
  if (a === "close") return dialog.close();
  if (a === "stock") {
    const r = s.rows[v];
    return popup(
      `<h2>${s.stocks[v].name} · ${v}</h2><p>${s.stocks[v].market}　${r ? r.date + "　" + r.sub + " · 持续 " + r.weeks + " 周　" + r.source : "当周无有效阶段"}</p><p>${s.list
        .filter((i) => i.codes.includes(v))
        .map(
          (i) =>
            i.name + " / " + i.groups.find((g) => g.codes.includes(v)).label,
        )
        .join("　")}</p><h3>近 52 周确认阶段</h3><div class="weeks">${series
        .slice(Math.max(4, k - 51), k + 1)
        .map(
          (h) =>
            `<span title="${h.day}" class="t${h.rows[v]?.stage}">${h.rows[v]?.stage || "–"}</span>`,
        )
        .join("")}</div>`,
    );
  }
  if (a === "nav") {
    page = +v;
    filter = "全部";
    if (page === 3 && market !== "全部") {
      market = "全部";
      compute();
    }
  }
  if (a === "sort") sort = v;
  if (a === "market") {
    market = v;
    return compute();
  }
  if (a === "span") span = +v;
  if (a === "trail") trail = +v;
  if (a === "filter") filter = v;
  if (a === "choose") current = s.list.find((i) => i.name === v).id;
  if (a === "cell" || a === "map") {
    page = 1;
    current = v;
    if (n) k = +n;
  }
  if (a === "now") k = 55;
  if (a === "step") k = Math.max(4, Math.min(55, k + Number(v)));
  if (a === "play" && !playing) {
    if (k === 55) k = 4;
    timer = setInterval(() => {
      if (++k === 55) stop();
      render();
    }, 950);
  }
  if (a === "star")
    return save({
      ...saved,
      fav: fav(v)
        ? saved.fav.filter((id) => id !== v)
        : [...(saved.fav || []), v],
    });
  if (a === "delete")
    return save({ ...saved, groups: saved.groups.filter((_, j) => j !== +v) });
  render();
  if (["cell", "map", "nav"].includes(a)) scrollTo(0, 0);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("g[data-do]"))
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
try {
  data = await load();
  if (data) {
    saved = await prefs();
    compute();
  }
} catch (e) {
  main.textContent = e.message;
}
