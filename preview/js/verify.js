// 驗算：數量×單價＝金額、各列金額加起來＝合計。純函式，沒有畫面。
export const TOLERANCE = 0.5;

// 回傳 null＝空白；NaN＝不是數字；其他＝數字
export function toNum(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  s = s.replace(/[\s,，$＄元]|NT/gi, "");
  if (s === "") return null;
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

export const fmt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

// doc = { rows:[{name,qty,price,amount}], total }
// 回傳 { issues: { "r0.amount": "原因", total: "原因" }, count, sum }
export function verify(doc) {
  const issues = {};
  let sum = 0;
  let anyAmount = false;
  (doc.rows || []).forEach((r, i) => {
    const q = toNum(r.qty), p = toNum(r.price), a = toNum(r.amount);
    for (const [k, v] of [["qty", q], ["price", p], ["amount", a]]) {
      if (Number.isNaN(v)) issues["r" + i + "." + k] = "這格不是數字";
    }
    if (typeof a === "number" && !Number.isNaN(a)) { sum += a; anyAmount = true; }
    const ok = (v) => typeof v === "number" && !Number.isNaN(v);
    if (ok(q) && ok(p) && ok(a)) {
      const expect = q * p;
      if (Math.abs(expect - a) > TOLERANCE) {
        issues["r" + i + ".amount"] = fmt(q) + "×" + fmt(p) + "＝" + fmt(expect) + "，單上寫 " + fmt(a);
      }
    } else if (ok(q) && ok(p) && a === null) {
      issues["r" + i + ".amount"] = "金額空白，應該是 " + fmt(q * p);
    }
  });
  const t = toNum(doc.total);
  if (Number.isNaN(t)) issues.total = "這格不是數字";
  else if (typeof t === "number" && anyAmount && Math.abs(sum - t) > TOLERANCE) {
    issues.total = "各列加起來 " + fmt(sum) + "，單上合計 " + fmt(t);
  }
  return { issues, count: Object.keys(issues).length, sum };
}
