import { CONFIG } from "../config.js";
import { submitWish, LINE_URL as SHARED_LINE_URL } from "./shared-wish.js";
import { verify, fmt } from "./verify.js";
import { recognize, hasBackend, backendStatus } from "./recognizers.js";
import * as usage from "./usage.js";
import { buildXlsx, xlsxFileName } from "./xlsx.js";
import { setupCard } from "./install.js";
import { $, el, cta, toast, countUp, openDrawer, reduced } from "./ui.js";
import * as stage from "./stage.js";

const SAMPLES = [{ id: "s1", name: "出貨單" }, { id: "s2", name: "進貨單" }];
let sampleIdx = 0;
let current = null; // { doc, imageUrl, demo }
let revealed = false;

// ---------- 畫面切換 ----------
function show(id) {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === id));
  scrollTo(0, 0);
}

// ---------- 首頁 ----------
function refreshUsage(animate) {
  const u = usage.summary();
  const set = (id, v) => (animate ? countUp($(id), v) : ($(id).textContent = String(v)));
  set("#usedNum", u.used); set("#usedNum2", u.used); set("#savedMin", u.minutesSaved);
  $("#meterFill").style.transform = "scaleX(" + Math.min(1, u.used / u.limit) + ")";
  $("#meterFill").style.transformOrigin = "left";
  $("#meterFill").style.width = "100%";
}

function helpRow(target) {
  const wish = el("button", { class: "pill", type: "button", onclick: (e) => openWish(e.currentTarget) }, "許願");
  const line = el("a", { class: "pill line", href: CONFIG.lineUrl, target: "_blank", rel: "noopener" }, "LINE 客服");
  target.append(wish, line);
}

function updateSwap() { $("#swapSample").textContent = "換成「" + SAMPLES[(sampleIdx + 1) % 2].name + "」範例"; }

// ---------- 啟動辨識 ----------
async function start(input) {
  const demo = Boolean(input.sampleId);
  const scan = $("#scan"); scan.classList.toggle("long", !demo);
  const sub = $("#scanSub");
  sub.hidden = demo;
  const imgUrl = demo ? "samples/" + input.sampleId + ".png" : URL.createObjectURL(input.file);
  stage.open(imgUrl, { waiting: !demo });
  show("scan");
  let tick = null;
  if (!demo) {
    $("#scanMsg").textContent = "AI 正在讀單據";
    sub.textContent = "請稍等，正在連線…";
    const st = await backendStatus();
    const avg = Math.max(15, Math.round((st && st.avgSeconds) || 35));
    const ahead = (st && st.queue) || 0;
    const est = avg * (ahead + 1);
    const t0 = Date.now();
    const draw = () => {
      const sec = Math.round((Date.now() - t0) / 1000);
      const head = ahead ? "前面有 " + ahead + " 張在排隊，" : "";
      sub.textContent = sec < est ? head + "大約 " + est + " 秒，已經 " + sec + " 秒" : "快好了，再等一下（已經 " + sec + " 秒）";
      stage.waitProgress(sec / est);
    };
    draw(); tick = setInterval(draw, 1000);
  }
  try {
    const res = await recognize(input);
    if (tick) { clearInterval(tick); tick = null; }
    if (!demo) usage.recordSheet({ rows: res.doc.rows.length, errors: verify(res.doc).count });
    current = { doc: res.doc, imageUrl: res.imageUrl, demo };
    await stage.play(res.doc, verify(res.doc), { targetMs: demo ? 7200 : 5000 });
    stage.close();
    renderResult();
    refreshUsage(false);
  } catch (err) {
    stage.close();
    show("home");
    openRetry(input, err && err.code ? err.message : "這張暫時處理失敗，請再試一次。");
    console.warn(err);
  } finally { if (tick) clearInterval(tick); }
}

function openRetry(input, message) {
  const close = openDrawer({
    title: "這次沒讀出來",
    body: el("div", {}, el("p", {}, message),
      el("div", { class: "acts" },
        el("button", { class: "pill purple", type: "button", onclick: () => { close(); setTimeout(() => start(input), 180); } }, "再試一次"),
        el("button", { class: "pill", type: "button", onclick: () => { close(); setTimeout(startDemo, 180); } }, "先用範例看看"))),
  });
}

function startDemo() { start({ sampleId: SAMPLES[sampleIdx].id }); }

function onPick() {
  if (!hasBackend()) { openPreviewNotice($("#pickBtn")); return; }
  if (!usage.canUse()) { openQuotaNotice($("#pickBtn")); return; }
  $("#file").click();
}

function openPreviewNotice(origin) {
  const close = openDrawer({
    title: "這是預覽版", origin,
    body: el("div", {},
      el("p", {}, "AI 辨識還沒接上，所以現在讀不了你的照片。"),
      el("p", {}, "先用範例單據，看看會變成什麼樣子。"),
      el("div", { class: "acts" },
        el("button", { class: "pill purple", type: "button", onclick: () => { close(); setTimeout(startDemo, 180); } }, "用範例單據試試"),
        el("button", { class: "pill", type: "button", onclick: () => close() }, "知道了"))),
  });
}
function openQuotaNotice(origin) {
  const close = openDrawer({
    title: "本月免費張數用完了", origin,
    body: el("div", {}, el("p", {}, "每月免費 30 張，下個月會重新計算。"), el("p", { class: "note" }, usage.PLAN.name + " " + usage.PLAN.price + "，即將推出。"),
      el("div", { class: "acts" }, el("button", { class: "pill", type: "button", onclick: () => close() }, "知道了"))),
  });
}

// ---------- 結果表格 ----------
const rowsEl = () => $("#rows");
function addRow(r, i, animate) {
  const mk = (k, mode) => { const inp = el("input", { type: "text", "data-k": k, "data-i": String(i), autocomplete: "off", enterkeyhint: "next", "aria-label": ({ name: "品名", qty: "數量", price: "單價", amount: "金額" })[k] }); if (mode) inp.setAttribute("inputmode", mode); inp.value = r[k] || ""; return inp; };
  const row = el("div", { class: "row", style: "--i:" + (animate ? i : 0) });
  if (!animate) row.style.animation = "none";
  const g = el("div", { class: "grid" }, mk("name"), mk("qty", "decimal"), mk("price", "decimal"), mk("amount", "decimal"));
  row.append(g, el("p", { class: "why", hidden: "" }));
  row.dataset.i = String(i);
  rowsEl().append(row);
}

function readDoc() {
  const rows = [...rowsEl().children].map((row) => {
    const o = {}; row.querySelectorAll("input").forEach((inp) => (o[inp.dataset.k] = inp.value)); return o;
  });
  return { company: $("#fCompany").value, date: $("#fDate").value, no: $("#fNo").value, rows, total: $("#fTotal").value };
}

let lastCount = -1;
function recheck(first) {
  const doc = readDoc(); const v = verify(doc);
  [...rowsEl().children].forEach((row, i) => {
    let why = "";
    row.querySelectorAll("input").forEach((inp) => {
      const reason = v.issues["r" + i + "." + inp.dataset.k];
      const wasBad = inp.classList.contains("bad");
      inp.classList.toggle("bad", Boolean(reason));
      inp.classList.toggle("hit", Boolean(reason) && first);
      if (reason) why = reason; else if (wasBad) inp.classList.remove("hit");
    });
    const w = row.querySelector(".why"); w.hidden = !why; w.textContent = why ? "不對：" + why : "";
  });
  const tot = $("#fTotal"); tot.classList.toggle("bad", Boolean(v.issues.total)); tot.classList.toggle("hit", Boolean(v.issues.total) && first);
  const tw = $("#totalWhy"); tw.hidden = !v.issues.total; tw.textContent = v.issues.total ? "不對：" + v.issues.total : "";
  const b = $("#banner"); b.classList.toggle("ok", v.count === 0);
  const num = $("#bannerNum");
  if (first) { num.textContent = "0"; setTimeout(() => countUp(num, v.count, 500), 450); } else num.textContent = String(v.count);
  $("#bannerText").textContent = v.count === 0 ? "全部對得上" : "個地方對不起來";
  if (v.count === 0) num.textContent = "✓";
  if (!first && v.count !== lastCount) { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
  lastCount = v.count;
  return v;
}

function renderResult() {
  const d = current.doc;
  $("#fCompany").value = d.company; $("#fDate").value = d.date; $("#fNo").value = d.no; $("#fTotal").value = d.total;
  rowsEl().innerHTML = "";
  d.rows.forEach((r, i) => addRow(r, i, !reduced()));
  $("#demoTag").hidden = !current.demo;
  $("#dlText").textContent = "下載 Excel";
  lastCount = -1; revealed = true;
  show("result");
  recheck(true);
}

function download() {
  const doc = readDoc(); const v = verify(doc);
  const blob = buildXlsx(doc, v.issues); const name = xlsxFileName(doc);
  const a = el("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  if (!current.demo) usage.recordDownload();
  const t = $("#dlText"); t.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path class="draw" d="M5 13l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg> 已下載';
  toast(v.count ? "已下載，紅色格子也保留了" : "已下載");
  setTimeout(() => { t.textContent = "下載 Excel"; }, 2200);
}

// ---------- 許願（宇智速共用許願池） ----------
function openWish(origin) {
  const draftKey = "ptbx_wish_draft";
  const lineHref = SHARED_LINE_URL || CONFIG.lineUrl || "https://lin.ee/sp7xKD6";
  const ta = el("textarea", { maxlength: "1000", placeholder: "想要什麼功能或建議？一句話就好（最多 1000 字）", "aria-label": "許願內容" });
  ta.value = localStorage.getItem(draftKey) || "";
  ta.addEventListener("input", () => localStorage.setItem(draftKey, ta.value));
  const contact = el("input", { type: "text", placeholder: "怎麼聯絡你（選填，Email 或 LINE）", maxlength: "120", autocomplete: "off", "aria-label": "聯絡方式" });
  const errEl = el("p", { style: "color:#d93025;font-size:13px;margin:6px 0 0;min-height:18px", role: "alert" });
  let category = "wish";
  const intro = el("p", {}, "想要什麼功能或建議？送出後會進到宇智速共用許願池。");
  const segStyle = "flex:1;min-height:38px;border:0;border-radius:9px;font:inherit;font-size:15px;font-weight:600;background:transparent;color:var(--ink);cursor:pointer";
  const bWish = el("button", { type: "button", role: "tab", "data-cat-btn": "wish", "aria-selected": "true", style: segStyle }, "💡 許願／建議");
  const bCollab = el("button", { type: "button", role: "tab", "data-cat-btn": "collab", "aria-selected": "false", style: segStyle }, "🤝 合作洽談");
  const seg = el("div", { class: "yzsu-cat", role: "tablist", "aria-label": "留言類型", style: "display:flex;gap:2px;padding:2px;margin:4px 0 12px;border-radius:11px;background:var(--fill)" }, bWish, bCollab);
  const paintCat = () => {
    const col = category === "collab";
    for (const [b, on] of [[bWish, !col], [bCollab, col]]) {
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.style.background = on ? "var(--card)" : "transparent";
      b.style.boxShadow = on ? "0 1px 3px rgba(0,0,0,.12)" : "none";
    }
    intro.textContent = col ? "合作洽談留言：想討論客製網站、AI 自動化、異業合作或其他商業想法，歡迎留言…" : "想要什麼功能或建議？送出後會進到宇智速共用許願池。";
    ta.placeholder = col ? "合作洽談留言（最多 1000 字）" : "想要什麼功能或建議？一句話就好（最多 1000 字）";
    ta.setAttribute("aria-label", col ? "合作洽談留言" : "許願內容");
    contact.placeholder = col ? "聯絡方式（建議填寫 LINE ID、電話或 Email，方便我們聯繫您）" : "怎麼聯絡你（選填，Email 或 LINE）";
    send.textContent = col ? "送出合作留言" : "送出許願";
    errEl.textContent = "";
  };
  bWish.addEventListener("click", () => { category = "wish"; paintCat(); });
  bCollab.addEventListener("click", () => { category = "collab"; paintCat(); });
  const body = el("div", {}, seg, intro, ta, contact, errEl);
  const acts = el("div", { class: "acts", style: "flex-wrap:wrap;gap:8px" });
  const send = el("button", { class: "pill purple", type: "button" }, "送出許願");
  const lineBtn = el("a", { class: "pill line", href: lineHref, target: "_blank", rel: "noopener noreferrer" }, "💬 直接加宇智速官方 LINE");
  acts.append(send, lineBtn); body.append(acts);
  const close = openDrawer({ title: "許願池", body, origin, locked: true });
  paintCat();
  send.addEventListener("click", async () => {
    errEl.textContent = "";
    const text = ta.value.trim();
    if (!text) { errEl.textContent = "先寫一下想許願的內容喔"; toast("先寫一句話吧"); return; }
    send.disabled = true; send.textContent = "送出中…";
    try {
      await submitWish({ site: "拍單變表", wish: text, contact: contact.value.trim(), siteUrl: window.location.href, category });
      localStorage.removeItem(draftKey);
      body.innerHTML = "";
      body.append(
        el("p", { "data-done-cat": category }, category === "collab" ? "收到你的合作洽談留言了！宇智速會盡快聯繫你。" : "收到你的許願了！宇智速會認真看每一則建議。"),
        el("div", { class: "acts", style: "flex-wrap:wrap;gap:8px" },
          el("a", { class: "pill line", href: lineHref, target: "_blank", rel: "noopener noreferrer" }, "💬 加宇智速官方 LINE"),
          el("button", { class: "pill purple", type: "button", onclick: () => close() }, "完成")
        )
      );
      toast("謝謝你，已送進宇智速許願池");
    } catch (err) {
      send.disabled = false; send.textContent = category === "collab" ? "送出合作留言" : "送出許願";
      errEl.textContent = "送出失敗，請稍後再試，或直接點下方按鈕加官方 LINE。";
      toast("送出失敗，請稍後再試");
    }
  });
}

function openOriginal(origin) {
  const body = el("div", {}, el("img", { class: "orig", src: current.imageUrl, alt: "原單據" }));
  openDrawer({ title: "原單據", body, origin });
}

// ---------- 接線 ----------
function init() {
  refreshUsage(true);
  helpRow($("#helpHome")); helpRow($("#helpResult"));
  setupCard(); updateSwap();
  cta($("[data-cta=demo]"), startDemo);
  cta($("[data-cta=pick]"), onPick);
  cta($("[data-cta=download]"), download);
  $("#file").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) start({ file: f }); });
  $("#swapSample").addEventListener("click", () => { sampleIdx = (sampleIdx + 1) % 2; updateSwap(); toast("已換成" + SAMPLES[sampleIdx].name + "範例"); });
  $("#backBtn").addEventListener("click", () => { show("home"); refreshUsage(true); });
  $("#origBtn").addEventListener("click", (e) => openOriginal(e.currentTarget));
  $("#addRow").addEventListener("click", () => { const i = rowsEl().children.length; addRow({}, i, false); rowsEl().lastChild.querySelector("input").focus(); });
  // 輸入即重算（注音選字中不重算）
  let composing = false;
  $("#result").addEventListener("compositionstart", () => (composing = true));
  $("#result").addEventListener("compositionend", () => { composing = false; recheck(false); });
  $("#result").addEventListener("input", () => { if (!composing) recheck(false); });
  $("#result").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && !e.isComposing) e.target.blur(); });
  // ?demo=1：直接跑範例（錄影或測試用）
  if (new URLSearchParams(location.search).get("demo")) setTimeout(startDemo, 300);
}
init();
