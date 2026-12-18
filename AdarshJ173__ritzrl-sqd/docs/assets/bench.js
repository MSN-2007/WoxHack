// Benchmarks page. Every number shown is read from data/bench.json (scripts/export_bench.py).
const COLORS = { hb: "#56B4E9", rl3: "#CC79A7", pt2: "#E69F00", sci: "#009E73", more_shots: "#0072B2" };
const NS = "http://www.w3.org/2000/svg";
const $ = (s) => document.querySelector(s);
const fmt = (x, d = 2) => (x == null || !isFinite(x) ? "n/a" : x.toFixed(d));
const big = (x) => (x == null ? "n/a" : x >= 1e6 ? (x / 1e6).toFixed(2) + "M" : x >= 1e3 ? (x / 1e3).toFixed(0) + "k" : x.toFixed(0));
const S = { D: null, bond: "mean", cost: "lookups", budget: null };
const MOLNAME = { N2: "N₂", N2_16: "N₂, 16 orbitals", C2H4: "Ethylene torsion", FORMAMIDE: "Formamide C–N twist" };
const UNIT = { N2: "Å", N2_16: "Å", C2H4: "°", FORMAMIDE: "°" };

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
function txt(p, x, y, s, a = {}) { const t = el("text", { x, y, ...a }, p); t.textContent = s; return t; }
const logs = (d0, d1, r0, r1) => { const a = Math.log10(d0), b = Math.log10(d1); return (v) => r0 + ((Math.log10(Math.max(v, d0)) - a) / (b - a)) * (r1 - r0); };
const lin = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
const tip = $("#tip");
function showTip(ev, html) {
  tip.innerHTML = html; tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
const hideTip = () => { tip.hidden = true; };
const row = (k, v) => `<div class="r"><span>${k}</span><span>${v}</span></div>`;
const label = (m) => S.D.labels[m] ?? m;
function ticks(lo, hi) { const t = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const k of [1, 2, 5]) { const v = k * 10 ** e; if (v >= lo && v <= hi) t.push(v); } return t; }

// held-out N2 runs at 12 orbitals, one per budget
const n2Runs = () => S.D.runs.filter((r) => r.mol === "N2" && r.noise.includes(0.05) && r.methods.includes("rl3"))
  .map((r) => ({ ...r, strings: Object.values(r.data["0.05"]).flat().find(Boolean)?.strings }))
  .sort((a, b) => a.strings - b.strings);
function point(run, m) {
  const rows = run.data["0.05"][m]; if (!rows) return null;
  const idx = S.bond === "mean" ? rows.map((_, i) => i) : [run.rs.indexOf(+S.bond)];
  const xs = idx.map((i) => rows[i]).filter(Boolean); if (!xs.length) return null;
  return { err: xs.reduce((a, x) => a + x.err, 0) / xs.length, lookups: xs[0].lookups, sec: xs[0].sec, select_sec: xs[0].select_sec, strings: xs[0].strings, n: xs[0].n };
}

function buildControls() {
  const runs = n2Runs(), rs = runs[0].rs;
  const bp = $("#bond-pills");
  for (const v of ["mean", ...rs]) {
    const b = document.createElement("button"); b.className = "pill"; b.setAttribute("role", "radio"); b.dataset.v = v;
    b.textContent = v === "mean" ? "All 5 held-out bonds" : `${v} Å`;
    b.onclick = () => { S.bond = String(v); update(); }; bp.appendChild(b);
  }
  const cp = $("#cost-pills");
  for (const [v, t] of [["lookups", "Determinants screened"], ["sec", "Seconds per run"]]) {
    const b = document.createElement("button"); b.className = "pill"; b.setAttribute("role", "radio"); b.dataset.v = v; b.textContent = t;
    b.onclick = () => { S.cost = v; update(); }; cp.appendChild(b);
  }
  const gp = $("#budget-pills");
  for (const r of runs) {
    const b = document.createElement("button"); b.className = "pill small"; b.setAttribute("role", "radio"); b.dataset.v = r.strings; b.textContent = `${r.strings} strings`;
    b.onclick = () => { S.budget = r.strings; update(); }; gp.appendChild(b);
  }
  S.budget = runs[0].strings;
  const lg = $("#legend");
  for (const m of ["pt2", "rl3", "hb", "more_shots", "sci"]) if (runs.some((r) => r.methods.includes(m)))
    lg.insertAdjacentHTML("beforeend", `<span><i style="background:${COLORS[m]}"></i>${label(m)}</span>`);
}
function sync() {
  document.querySelectorAll("#bond-pills .pill").forEach((b) => b.setAttribute("aria-checked", b.dataset.v === S.bond));
  document.querySelectorAll("#cost-pills .pill").forEach((b) => b.setAttribute("aria-checked", b.dataset.v === S.cost));
  document.querySelectorAll("#budget-pills .pill").forEach((b) => b.setAttribute("aria-checked", +b.dataset.v === S.budget));
}

function drawPareto() {
  const host = $("#pareto"); host.innerHTML = "";
  const runs = n2Runs(), W = 640, H = 380, m = { l: 58, r: 20, t: 14, b: 44 };
  const ms = ["hb", "rl3", "pt2"].concat(S.cost === "sec" ? ["more_shots"] : []);
  const series = ms.map((k) => ({ m: k, pts: runs.map((r) => ({ ...point(r, k), run: r })).filter((p) => p.err != null && p[S.cost] > 0) }));
  const all = series.flatMap((s) => s.pts);
  if (!all.length) { host.textContent = "No cost data in this file yet."; return; }
  const cx = all.map((p) => p[S.cost]), cy = all.map((p) => p.err);
  const x0 = Math.min(...cx) / 1.6, x1 = Math.max(...cx) * 1.6, y0 = Math.min(...cy) / 1.4, y1 = Math.max(...cy) * 1.4;
  const xs = logs(x0, x1, m.l, W - m.r), ys = logs(y0, y1, H - m.b, m.t);
  const s = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Error against classical screening cost" }, host);
  const g = el("g", { class: "grid" }, s), ax = el("g", { class: "axis" }, s);
  for (const v of ticks(y0, y1)) { el("line", { x1: m.l, x2: W - m.r, y1: ys(v), y2: ys(v) }, g); txt(ax, m.l - 8, ys(v) + 4, v >= 1 ? v.toFixed(0) : v.toFixed(1), { "text-anchor": "end", class: "num" }); }
  for (const v of ticks(x0, x1)) { el("line", { y1: m.t, y2: H - m.b, x1: xs(v), x2: xs(v) }, g); txt(ax, xs(v), H - m.b + 16, big(v), { "text-anchor": "middle", class: "num" }); }
  txt(ax, (m.l + W - m.r) / 2, H - 6, S.cost === "lookups" ? "determinants screened per run" : "wall-clock seconds per run", { "text-anchor": "middle" });
  txt(ax, 14, (m.t + H - m.b) / 2, "error vs FCI (mHa)", { transform: `rotate(-90 14 ${(m.t + H - m.b) / 2})`, "text-anchor": "middle" });
  for (const se of series) {
    const c = COLORS[se.m];
    el("path", { d: se.pts.map((p, i) => (i ? "L" : "M") + xs(p[S.cost]).toFixed(1) + "," + ys(p.err).toFixed(1)).join(""), fill: "none", stroke: c, "stroke-width": 2 }, s);
    for (const p of se.pts) {
      const on = p.strings === S.budget;
      const dot = el("circle", { cx: xs(p[S.cost]), cy: ys(p.err), r: on ? 6.5 : 4.5, fill: on ? c : "#fff", stroke: c, "stroke-width": 2, tabindex: 0, style: "cursor:pointer" }, s);
      const html = `<div class="h">${label(se.m)}</div>` + row("Subspace", `${p.strings} strings`) + row("Error vs FCI", `${fmt(p.err)} mHa`) +
        row("Determinants screened", big(p.lookups)) + row("Seconds per run", fmt(p.sec, 1)) + row("Of which choosing", `${fmt(p.select_sec, 1)} s`);
      dot.addEventListener("pointermove", (ev) => showTip(ev, html)); dot.addEventListener("pointerleave", hideTip);
      dot.addEventListener("click", () => { S.budget = p.strings; update(); });
    }
  }
}

function drawPerBond() {
  const host = $("#perbond"); host.innerHTML = "";
  const run = n2Runs().find((r) => r.strings === S.budget); if (!run) return;
  const ms = ["more_shots", "hb", "rl3", "pt2", "sci"].filter((k) => run.data["0.05"][k]);
  const W = 520, H = 340, m = { l: 48, r: 14, t: 12, b: 40 };
  const vals = ms.flatMap((k) => run.data["0.05"][k].filter(Boolean).map((x) => x.err));
  const y0 = Math.min(...vals) / 1.4, y1 = Math.max(...vals) * 1.4;
  const ys = logs(y0, y1, H - m.b, m.t), xs = lin(-0.5, run.rs.length - 0.5, m.l, W - m.r);
  const s = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Error per bond length" }, host);
  const g = el("g", { class: "grid" }, s), ax = el("g", { class: "axis" }, s);
  for (const v of ticks(y0, y1)) { el("line", { x1: m.l, x2: W - m.r, y1: ys(v), y2: ys(v) }, g); txt(ax, m.l - 8, ys(v) + 4, v >= 1 ? v.toFixed(0) : v.toFixed(1), { "text-anchor": "end", class: "num" }); }
  run.rs.forEach((r, i) => {
    if (S.bond !== "mean" && +S.bond !== r) el("rect", { x: xs(i) - 0.5 * (xs(1) - xs(0)), y: m.t, width: xs(1) - xs(0), height: H - m.b - m.t, fill: "#fff", opacity: 0.6 }, s);
    txt(ax, xs(i), H - m.b + 16, `${r} Å`, { "text-anchor": "middle", class: "num" });
  });
  const off = (j) => (j - (ms.length - 1) / 2) * 9;
  ms.forEach((k, j) => run.data["0.05"][k].forEach((x, i) => {
    if (!x) return;
    const cx = xs(i) + off(j), c = COLORS[k];
    if (x.se > 0) el("line", { x1: cx, x2: cx, y1: ys(Math.max(x.err - x.se, y0)), y2: ys(x.err + x.se), stroke: c, "stroke-width": 1.5 }, s);
    const d = el("circle", { cx, cy: ys(x.err), r: 4.2, fill: c, tabindex: 0 }, s);
    const html = `<div class="h">${label(k)}, ${run.rs[i]} Å</div>` + row("Error vs FCI", `${fmt(x.err)} ± ${fmt(x.se)} mHa`) + row("Seeds", x.n) + row("Subspace", `${x.strings} strings`);
    d.addEventListener("pointermove", (ev) => showTip(ev, html)); d.addEventListener("pointerleave", hideTip);
  }));
  $("#bond-title").textContent = `Error per held-out bond length, ${S.budget} strings`;
}

function drawZeroShot() {
  const zs = S.D.runs.filter((r) => r.mol !== "N2");
  if (!zs.length) return;
  $("#zeroshot").hidden = false;
  const grid = $("#zs-grid"); grid.innerHTML = "";
  for (const run of zs) {
    const P = run.noise.includes(0.05) ? "0.05" : String(run.noise[0]);
    const fig = document.createElement("figure"); fig.className = "panel";
    fig.innerHTML = `<figcaption><span>${MOLNAME[run.mol] ?? run.mol}</span><span class="hint">${+P * 100}% readout noise, mHa, log scale</span></figcaption><div class="chart"></div>`;
    grid.appendChild(fig);
    const host = fig.querySelector(".chart");
    const ms = ["more_shots", "hb", "rl3", "pt2", "sci"].filter((k) => run.data[P][k]);
    const W = 520, H = 300, m = { l: 48, r: 14, t: 12, b: 40 };
    const vals = ms.flatMap((k) => run.data[P][k].filter(Boolean).map((x) => Math.max(x.err, 1e-3)));
    const y0 = Math.max(Math.min(...vals) / 1.4, 1e-3), y1 = Math.max(...vals) * 1.4;
    const ys = logs(y0, y1, H - m.b, m.t), xs = lin(-0.5, run.rs.length - 0.5, m.l, W - m.r);
    const s = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${run.mol} zero-shot error` }, host);
    const g = el("g", { class: "grid" }, s), ax = el("g", { class: "axis" }, s);
    for (const v of ticks(y0, y1)) { el("line", { x1: m.l, x2: W - m.r, y1: ys(v), y2: ys(v) }, g); txt(ax, m.l - 8, ys(v) + 4, v >= 1 ? v.toFixed(0) : v >= 0.1 ? v.toFixed(1) : v.toFixed(2), { "text-anchor": "end", class: "num" }); }
    run.rs.forEach((r, i) => txt(ax, xs(i), H - m.b + 16, `${r}${UNIT[run.mol] ?? ""}`, { "text-anchor": "middle", class: "num" }));
    const off = (j) => (j - (ms.length - 1) / 2) * 9;
    ms.forEach((k, j) => run.data[P][k].forEach((x, i) => {
      if (!x) return;
      const c = COLORS[k], d = el("circle", { cx: xs(i) + off(j), cy: ys(Math.max(x.err, y0)), r: 4.2, fill: c, tabindex: 0 }, s);
      const html = `<div class="h">${label(k)}, ${run.rs[i]}${UNIT[run.mol] ?? ""}</div>` + row("Error vs FCI", `${fmt(x.err)} ± ${fmt(x.se)} mHa`) + row("Seeds", x.n) +
        row("Determinants screened", big(x.lookups));
      d.addEventListener("pointermove", (ev) => showTip(ev, html)); d.addEventListener("pointerleave", hideTip);
    }));
  }
}

function finding() {
  const runs = n2Runs(), r = runs.find((x) => x.strings === S.budget) ?? runs[0];
  const b = S.bond, keep = S.bond; S.bond = "mean";
  const hb = point(r, "hb"), rl = point(r, "rl3"), pt = point(r, "pt2"); S.bond = keep;
  if (!hb || !pt) return;
  const share = hb.lookups && pt.lookups ? (100 * hb.lookups / pt.lookups).toFixed(1) + "%" : null;
  $("#finding").innerHTML = `At ${r.strings} strings, averaged over the 5 held-out bonds, heat-bath CI is <b>${fmt(hb.err - pt.err)} mHa</b> behind full PT2 screening` +
    (share ? ` while screening <b>${share}</b> as many determinants` : "") + `. The learned PT2-free proposer averages ${fmt(rl.err)} mHa against heat-bath's ${fmt(hb.err)}, so it does not reliably improve on it (pre-registered test 3 failed).`;
}

function update() { sync(); drawPareto(); drawPerBond(); finding(); }

async function main() {
  S.D = await (await fetch("../data/bench.json")).json();
  buildControls(); update(); drawZeroShot();
}
main();
