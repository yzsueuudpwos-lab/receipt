// 小工具：畫面共用的動作（提示、抽屜、波紋、數字滾動、按鈕震動層）
export const $ = (s, r = document) => r.querySelector(s);
export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c);
  return n;
}

let toastTimer;
export function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

export function countUp(node, to, ms = 650) {
  to = Number(to) || 0;
  if (reduced() || ms <= 0) { node.textContent = String(to); return; }
  const from = Number(node.textContent) || 0, t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
    node.textContent = String(Math.round(from + (to - from) * e));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function haptic() { try { navigator.vibrate && navigator.vibrate([10, 40, 14]); } catch { /* 沒有也沒關係 */ } }

// 大按鈕：按下回彈、波紋從手指位置出現、蓋一層 iPhone 觸覺開關。action 只會觸發一次。
export function cta(wrap, action) {
  const btn = wrap.querySelector(".btn");
  const label = el("label", { class: "hap", "aria-hidden": "true" });
  const sw = el("input", { type: "checkbox", tabindex: "-1" }); sw.setAttribute("switch", "");
  label.append(sw); wrap.append(label);
  const run = (e) => { if (e.target === sw) return; haptic(); action(e); };
  label.addEventListener("click", run);
  btn.addEventListener("click", (e) => { if (e.detail === 0) run(e); }); // 鍵盤 Enter／空白鍵
  wrap.addEventListener("pointerdown", (e) => {
    if (reduced()) return;
    const r = wrap.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    const rip = el("span", { class: "ripple" });
    rip.style.cssText = "width:" + d + "px;height:" + d + "px;left:" + (e.clientX - r.left - d / 2) + "px;top:" + (e.clientY - r.top - d / 2) + "px";
    wrap.append(rip); setTimeout(() => rip.remove(), 600);
  });
}

// 抽屜：從觸發按鈕位置長出來；locked＝不能點外面關閉（填表用）
let openCount = 0;
export function openDrawer({ title, body, origin, locked = false, onClose }) {
  const bd = el("div", { class: "backdrop" });
  const x = el("button", { class: "x", type: "button", "aria-label": "關閉" }, "✕");
  const dr = el("div", { class: "drawer", role: "dialog", "aria-modal": "true", "aria-label": title }, x, el("h2", {}, title), body);
  document.body.append(bd, dr); openCount++;
  const r = origin ? origin.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight, width: 0, height: 0 };
  dr.style.transformOrigin = (r.left + r.width / 2 - dr.offsetLeft) + "px " + (r.top + r.height / 2 - dr.offsetTop) + "px";
  requestAnimationFrame(() => requestAnimationFrame(() => { bd.classList.add("open"); dr.classList.add("open"); }));
  let closed = false;
  const close = () => {
    if (closed) return; closed = true; openCount--;
    bd.classList.remove("open"); dr.classList.remove("open");
    setTimeout(() => { bd.remove(); dr.remove(); onClose && onClose(); }, 170);
  };
  x.addEventListener("click", close);
  if (!locked) bd.addEventListener("click", close);
  return close;
}
