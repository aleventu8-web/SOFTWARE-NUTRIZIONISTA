// Lettura di file PDF (src/pdftext.js), Word (.docx), Excel (.xlsx) e testo (.txt, .csv) per importare diete e schede fatte fuori dal programma.
// Tutto avviene nel browser: il file non esce dal computer. Restituisce un formato unico, «righe con celle», che leggono
// src/importdiet.js e schede-allenamento/src/importfile.js. Nessuna libreria esterna: zip, XML e testo sono letti qui.
// Unica dipendenza dell'ambiente: DecompressionStream('deflate-raw') (browser recenti e Node 18+).

import { readPdf } from './pdftext.js';

// ---------- zip ----------
const u16 = (b, p) => b[p] | (b[p + 1] << 8);
const u32 = (b, p) => (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;

async function inflateRaw(data) {
  if (typeof DecompressionStream !== 'function')
    throw new Error('Questo browser non sa aprire i file compressi: aggiornalo.');
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([data]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// i file di un archivio zip: { nome: Uint8Array } (solo quelli richiesti da `want`, se indicato)
export async function unzip(bytes, want) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) {
    if (u32(b, i) === 0x06054b50) {
      e = i;
      break;
    }
  }
  if (e < 0) throw new Error('Il file non è un documento Word o Excel valido (se è un PDF, deve finire con .pdf).');
  const n = u16(b, e + 10);
  let p = u32(b, e + 16);
  const out = {};
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10);
    const csize = u32(b, p + 20);
    const nl = u16(b, p + 28),
      xl = u16(b, p + 30),
      cl = u16(b, p + 32);
    const off = u32(b, p + 42);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (want && !want(name)) continue;
    const start = off + 30 + u16(b, off + 26) + u16(b, off + 28);
    const raw = b.subarray(start, start + csize);
    out[name] = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
  }
  return out;
}

// ---------- XML (quanto basta per Word ed Excel) ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unesc = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, x) =>
    x[0] === '#'
      ? String.fromCodePoint(x[1] === 'x' || x[1] === 'X' ? parseInt(x.slice(2), 16) : +x.slice(1))
      : ENT[x] || m,
  );
// albero { n: nome, a: attributi, c: figli (elementi o testi) }
export function parseXml(xml) {
  const root = { n: '#root', a: {}, c: [] };
  const stack = [root];
  const re =
    /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|<[!?][\s\S]*?>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const top = stack[stack.length - 1];
    if (m[6] !== undefined) {
      top.c.push(unesc(m[6]));
    } else if (m[5] !== undefined) {
      top.c.push(m[5]);
    } else if (m[2]) {
      if (m[1]) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const a = {};
      m[3].replace(
        /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
        (_, k, v1, v2) => (a[k] = unesc(v1 !== undefined ? v1 : v2)),
      );
      const el = { n: m[2], a, c: [] };
      top.c.push(el);
      if (!m[4]) stack.push(el);
    }
  }
  return root;
}
const kids = (el, name) => el.c.filter((x) => typeof x === 'object' && (!name || x.n === name));
function findAll(el, name, out = [], stop) {
  for (const x of el.c) {
    if (typeof x !== 'object') continue;
    if (x.n === name) out.push(x);
    else if (!stop || !stop.includes(x.n)) findAll(x, name, out, stop);
  }
  return out;
}
const first = (el, name) => findAll(el, name)[0] || null;

// ---------- Word ----------
function runText(el, out) {
  for (const x of el.c) {
    if (typeof x !== 'object') continue;
    if (x.n === 'w:t') out.push(x.c.filter((s) => typeof s === 'string').join(''));
    else if (x.n === 'w:tab') out.push('\t');
    else if (x.n === 'w:br' || x.n === 'w:cr') out.push('\n');
    else if (x.n === 'w:del' || x.n === 'w:delText' || x.n === 'w:instrText' || x.n === 'mc:Fallback') continue;
    else runText(x, out);
  }
  return out;
}
const isOn = (el) => el && !/^(0|false|off)$/i.test(el.a['w:val'] || '');
function paragraph(p, styles) {
  const text = runText(p, []).join('').replace(/ /g, ' ');
  const ppr = first(p, 'w:pPr');
  const sid = ppr && first(ppr, 'w:pStyle') ? first(ppr, 'w:pStyle').a['w:val'] : '';
  const sname = (styles[sid] || sid || '').toLowerCase();
  const hm = /(?:heading|titolo|title)\s*(\d)?/.exec(sname.replace(/\s+/g, ' '));
  const level = hm ? +(hm[1] || 1) : 0;
  const runs = findAll(p, 'w:r').filter((r) => runText(r, []).join('').trim());
  const bold =
    runs.length > 0 &&
    runs.every((r) => {
      const rp = first(r, 'w:rPr');
      return rp && isOn(first(rp, 'w:b'));
    });
  const list = !!(ppr && first(ppr, 'w:numPr')) || /list|elenco/.test(sname);
  return { text, level, bold, list };
}
function cellText(tc, styles) {
  const parts = [];
  for (const x of kids(tc)) {
    if (x.n === 'w:p') parts.push(paragraph(x, styles).text);
    else if (x.n === 'w:tbl')
      for (const tr of findAll(x, 'w:tr'))
        parts.push(
          findAll(tr, 'w:tc')
            .map((c) => cellText(c, styles))
            .join(' '),
        );
    else if (x.n === 'w:sdt') for (const p of findAll(x, 'w:p')) parts.push(paragraph(p, styles).text);
  }
  return parts.filter((s) => s.trim()).join('\n');
}
async function readDocx(files) {
  const doc = files['word/document.xml'];
  if (!doc) throw new Error('Il file Word non contiene un documento leggibile.');
  const dec = new TextDecoder();
  const styles = {};
  if (files['word/styles.xml'])
    for (const s of findAll(parseXml(dec.decode(files['word/styles.xml'])), 'w:style')) {
      const nm = first(s, 'w:name');
      if (nm) styles[s.a['w:styleId']] = nm.a['w:val'];
    }
  const body = first(parseXml(dec.decode(doc)), 'w:body');
  const lines = [];
  let t = 0;
  const walk = (el) => {
    for (const x of kids(el)) {
      if (x.n === 'w:p') {
        const p = paragraph(x, styles);
        for (const part of p.text.split('\n'))
          lines.push({ cells: [part], level: p.level, bold: p.bold, list: p.list });
      } else if (x.n === 'w:tbl') {
        t++;
        for (const tr of kids(x, 'w:tr')) {
          const cells = kids(tr, 'w:tc').map((c) => cellText(c, styles));
          lines.push({ cells, table: t });
        }
        lines.push({ cells: [] });
      } else if (x.n === 'w:sdt' || x.n === 'w:sdtContent' || x.n === 'w:customXml') walk(x);
    }
  };
  walk(body);
  return [{ name: 'Documento', lines }];
}

// ---------- Excel ----------
const colIndex = (ref) => {
  const m = /^([A-Z]+)/.exec(ref || '');
  if (!m) return null;
  let n = 0;
  for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
};
const fmtCellNum = (v) => {
  const x = parseFloat(v);
  if (!isFinite(x)) return v;
  const r = Math.round(x * 1000) / 1000;
  return String(r).replace('.', ',');
};
async function readXlsx(files) {
  const dec = new TextDecoder();
  const xml = (name) => (files[name] ? parseXml(dec.decode(files[name])) : null);
  const wb = xml('xl/workbook.xml');
  if (!wb) throw new Error('Il file Excel non contiene fogli leggibili.');
  const rels = {};
  const rx = xml('xl/_rels/workbook.xml.rels');
  if (rx) for (const r of findAll(rx, 'Relationship')) rels[r.a.Id] = r.a.Target;
  const shared = [];
  const ss = xml('xl/sharedStrings.xml');
  if (ss)
    for (const si of kids(first(ss, 'sst') || ss, 'si'))
      shared.push(
        findAll(si, 't', [], ['rPh'])
          .map((t) => t.c.filter((s) => typeof s === 'string').join(''))
          .join(''),
      );
  const sheets = [];
  for (const s of findAll(wb, 'sheet')) {
    if (s.a.state === 'hidden' || s.a.state === 'veryHidden') continue;
    let target = rels[s.a['r:id']] || '';
    target = target.replace(/^\/?xl\//, '').replace(/^\//, '');
    const sx = xml('xl/' + target);
    if (!sx) continue;
    const lines = [];
    let last = -1;
    for (const row of findAll(sx, 'row')) {
      const r = +(row.a.r || last + 2) - 1;
      while (last < r - 1) {
        lines.push({ cells: [] });
        last++;
      }
      const cells = [];
      for (const c of kids(row, 'c')) {
        const j = colIndex(c.a.r);
        const v = first(c, 'v');
        const vt = v ? v.c.filter((x) => typeof x === 'string').join('') : '';
        let text = '';
        if (c.a.t === 's') text = shared[+vt] || '';
        else if (c.a.t === 'inlineStr')
          text = findAll(c, 't')
            .map((t) => t.c.join(''))
            .join('');
        else if (c.a.t === 'str' || c.a.t === 'e') text = c.a.t === 'e' ? '' : vt;
        else if (c.a.t === 'b') text = vt === '1' ? 'VERO' : 'FALSO';
        else text = vt === '' ? '' : fmtCellNum(vt);
        cells[j != null ? j : cells.length] = text.replace(/ /g, ' ').replace(/\r/g, '');
      }
      for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
      while (cells.length && !String(cells[cells.length - 1]).trim()) cells.pop();
      lines.push({ cells });
      last = r;
    }
    sheets.push({ name: s.a.name || 'Foglio', lines });
  }
  if (!sheets.length) throw new Error('Il file Excel non contiene fogli leggibili.');
  return sheets;
}

// ---------- testo ----------
export function textSheets(text, name = 'Testo') {
  const rows = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const sep = /\.csv$/i.test(name) ? (rows.some((r) => r.includes(';')) ? ';' : ',') : '\t';
  const lines = rows.map((r) => ({ cells: r.includes(sep) ? splitCsv(r, sep) : [r] }));
  return [{ name: 'Testo', lines }];
}
function splitCsv(line, sep) {
  const out = [];
  let cur = '',
    q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

// ---------- tabelle dei PDF ----------
// nei PDF le celle vuote non esistono: ogni cella si rimette sotto la colonna d'intestazione più vicina (posizione orizzontale)
export function alignCells(line, headerXs) {
  if (!line || !line.xs || !headerXs || !headerXs.length) return line.cells;
  const col = (x) => {
    let best = 0;
    headerXs.forEach((hx, j) => {
      if (hx <= x + 6) best = j;
    });
    return best;
  };
  if (line.pieces) {
    // pezzo per pezzo: due colonne vicine (un numero allineato a destra e il testo dopo) non si fondono
    const out = headerXs.map(() => ''),
      last = headerXs.map(() => null);
    for (const p of [...line.pieces].sort((a, b) => a.x - b.x)) {
      const j = col(p.x);
      const prev = last[j];
      if (prev && p.x - prev.x1 > p.s * 0.18 && !/\s$/.test(out[j]) && !/^\s/.test(p.t)) out[j] += ' ';
      out[j] += p.t;
      last[j] = p;
    }
    return out.map((c) => c.replace(/\s+/g, ' ').trim());
  }
  const out = headerXs.map(() => '');
  line.cells.forEach((c, i) => {
    const x = line.xs[i];
    let best = 0;
    headerXs.forEach((hx, j) => {
      if (hx <= x + 6 && (headerXs[best] > x + 6 || hx >= headerXs[best])) best = j;
    });
    out[best] = out[best] ? out[best] + ' ' + c : c;
  });
  return out;
}

// ---------- ingresso ----------
export const ACCEPT = '.pdf,.docx,.xlsx,.xlsm,.csv,.txt';
// legge un file (nome + contenuto) e restituisce { kind, sheets: [{ name, lines: [{ cells, level?, bold?, list?, table? }] }] }
export async function readOffice(name, bytes) {
  const ext = (/\.(\w+)$/.exec(name || '') || [])[1];
  const e = (ext || '').toLowerCase();
  if (e === 'doc' || e === 'xls')
    throw new Error(
      `I file .${e} (vecchio formato) non si possono leggere: aprilo in ${e === 'doc' ? 'Word' : 'Excel'} e salvalo come .${e}x.`,
    );
  if (e === 'pdf') return { kind: 'pdf', sheets: readPdf(bytes) };
  if (e === 'docx' || e === 'xlsx' || e === 'xlsm') {
    const files = await unzip(bytes, (n) => /^(word\/(document|styles)\.xml|xl\/.*\.xml|xl\/_rels\/.*)$/.test(n));
    if (files['word/document.xml']) return { kind: 'docx', sheets: await readDocx(files) };
    if (files['xl/workbook.xml']) return { kind: 'xlsx', sheets: await readXlsx(files) };
    throw new Error('Il file non è un documento Word o Excel valido.');
  }
  const text = new TextDecoder().decode(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return { kind: 'text', sheets: textSheets(text, name) };
}
