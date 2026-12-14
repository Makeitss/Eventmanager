import { parseCsv } from '@/lib/inventory';

/** Lo que se pudo leer: una tabla por hoja, o texto libre. */
export type SheetFile = { tables: { name: string; rows: string[][] }[] } | { text: string };
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 3000;
const MAX_COLS = 40;

/** Un .xlsx es un ZIP con XML dentro. Se lee en el navegador: el archivo no se sube a ninguna parte. */
async function unzip(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('El archivo está dañado o no es un Excel .xlsx.');
  const files = new Map<string, { method: number; size: number; full: number; offset: number }>();
  let p = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0 && view.getUint32(p, true) === 0x02014b50; n--) {
    const nameLength = view.getUint16(p + 28, true);
    files.set(new TextDecoder().decode(new Uint8Array(buffer, p + 46, nameLength)), { method: view.getUint16(p + 10, true), size: view.getUint32(p + 20, true), full: view.getUint32(p + 24, true), offset: view.getUint32(p + 42, true) });
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return async (name: string): Promise<Document | null> => {
    const f = files.get(name);
    if (!f) return null;
    if (f.full > 60 * 1024 * 1024) throw new Error('El Excel es demasiado grande.');
    const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true);
    const bytes = new Uint8Array(buffer, start, f.size);
    const text = f.method === 0 ? new TextDecoder().decode(bytes) : await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    return new DOMParser().parseFromString(text, 'application/xml');
  };
}
const all = (node: Document | Element, tag: string) => [...node.getElementsByTagNameNS('*', tag)];
/** Texto de una celda; las guías fonéticas (rPh) no cuentan. */
const textOf = (node: Element) => all(node, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('');
const column = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function readXlsx(buffer: ArrayBuffer): Promise<SheetFile> {
  const open = await unzip(buffer);
  const [book, links, strings] = await Promise.all([open('xl/workbook.xml'), open('xl/_rels/workbook.xml.rels'), open('xl/sharedStrings.xml')]);
  if (!book || !links) throw new Error('El archivo no es un Excel .xlsx válido.');
  const shared = strings ? all(strings, 'si').map(textOf) : [];
  const target = new Map(all(links, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']));
  const tables: { name: string; rows: string[][] }[] = [];
  for (const sheet of all(book, 'sheet')) {
    if (sheet.getAttribute('state') && sheet.getAttribute('state') !== 'visible') continue;
    const path = target.get(sheet.getAttribute('r:id')) ?? '';
    const xml = await open(path.startsWith('/') ? path.slice(1) : `xl/${path}`);
    if (!xml) continue;
    const rows = all(xml, 'row').slice(0, MAX_ROWS).map((row) => {
      const out: string[] = [];
      all(row, 'c').forEach((c, i) => {
        const at = c.getAttribute('r') ? column(c.getAttribute('r')!) : i;
        if (at >= MAX_COLS) return;
        const value = all(c, 'v')[0]?.textContent ?? '';
        const type = c.getAttribute('t');
        out[at] = (type === 's' ? shared[Number(value)] ?? '' : type === 'inlineStr' ? textOf(c) : type === 'e' ? '' : type === 'b' ? (value === '1' ? 'sí' : 'no') : value).trim().slice(0, 500);
      });
      return Array.from(out, (v) => v ?? '');
    }).filter((r) => r.some(Boolean));
    if (rows.length) tables.push({ name: sheet.getAttribute('name') ?? 'Hoja', rows });
  }
  if (!tables.length) throw new Error('El Excel no tiene datos.');
  return { tables };
}

export async function readFile(file: File): Promise<SheetFile> {
  if (file.size > MAX_BYTES) throw new Error('El archivo supera 5 MB.');
  const kind = file.name.toLowerCase().split('.').pop();
  const buffer = await file.arrayBuffer();
  if (kind === 'xlsx' || kind === 'xlsm') return readXlsx(buffer);
  if (kind === 'xls') throw new Error('Ese Excel es de formato antiguo. Ábrelo y guárdalo como .xlsx.');
  if (kind !== 'csv' && kind !== 'txt' && kind !== 'tsv') throw new Error('Sube un archivo .xlsx, .csv o .txt.');
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { text = new TextDecoder('windows-1252').decode(buffer); }
  if (kind === 'txt') return { text };
  return { tables: [{ name: file.name, rows: parseCsv(text).slice(0, MAX_ROWS).map((r) => r.slice(0, MAX_COLS).map((c) => c.trim().slice(0, 500))) }] };
}
