// 極簡 .xlsx 產生器（不靠外部套件）：支援文字、數字、紅底。
import { toNum } from "./verify.js";

const T = new Uint32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files) {
  const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 33, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(14, 33, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const COLS = "ABCDE";
// 樣式編號：0 一般、1 表頭(萊姆綠)、2 紅底文字、3 數字、4 紅底數字、5 粗體、6 粗體數字、7 紅字備註
const S = { normal: 0, head: 1, badText: 2, num: 3, badNum: 4, bold: 5, boldNum: 6, note: 7 };

function cell(ref, value, style, numeric) {
  if (value === "" || value === null || value === undefined) return style ? '<c r="' + ref + '" s="' + style + '"/>' : "";
  const n = numeric ? toNum(value) : null;
  if (typeof n === "number" && !Number.isNaN(n)) return '<c r="' + ref + '" s="' + style + '"><v>' + n + "</v></c>";
  const st = numeric && style === S.num ? S.normal : numeric && style === S.badNum ? S.badText : style;
  return '<c r="' + ref + '" s="' + st + '" t="inlineStr"><is><t xml:space="preserve">' + esc(value) + "</t></is></c>";
}

export function xlsxFileName(doc) {
  const safe = (s) => String(s || "").replace(/[\\/:*?"<>|\s]+/g, "").slice(0, 20);
  const parts = ["拍單變表", safe(doc.company), safe(doc.date).replace(/\//g, "")].filter(Boolean);
  return parts.join("_") + ".xlsx";
}

// doc：{company,date,no,rows,total}；issues：verify() 的 issues
export function buildXlsx(doc, issues) {
  const rows = [];
  const R = (n, cells) => rows.push('<row r="' + n + '">' + cells.join("") + "</row>");
  let n = 1;
  R(n, [cell("A1", "對方公司", S.bold), cell("B1", doc.company, S.normal)]); n++;
  R(n, [cell("A2", "日期", S.bold), cell("B2", doc.date, S.normal)]); n++;
  R(n, [cell("A3", "單號", S.bold), cell("B3", doc.no, S.normal)]); n++;
  n++;
  R(n, ["品名", "數量", "單價", "金額", "核對"].map((h, i) => cell(COLS[i] + n, h, S.head))); n++;
  doc.rows.forEach((r, i) => {
    if (!r.name && !r.qty && !r.price && !r.amount) return;
    const bad = (k) => Boolean(issues["r" + i + "." + k]);
    const note = issues["r" + i + ".amount"] || issues["r" + i + ".qty"] || issues["r" + i + ".price"] || "";
    R(n, [
      cell("A" + n, r.name, S.normal),
      cell("B" + n, r.qty, bad("qty") ? S.badNum : S.num, true),
      cell("C" + n, r.price, bad("price") ? S.badNum : S.num, true),
      cell("D" + n, r.amount, bad("amount") ? S.badNum : S.num, true),
      cell("E" + n, note, S.note),
    ]); n++;
  });
  R(n, [cell("A" + n, "合計", S.bold), cell("D" + n, doc.total, issues.total ? S.badNum : S.boldNum, true), cell("E" + n, issues.total || "", S.note)]);
  const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="' + NS + '"><cols><col min="1" max="1" width="26" customWidth="1"/><col min="2" max="3" width="10" customWidth="1"/><col min="4" max="4" width="14" customWidth="1"/><col min="5" max="5" width="40" customWidth="1"/></cols><sheetData>' + rows.join("") + "</sheetData></worksheet>";
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="' + NS + '">'
    + '<fonts count="4"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FF9C0006"/><name val="Arial"/></font><font><sz val="11"/><color rgb="FFC00000"/><name val="Arial"/></font></fonts>'
    + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC6F24E"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="8">'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
    + '<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
    + '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
    + '<xf numFmtId="3" fontId="2" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>'
    + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>'
    + '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return zip([
    { name: "[Content_Types].xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: "_rels/.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + rel + '/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: "xl/workbook.xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="' + NS + '" xmlns:r="' + rel + '"><sheets><sheet name="單據" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: "xl/_rels/workbook.xml.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + rel + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + rel + '/styles" Target="styles.xml"/></Relationships>' },
    { name: "xl/styles.xml", data: styles },
    { name: "xl/worksheets/sheet1.xml", data: sheet },
  ]);
}
