// 可抽換的辨識器：示範版（讀範例）／真 AI（打後端）。換服務只改 config.js 的 recognizerUrl。
import { CONFIG } from "../config.js";

export class NoBackendError extends Error {}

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
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

async function remoteRecognizer({ file }) {
  const image = await shrink(file);
  const res = await fetch(CONFIG.recognizerUrl, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image, lang: "zh-TW" }),
  });
  if (!res.ok) throw new Error("辨識服務回應 " + res.status);
  return { doc: normalize(await res.json()), imageUrl: image };
}

export const hasBackend = () => Boolean(CONFIG.recognizerUrl);

// 入口：給 { sampleId } 走示範；給 { file } 走真 AI（沒設定就丟 NoBackendError）
export async function recognize(input) {
  if (input.sampleId) return demoRecognizer(input);
  if (!hasBackend()) throw new NoBackendError("preview");
  return remoteRecognizer(input);
}
