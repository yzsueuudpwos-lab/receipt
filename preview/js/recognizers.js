// 可抽換的辨識器：示範版（讀範例）／真 AI（打後端）。換服務只改 config.js 的 recognizerUrl。
import { CONFIG } from "../config.js";

export class NoBackendError extends Error {}
export class RecognizeError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

const healthUrl = () => CONFIG.recognizerUrl.replace(/\/recognize$/, "/health");
// 問後端現在排隊幾張、平均幾秒；失敗回 null（不擋流程）
export async function backendStatus() {
  if (!CONFIG.recognizerUrl) return null;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
  try { const r = await fetch(healthUrl(), { cache: "no-store", signal: ctl.signal }); return r.ok ? await r.json() : null; }
  catch { return null; } finally { clearTimeout(t); }
}

const clean = (v) => (v === null || v === undefined ? "" : String(v).trim());

// 後端回傳格式必須是：{ date, company, no, rows:[{name,qty,price,amount}], total }
export function normalize(d) {
  return {
    kind: clean(d.kind), date: clean(d.date), company: clean(d.company), no: clean(d.no),
    rows: (d.rows || []).map((r) => ({ name: clean(r.name), qty: clean(r.qty), price: clean(r.price), amount: clean(r.amount) })),
    total: clean(d.total),
  };
}

async function demoRecognizer({ sampleId }) {
  const res = await fetch("samples/samples.json");
  const all = await res.json();
  const s = all[sampleId] || all.s1;
  return { doc: normalize(s.doc), imageUrl: "samples/" + s.id + ".png" };
}

// 縮圖：長邊 1600px、JPEG，手機照片 5MB 會變 300KB 左右
async function shrink(file, max = 1600) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new RecognizeError("這個檔案打不開，請換一張照片（JPG 或 PNG）。", "decode"); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

async function remoteRecognizer({ file }) {
  const image = await shrink(file, 1024);
  if (image.length > 5_400_000) throw new RecognizeError("照片太大了，請重新拍一張。", "too_big");
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 200000);
  let res;
  try {
    res = await fetch(CONFIG.recognizerUrl, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image, lang: "zh-TW" }), signal: ctl.signal,
    });
  } catch {
    throw new RecognizeError("連不上 AI，可能是網路不穩，請再試一次。", "network");
  } finally { clearTimeout(t); }
  if (!res.ok) {
    let msg = "AI 這次沒讀出來，請再試一次。";
    try { const j = await res.json(); if (j.message) msg = j.message; } catch { /* 用預設訊息 */ }
    throw new RecognizeError(msg, "http_" + res.status);
  }
  const doc = normalize(await res.json());
  if (!doc.rows.length) throw new RecognizeError("這張看不出品項。請把整張單據放進畫面、拍清楚一點再試。", "empty");
  return { doc, imageUrl: image };
}

export const hasBackend = () => Boolean(CONFIG.recognizerUrl);

// 入口：給 { sampleId } 走示範；給 { file } 走真 AI（沒設定就丟 NoBackendError）
export async function recognize(input) {
  if (input.sampleId) return demoRecognizer(input);
  if (!hasBackend()) throw new NoBackendError("preview");
  return remoteRecognizer(input);
}
