// 掃描舞台：辨識時的深色科技感畫面（2026-12-17 預覽版）
// open() 進場 →（真照片）等 AI 時持續掃描 → play() 逐筆卡片掃描、左右分流 → close() 收尾。
import { $, el, reduced } from "./ui.js";
import { toNum, fmt } from "./verify.js";

const ICON_OK = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".18"/><path d="M5.6 10.4l3 3 5.8-6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_BAD = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 2.6l8 14.2H2z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 7.8v4.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="10" cy="14.5" r="1.2" fill="currentColor"/></svg>';
const POINTS = 40;
const RING_C = 2 * Math.PI * 26;

let S = null; // 目前這一場

const sign = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n));
const isNum = (x) => typeof x === "number" && !Number.isNaN(x);

// 單據 → 要演出的卡片（每一列＋合計）
export function toItems(doc, v) {
  const out = [];
  doc.rows.forEach((r, i) => {
    if (!r.name && !r.qty && !r.price && !r.amount) return;
    const keys = Object.keys(v.issues).filter((k) => k.startsWith("r" + i + "."));
    const q = toNum(r.qty), p = toNum(r.price), a = toNum(r.amount);
    const ok = keys.length === 0;
    let fix = "", diff = "", should = "";
    if (!ok && isNum(q) && isNum(p) && isNum(a)) { should = "應為 " + fmt(q * p); diff = "差 " + sign(a - q * p); fix = should + "・" + diff; }
    else if (!ok) { fix = v.issues[keys[0]]; should = fix; }
    out.push({ name: r.name || "第 " + (i + 1) + " 列", q: r.qty || "—", p: r.price || "—", a: r.amount || "—", ok, fix, diff, should, total: false });
  });
  const t = toNum(doc.total);
  if (isNum(t) && out.length) {
    const ok = !v.issues.total;
    const should = ok ? "" : "應為 " + fmt(v.sum), diff = ok ? "" : "差 " + sign(t - v.sum);
    out.push({ name: "合計", sum: fmt(v.sum), a: doc.total, ok, fix: ok ? "" : should + "・" + diff, diff, should, total: true });
  }
  return out;
}

// ---------- 進場與收尾 ----------
export function open(imageUrl, { waiting = false } = {}) {
  close();
  S = { timers: [], anims: [], raf: 0, token: {}, waiting, n: 0, done: 0, ok: 0, bad: 0,
    pts: Array(POINTS).fill(0), speed: 0, ringT: 0, ringD: 0, lastPush: 0, playT0: 0, doneTimes: [] };
  $("#scanImg").src = imageUrl;
  $("#stgLeft").textContent = waiting ? "…" : "0";
  $("#okNum").textContent = "0"; $("#badNum").textContent = "0";
  $("#laneOk .lane-list").innerHTML = ""; $("#laneBad .lane-list").innerHTML = "";
  $("#cardSlot").innerHTML = "";
  $("#speedVal").textContent = waiting ? "讀取中" : "0.0";
  $("#ringPct").textContent = "0%";
  $("#ringArc").style.strokeDashoffset = String(RING_C);
  setStatus(waiting ? "AI 讀單據中" : "AI 逐筆驗算中");
  const sc = $("#scan");
  sc.classList.toggle("waiting", waiting); sc.classList.remove("leaving", "done", "playing");
  $("#skipBtn").hidden = waiting;
  document.body.classList.add("staging");
  setTheme("#090C12");
  requestAnimationFrame(() => { sizeLaser(); laserIdle(true); });
  addEventListener("resize", sizeLaser);
  if (waiting && !reduced()) S.timers.push(setInterval(detectBox, 320));
  S.raf = requestAnimationFrame(loop);
}

export function close() {
  if (!S) return;
  S.token = null;
  S.timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
  S.anims.forEach((a) => { try { a.cancel(); } catch { /* 已結束 */ } });
  cancelAnimationFrame(S.raf);
  removeEventListener("resize", sizeLaser);
  if (S.resolve) S.resolve();
  S = null;
  document.body.classList.remove("staging");
  setTheme(null);
}

// 真照片等待時：主程式每秒告訴舞台大約進度（0～0.95）
export function waitProgress(frac) { if (S) S.ringT = Math.max(0, Math.min(0.95, frac)) * 0.7; }

function setTheme(c) {
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (!m.dataset.orig) m.dataset.orig = m.content;
    m.content = c || m.dataset.orig;
  });
}
function setStatus(t) { $("#stgStatus").textContent = t; }

// ---------- 雷射 ----------
function sizeLaser() { const b = $("#scanBox"); if (b) b.style.setProperty("--h", b.clientHeight + "px"); }
function laserIdle(on) { $("#laser").classList.toggle("idle", on && !reduced()); }
function laserSweep(fromY, toY, ms) {
  const L = $("#laser"); L.classList.remove("idle");
  if (reduced()) return;
  const a = L.animate([
    { transform: "translateY(" + fromY + "px)", opacity: 0 },
    { opacity: 1, offset: 0.12 },
    { opacity: 1, offset: 0.88 },
    { transform: "translateY(" + toY + "px)", opacity: 0 },
  ], { duration: ms, easing: "cubic-bezier(.45,.05,.55,.95)", fill: "forwards" });
  S.anims.push(a);
}

// 等待時在單據上閃出「找到文字」的小框
function detectBox() {
  const box = $("#docWrap"); if (!box) return;
  const w = box.clientWidth, h = box.clientHeight;
  const bw = 30 + Math.random() * w * 0.4, bh = 10 + Math.random() * 12;
  const d = el("i", { class: "det" });
  d.style.cssText = "left:" + (Math.random() * (w - bw)) + "px;top:" + (h * 0.12 + Math.random() * h * 0.76) + "px;width:" + bw + "px;height:" + bh + "px";
  box.append(d); setTimeout(() => d.remove(), 1100);
}

// ---------- 儀表板（速度折線＋完成度圓環） ----------
function loop(t) {
  if (!S) return;
  if (t - S.lastPush > 110) {
    S.lastPush = t;
    let v;
    if (S.waiting) v = 0.25 + Math.random() * 0.35;
    else if (S.n && S.done >= S.n) v = S.pts[POINTS - 1];
    else {
      const now = performance.now();
      S.doneTimes = S.doneTimes.filter((x) => now - x < 1800);
      const inst = S.doneTimes.length / 1.8;
      const target = S.playT0 && S.done < S.n ? Math.max(inst, 0.3) : inst;
      S.speed += (target - S.speed) * 0.25;
      v = Math.max(0, S.speed * (0.92 + Math.random() * 0.16));
      $("#speedVal").textContent = v.toFixed(1);
    }
    S.pts.push(v); S.pts.shift();
    drawSpark();
  }
  S.ringD += (S.ringT - S.ringD) * 0.14;
  if (Math.abs(S.ringT - S.ringD) < 0.002) S.ringD = S.ringT;
  $("#ringArc").style.strokeDashoffset = String(RING_C * (1 - S.ringD));
  $("#ringPct").textContent = Math.round(S.ringD * 100) + "%";
  S.raf = requestAnimationFrame(loop);
}
function drawSpark() {
  const max = Math.max(2, ...S.pts) * 1.2, W = 200, H = 48;
  const xy = S.pts.map((v, i) => [(i / (POINTS - 1)) * W, H - 3 - (v / max) * (H - 8)]);
  const line = xy.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  $("#sparkLine").setAttribute("d", line);
  $("#sparkArea").setAttribute("d", line + " L" + W + " " + H + " L0 " + H + " Z");
  const last = xy[xy.length - 1]; const dot = $("#sparkDot");
  dot.setAttribute("cx", String(last[0])); dot.setAttribute("cy", String(last[1]));
}

// ---------- 數字跳動 ----------
function bump(node, text) {
  node.textContent = text;
  if (reduced()) return;
  node.animate([{ transform: "translateY(35%) scale(.92)", opacity: .35 }, { transform: "none", opacity: 1 }], { duration: 240, easing: "cubic-bezier(.22,1,.36,1)" });
}

// ---------- 卡片 ----------
function makeCard(it) {
  const math = it.total
    ? el("div", { class: "ic-math" }, el("span", { class: "ic-l" }, "各列加總"), el("b", {}, it.sum), el("i", { class: "ic-op eq" }, "＝"), el("b", { class: "ic-a" }, it.a))
    : el("div", { class: "ic-math" }, el("b", {}, it.q), el("i", { class: "ic-op" }, "×"), el("b", {}, it.p), el("i", { class: "ic-op eq" }, "＝"), el("b", { class: "ic-a" }, it.a));
  return el("div", { class: "icard" + (it.total ? " total" : "") }, el("div", { class: "ic-name" }, it.name), math, el("div", { class: "ic-v" }, el("span", { class: "ic-wait" }, "驗算中…")));
}
function verdict(card, it) {
  const v = card.querySelector(".ic-v");
  if (it.ok) { card.classList.add("ok"); v.innerHTML = ICON_OK + "<span>驗算正確</span>"; }
  else { card.classList.add("bad"); card.querySelector(".eq").textContent = "≠"; v.innerHTML = ICON_BAD + "<span></span>"; v.lastChild.textContent = it.fix; }
}
function makeChip(it) {
  if (it.ok) return el("div", { class: "chip ok" }, el("span", { class: "cn" }, it.name), el("span", { class: "ca" }, it.a));
  const f = it.total ? "加總 " + it.sum + " ≠ " + it.a : it.q + "×" + it.p + " ≠ " + it.a;
  return el("div", { class: "chip bad" }, el("span", { class: "cn" }, it.name), el("span", { class: "cd" }, it.diff), el("span", { class: "cf" }, f), el("span", { class: "cs" }, it.should));
}
function land(it) {
  const lane = it.ok ? $("#laneOk") : $("#laneBad");
  const list = lane.querySelector(".lane-list");
  const chip = makeChip(it); list.prepend(chip);
  while (list.children.length > 6) list.lastChild.remove();
  if (!reduced()) chip.animate([{ transform: "translateY(-10px) scale(.92)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.34,1.4,.64,1)" });
  if (it.ok) bump($("#okNum"), String(++S.ok)); else bump($("#badNum"), String(++S.bad));
  if (!reduced()) lane.animate([{ boxShadow: "0 0 0 0 transparent" }, { boxShadow: it.ok ? "0 0 0 2px rgba(34,255,136,.45)" : "0 0 0 2px rgba(255,69,58,.55)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 420 });
}

function wait(ms, tok) { return new Promise((r) => { if (!S || S.token !== tok) return r(); S.timers.push(setTimeout(r, ms)); }); }

async function runCard(it, D, extra, tok) {
  const slot = $("#cardSlot"); const box = $("#scanBox");
  const card = makeCard(it); slot.append(card);
  const enter = card.animate([{ transform: "translate(-50%,-50%) translateY(70px) scale(.86)", opacity: 0 }, { transform: "translate(-50%,-50%)", opacity: 1 }],
    { duration: Math.max(200, D * 0.24), easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
  S.anims.push(enter);
  await wait(D * 0.16, tok); if (!S || S.token !== tok) return;
  const br = box.getBoundingClientRect(), cr = card.getBoundingClientRect();
  const top = cr.top - br.top - 14, bottom = cr.bottom - br.top + 10;
  laserSweep(top, bottom, D * 0.42);
  await wait(D * 0.42, tok); if (!S || S.token !== tok) return;
  verdict(card, it);
  S.done++; S.doneTimes.push(performance.now());
  bump($("#stgLeft"), String(S.n - S.done));
  S.ringT = S.ring0 + (1 - S.ring0) * (S.done / S.n);
  if (!it.ok && !reduced()) S.anims.push(card.animate([
    { transform: "translate(-50%,-50%)" }, { transform: "translate(calc(-50% - 7px),-50%)" }, { transform: "translate(calc(-50% + 6px),-50%)" },
    { transform: "translate(calc(-50% - 3px),-50%)" }, { transform: "translate(-50%,-50%)" }], { duration: 320, composite: "replace" }));
  await wait(D * 0.16 + extra, tok); if (!S || S.token !== tok) return;
  // 飛出分流
  const lane = (it.ok ? $("#laneOk") : $("#laneBad")).querySelector(".lane-list");
  const lr = lane.getBoundingClientRect(), c2 = card.getBoundingClientRect();
  const dx = lr.left + lr.width / 2 - (c2.left + c2.width / 2), dy = lr.top + 22 - (c2.top + c2.height / 2);
  const rot = it.ok ? -10 : 10;
  const fly = card.animate([
    { transform: "translate(-50%,-50%)", opacity: 1 },
    { transform: "translate(-50%,-50%) translate(" + dx * 0.45 + "px," + (dy * 0.3 - 26) + "px) scale(.78) rotate(" + rot / 2 + "deg)", opacity: 1, offset: 0.45 },
    { transform: "translate(-50%,-50%) translate(" + dx + "px," + dy + "px) scale(.34) rotate(" + rot + "deg)", opacity: 0 },
  ], { duration: Math.max(300, D * 0.38), easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards" });
  S.anims.push(fly);
  await new Promise((r) => { fly.onfinish = r; fly.oncancel = r; });
  if (!S || S.token !== tok) return;
  card.remove();
  land(it);
}

// 逐筆演出；回傳 Promise，演完（或按「跳過動畫」）才結束
export function play(doc, v, { targetMs = 7200 } = {}) {
  if (!S) return Promise.resolve();
  const items = toItems(doc, v);
  const tok = S.token;
  S.waiting = false; S.n = items.length; S.done = 0; S.ring0 = S.ringT; S.playT0 = performance.now();
  const sc = $("#scan"); sc.classList.remove("waiting"); sc.classList.add("playing");
  S.timers.forEach((t) => clearInterval(t));
  $("#skipBtn").hidden = false;
  setStatus("AI 逐筆驗算中");
  $("#stgLeft").textContent = String(items.length);
  $("#speedVal").textContent = "0.0";
  return new Promise((resolve) => {
    S.resolve = resolve;
    const finish = () => { if (S && S.resolve === resolve) { S.resolve = null; resolve(); } };
    $("#skipBtn").onclick = () => { if (S) S.token = {}; finish(); };
    (async () => {
      if (reduced() || !items.length) {
        items.forEach((it) => land(it));
        S.done = S.n; $("#stgLeft").textContent = "0"; S.ringT = 1; sc.classList.add("done"); setStatus("驗算完成");
        await wait(900, tok); finish(); return;
      }
      const bads = items.filter((x) => !x.ok).length;
      const EXTRA = 420;
      const D = Math.min(1500, Math.max(380, (targetMs - 1400 - bads * EXTRA) / (0.88 * (items.length - 1) + 1.1)));
      // 開場：雷射掃過整張單據
      laserIdle(false);
      const bh = $("#scanBox").clientHeight;
      laserSweep(-10, bh, 520);
      await wait(560, tok); if (!S || S.token !== tok) return;
      sc.classList.add("dim");
      const runs = [];
      for (const it of items) {
        runs.push(runCard(it, D, it.ok ? 0 : EXTRA, tok));
        await wait(D * 0.88 + (it.ok ? 0 : EXTRA), tok); if (!S || S.token !== tok) return;
      }
      await Promise.all(runs); if (!S || S.token !== tok) return;
      S.ringT = 1; sc.classList.add("done"); setStatus("驗算完成");
      $("#speedVal").textContent = (S.n / ((performance.now() - S.playT0) / 1000)).toFixed(1);
      await wait(620, tok); if (!S || S.token !== tok) return;
      sc.classList.add("leaving");
      await wait(240, tok);
      finish();
    })();
  });
}
