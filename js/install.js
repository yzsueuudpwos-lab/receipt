// 加到主畫面教學：iPhone Safari／Android Chrome／LINE 內建瀏覽器／電腦
import { $, el, openDrawer, toast } from "./ui.js";

let deferred = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; });

export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

export function detect() {
  const sim = new URLSearchParams(location.search).get("sim");
  if (sim) return sim;
  const ua = navigator.userAgent;
  if (/Line\//i.test(ua)) return "line";
  if (/FBAN|FBAV|Instagram/i.test(ua)) return "fb";
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return /CriOS|FxiOS|EdgiOS/.test(ua) ? "ios-other" : "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

const shareIcon = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" fill="none" stroke="#6D4AFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const plusIcon = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="#6D4AFF" stroke-width="2.4"/><path d="M12 8v8M8 12h8" stroke="#6D4AFF" stroke-width="2.4" stroke-linecap="round"/></svg>';
const step = (n, html) => el("div", { class: "step" }, el("i", {}, String(n)), el("span", { html }));
const url = () => location.origin + location.pathname;

export function openInstall(origin) {
  const kind = detect(); const body = el("div");
  let title = "加到主畫面";
  if (isStandalone()) { body.append(el("p", {}, "你已經加到主畫面了。")); }
  else if (kind === "ios") {
    body.append(step(1, "點下面的「分享」" + shareIcon), step(2, "往下找「加入主畫面」" + plusIcon), step(3, "點右上角「加入」"),
      el("p", { class: "note" }, "如果看不到分享鈕，先點右下角的「⋯」。"));
  } else if (kind === "ios-other") {
    body.append(el("p", {}, "iPhone 要用 Safari 才能加到主畫面。"), el("div", { class: "acts" }, el("button", { class: "pill purple", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(url()); toast("網址已複製，去 Safari 貼上"); } catch { toast("請長按網址複製"); } } }, "複製網址")));
  } else if (kind === "android") {
    if (deferred) body.append(el("p", {}, "按一下就能裝好。"), el("div", { class: "acts" }, el("button", { class: "pill purple", type: "button", onclick: async () => { deferred.prompt(); await deferred.userChoice; deferred = null; } }, "安裝到主畫面")));
    else body.append(step(1, "點右上角「⋮」"), step(2, "點「加到主畫面」或「安裝應用程式」"), step(3, "點「安裝」"));
  } else if (kind === "line" || kind === "fb") {
    title = "先用瀏覽器開啟";
    body.append(el("p", {}, "這裡面不能加到主畫面。請先用瀏覽器打開。"), el("div", { class: "acts" }, el("a", { class: "pill purple", href: url() + "?openExternalBrowser=1", target: "_blank", rel: "noopener" }, "用瀏覽器開啟"), el("button", { class: "pill", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(url()); toast("網址已複製"); } catch { toast("請長按網址複製"); } } }, "複製網址")));
  } else body.append(el("p", {}, "電腦：看網址列最右邊的「安裝」圖示，按一下就好。"));
  return openDrawer({ title, body, origin });
}

export function setupCard() {
  if (isStandalone()) { $("#a2hsCard").hidden = true; return; }
  $("#a2hsBtn").addEventListener("click", (e) => openInstall(e.currentTarget));
}
