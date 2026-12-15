// 用量與「幫你省時間」紀錄：全部集中在這支，以後換成後端或收費只改這裡。
const KEY = "ptbx_usage_v1";
export const FREE_LIMIT = 30; // 每月免費張數
export const PLAN = { name: "月費方案", price: "NT$199–299／月", available: false };
// 估算：人工打一列約 36 秒，另外每張核對加翻找約 2 分鐘
export const MIN_PER_ROW = 0.6;
export const MIN_PER_SHEET = 2;

const monthKey = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { months: {} }; } catch { return { months: {} }; } };
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 無痕模式存不了也沒關係 */ } };

export function summary() {
  const m = load().months[monthKey()] || { sheets: 0, rows: 0, errors: 0, downloads: 0, log: [] };
  const minutes = Math.round(m.sheets * MIN_PER_SHEET + m.rows * MIN_PER_ROW);
  return { used: m.sheets, limit: FREE_LIMIT, left: Math.max(0, FREE_LIMIT - m.sheets), rows: m.rows, errors: m.errors, downloads: m.downloads, minutesSaved: minutes, month: monthKey() };
}
export const canUse = () => summary().left > 0;

// 真的辨識完一張就記一筆（範例單據不算）
export function recordSheet({ rows, errors }) {
  const s = load(); const k = monthKey();
  const m = (s.months[k] ||= { sheets: 0, rows: 0, errors: 0, downloads: 0, log: [] });
  m.sheets += 1; m.rows += rows; m.errors += errors;
  m.log.push({ t: Date.now(), rows, errors }); if (m.log.length > 200) m.log.shift();
  save(s);
}
export function recordDownload() {
  const s = load(); const k = monthKey();
  const m = (s.months[k] ||= { sheets: 0, rows: 0, errors: 0, downloads: 0, log: [] });
  m.downloads += 1; save(s);
}
