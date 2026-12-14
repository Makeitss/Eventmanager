// Crea un .xlsx o .csv en el navegador, sin librerías: un .xlsx es un ZIP con XML dentro.
import type { Cell, ExportFile, Sheet } from '@/lib/admin';

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** Sin comprimir: cualquier programa lo abre y no hace falta nada más. */
function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder(); const parts: Uint8Array[] = []; const index: Uint8Array[] = []; let offset = 0;
  for (const [path, content] of files) {
    const name = text.encode(path); const data = text.encode(content); const sum = crc32(data);
    const head = new DataView(new ArrayBuffer(30)); const entry = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true);
    for (const [view, at] of [[head, 4], [entry, 6]] as const) {
      view.setUint16(at, 20, true); view.setUint16(at + 2, 0x0800, true); view.setUint16(at + 8, 0x21, true);
      view.setUint32(at + 10, sum, true); view.setUint32(at + 14, data.length, true); view.setUint32(at + 18, data.length, true); view.setUint16(at + 22, name.length, true);
    }
    entry.setUint32(42, offset, true);
    parts.push(new Uint8Array(head.buffer), name, data); index.push(new Uint8Array(entry.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = index.reduce((n, p) => n + p.length, 0); const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22); let at = 0;
  for (const p of [...parts, ...index, new Uint8Array(end.buffer)]) { out.set(p, at); at += p.length; }
  return out;
}

/** XML no admite caracteres de control ni emojis partidos, y WhatsApp puede traerlos. */
const xml = (s: string) => [...s].filter((c) => { const n = c.codePointAt(0)!; return n === 9 || n === 10 || n === 13 || (n >= 32 && n < 0xd800) || (n > 0xdfff && n < 0xfffe) || n > 0xffff; }).join('')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
/** Los textos van como texto, nunca como fórmula: un mensaje que empiece por «=» no se ejecuta. */
function cell(v: Cell, ref: string, style: number) {
  if (v === null || v === '') return '';
  return typeof v === 'number' ? `<c r="${ref}" s="${style}"><v>${v}</v></c>` : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(v.slice(0, 32_000))}</t></is></c>`;
}
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

function sheetXml({ rows, choices = {} }: Sheet) {
  const width = Math.max(1, rows[0]?.length ?? 0); const lists = Object.entries(choices);
  const widths = Array.from({ length: width }, (_, i) => Math.min(60, Math.max(10, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 2))));
  const body = rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => cell(v, `${col(x)}${y + 1}`, y ? 0 : 1)).join('')}</row>`).join('');
  const filter = rows.length > 1 && width > 1 ? `<autoFilter ref="A1:${col(width - 1)}${rows.length}"/>` : '';
  const options = lists.length ? `<dataValidations count="${lists.length}">${lists.map(([i, o]) => `<dataValidation type="list" allowBlank="1" sqref="${col(Number(i))}2:${col(Number(i))}${Math.max(rows.length, 2)}"><formula1>"${xml(o.join(','))}"</formula1></dataValidation>`).join('')}</dataValidations>` : '';
  return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData>${filter}${options}</worksheet>`;
}
/** Excel exige nombres de hoja únicos, de máximo 31 letras y sin algunos símbolos. */
function sheetNames(sheets: Sheet[]) {
  const used: string[] = [];
  for (const s of sheets) {
    const base = s.name.replace(/[[\]:*?/\\']/g, ' ').trim().slice(0, 27) || 'Hoja'; let name = base;
    for (let n = 2; used.some((u) => u.toLowerCase() === name.toLowerCase()); n++) name = `${base} ${n}`;
    used.push(name);
  }
  return used;
}
export function toXlsx(sheets: Sheet[]) {
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheetNames(sheets).map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4F46E5"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]);
}

/** Para Google. Un texto que empiece como fórmula lleva un apóstrofo; los teléfonos (+57…) se dejan igual. */
function csvCell(v: Cell) {
  const s = String(v ?? ''); const safe = /^[=@\t\r+-]/.test(s) && !/^\+\d+$/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
export const toCsv = (rows: Cell[][]) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');

export function download(file: ExportFile, csv = false) {
  const blob = csv ? new Blob([toCsv(file.sheets[0]?.rows ?? [])], { type: 'text/csv;charset=utf-8' }) : new Blob([toXlsx(file.sheets)], { type: `${TYPE}.sheet` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `${file.name}.${csv ? 'csv' : 'xlsx'}`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
