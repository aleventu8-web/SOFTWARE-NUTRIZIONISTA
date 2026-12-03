// Lettura del testo di un PDF, scritta in casa (nessuna libreria): oggetti, flussi compressi, caratteri (ToUnicode, codifiche),
// posizione di ogni pezzo di testo. Ricostruisce le righe come le vede chi legge: pezzi vicini → stessa cella, grandi spazi →
// celle diverse (le tabelle restano tabelle), titoli più grandi o in grassetto segnati come tali.
// readPdf(bytes) → [{ name, lines: [{ cells, level, bold }] }] come src/officefile.js. Non legge i PDF scansionati (solo immagini)
// né quelli protetti da password: in quei casi lancia un errore con un messaggio per l'utente.
import { inflate } from './inflate.js';

const bin = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return s;
};
const bytesOf = (s) => {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
  return u;
};

// ---------- sintassi PDF ----------
const WS = /[\0\t\n\f\r ]/;
const DELIM = /[()<>[\]{}/%]/;
class Lexer {
  constructor(s, p = 0) {
    this.s = s;
    this.p = p;
  }
  skip() {
    const s = this.s;
    for (;;) {
      while (this.p < s.length && WS.test(s[this.p])) this.p++;
      if (s[this.p] === '%') {
        while (this.p < s.length && s[this.p] !== '\n' && s[this.p] !== '\r') this.p++;
      } else return;
    }
  }
  // un valore: numero, nome, stringa, array, dizionario, riferimento, parola chiave (come stringa { op })
  value() {
    this.skip();
    const s = this.s;
    const c = s[this.p];
    if (c === undefined) return undefined;
    if (c === '/') {
      let j = this.p + 1;
      while (j < s.length && !WS.test(s[j]) && !DELIM.test(s[j])) j++;
      const name = s.slice(this.p + 1, j).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
      this.p = j;
      return { n: name };
    }
    if (c === '(') return { str: this.literal() };
    if (c === '<' && s[this.p + 1] === '<') {
      this.p += 2;
      const d = {};
      for (;;) {
        this.skip();
        if (s[this.p] === '>' && s[this.p + 1] === '>') {
          this.p += 2;
          return { d };
        }
        const k = this.value();
        if (!k || k.n == null) {
          if (k === undefined) return { d };
          continue;
        }
        d[k.n] = this.value();
      }
    }
    if (c === '<') {
      const j = s.indexOf('>', this.p);
      const h = s.slice(this.p + 1, j).replace(/[^0-9a-f]/gi, '');
      this.p = j + 1;
      let r = '';
      for (let i = 0; i < h.length; i += 2) r += String.fromCharCode(parseInt(h[i] + (h[i + 1] || '0'), 16));
      return { str: r, hex: true };
    }
    if (c === '[') {
      this.p++;
      const a = [];
      for (;;) {
        this.skip();
        if (s[this.p] === ']' || this.p >= s.length) {
          this.p++;
          return a;
        }
        a.push(this.value());
      }
    }
    if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') {
      this.p++;
      return { op: c };
    }
    let j = this.p;
    while (j < s.length && !WS.test(s[j]) && !DELIM.test(s[j])) j++;
    const tok = s.slice(this.p, j);
    this.p = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) {
      // riferimento «12 0 R»
      const save = this.p;
      const m = /^[\0\t\n\f\r ]+(\d+)[\0\t\n\f\r ]+R(?![^\0\t\n\f\r ()<>[\]{}/%])/.exec(s.slice(this.p, this.p + 24));
      if (m && /^\d+$/.test(tok)) {
        this.p = save + m[0].length;
        return { ref: +tok };
      }
      return +tok;
    }
    if (tok === 'true') return true;
    if (tok === 'false') return false;
    if (tok === 'null') return null;
    return { op: tok };
  }
  literal() {
    const s = this.s;
    let depth = 0,
      r = '';
    this.p++;
    for (; this.p < s.length; this.p++) {
      const c = s[this.p];
      if (c === '\\') {
        const n = s[++this.p];
        const map = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
        if (map[n]) r += map[n];
        else if (/[0-7]/.test(n)) {
          let o = n;
          while (o.length < 3 && /[0-7]/.test(s[this.p + 1])) o += s[++this.p];
          r += String.fromCharCode(parseInt(o, 8) & 255);
        } else if (n === '\r') {
          if (s[this.p + 1] === '\n') this.p++;
        } else if (n !== '\n') r += n;
      } else if (c === '(') {
        depth++;
        r += c;
      } else if (c === ')') {
        if (!depth) {
          this.p++;
          return r;
        }
        depth--;
        r += c;
      } else r += c;
    }
    return r;
  }
}

// ---------- oggetti del file ----------
function parseFile(s) {
  const objs = new Map();
  const re = /(\d+)[\0\t\n\f\r ]+(\d+)[\0\t\n\f\r ]+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const lx = new Lexer(s, m.index + m[0].length);
    let v;
    try {
      v = lx.value();
    } catch (e) {
      continue;
    }
    const o = { v };
    lx.skip();
    if (v && v.d && s.startsWith('stream', lx.p)) {
      let st = lx.p + 6;
      if (s[st] === '\r') st++;
      if (s[st] === '\n') st++;
      const L = v.d.Length;
      let end =
        typeof L === 'number' && s.startsWith('endstream', skipWs(s, st + L)) ? st + L : s.indexOf('endstream', st);
      if (end < 0) end = s.length;
      o.raw = s.slice(st, end);
      re.lastIndex = end;
    }
    objs.set(+m[1], o); // l'ultima versione dell'oggetto vince (aggiornamenti incrementali)
  }
  return objs;
}
const skipWs = (s, p) => {
  while (p < s.length && WS.test(s[p])) p++;
  return p;
};

// testo «ASCII85» (5 caratteri → 4 byte, «z» = quattro zeri, fine con «~>»)
function a85(src) {
  const t = src.replace(/\s+/g, '').replace(/^<~/, '');
  const e = t.indexOf('~>');
  const s = e >= 0 ? t.slice(0, e) : t;
  let out = '';
  let g = [];
  const put = (grp, n) => {
    while (grp.length < 5) grp.push(84);
    let v = 0;
    for (const c of grp) v = v * 85 + c;
    const b = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    for (let i = 0; i < n; i++) out += String.fromCharCode(b[i]);
  };
  for (const ch of s) {
    if (ch === 'z' && !g.length) {
      out += '\0\0\0\0';
      continue;
    }
    g.push(ch.charCodeAt(0) - 33);
    if (g.length === 5) {
      put(g, 4);
      g = [];
    }
  }
  if (g.length) put(g, g.length - 1);
  return out;
}
function decodeStream(o, get) {
  if (o.data != null) return o.data;
  let data = o.raw || '';
  const d = (o.v && o.v.d) || {};
  let f = get(d.Filter);
  const fl = Array.isArray(f) ? f.map((x) => get(x)) : f ? [f] : [];
  for (const x of fl) {
    const n = x && x.n;
    if (n === 'FlateDecode' || n === 'Fl') data = bin(inflate(bytesOf(data)));
    else if (n === 'ASCIIHexDecode' || n === 'AHx') {
      const h = data.replace(/[^0-9a-f]/gi, '');
      let r = '';
      for (let i = 0; i < h.length; i += 2) r += String.fromCharCode(parseInt(h.substr(i, 2), 16));
      data = r;
    } else if (n === 'ASCII85Decode' || n === 'A85') data = a85(data);
    else {
      data = ''; // immagini e altri formati: non servono per il testo
      break;
    }
  }
  return (o.data = data);
}

// gli oggetti dentro i «flussi di oggetti» (PDF 1.5+, Word li usa spesso)
function expandObjStreams(objs, get) {
  for (const [, o] of [...objs]) {
    const d = o.v && o.v.d;
    if (!d || !d.Type || d.Type.n !== 'ObjStm') continue;
    const data = decodeStream(o, get);
    const n = get(d.N),
      first = get(d.First);
    const head = new Lexer(data.slice(0, first));
    const pairs = [];
    for (let i = 0; i < n; i++) pairs.push([head.value(), head.value()]);
    for (const [num, off] of pairs) {
      if (objs.has(num) && !objs.get(num).fromStream) continue;
      try {
        objs.set(num, { v: new Lexer(data, first + off).value(), fromStream: true });
      } catch (e) {
        /* oggetto illeggibile: si salta */
      }
    }
  }
}

// ---------- caratteri ----------
const WIN = {
  128: '€',
  130: '‚',
  132: '„',
  133: '…',
  145: '‘',
  146: '’',
  147: '“',
  148: '”',
  149: '•',
  150: '–',
  151: '—',
  153: '™',
};
const GLYPH = {
  space: ' ',
  quoteright: '’',
  quoteleft: '‘',
  quotedblleft: '“',
  quotedblright: '”',
  endash: '–',
  emdash: '—',
  bullet: '•',
  ellipsis: '…',
  agrave: 'à',
  egrave: 'è',
  eacute: 'é',
  igrave: 'ì',
  ograve: 'ò',
  ugrave: 'ù',
  Agrave: 'À',
  Egrave: 'È',
  Eacute: 'É',
  degree: '°',
  onehalf: '½',
  comma: ',',
  period: '.',
  colon: ':',
  semicolon: ';',
  hyphen: '-',
  parenleft: '(',
  parenright: ')',
  slash: '/',
  percent: '%',
  plus: '+',
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  quotesingle: "'",
  quotedbl: '"',
  ampersand: '&',
  equal: '=',
  less: '<',
  greater: '>',
  question: '?',
  exclam: '!',
  at: '@',
  underscore: '_',
  multiply: '×',
  minus: '-',
};
const glyphChar = (g) =>
  g.length === 1 ? g : GLYPH[g] || (/^uni([0-9A-F]{4})$/.test(g) ? String.fromCharCode(parseInt(g.slice(3), 16)) : '');
const utf16 = (s) => {
  let r = '';
  for (let i = 0; i + 1 < s.length; i += 2) r += String.fromCharCode((s.charCodeAt(i) << 8) | s.charCodeAt(i + 1));
  return r;
};
function parseCMap(text) {
  const map = new Map();
  let bytes = 1;
  const cs = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text);
  if (cs) {
    const h = /<([0-9a-f]+)>/i.exec(cs[1]);
    if (h) bytes = Math.max(1, h[1].length / 2);
  }
  const lx = (body) => {
    const L = new Lexer(body);
    const out = [];
    for (let v = L.value(); v !== undefined; v = L.value()) out.push(v);
    return out;
  };
  const code = (s) => [...s].reduce((a, c) => a * 256 + c.charCodeAt(0), 0);
  for (const b of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    const t = lx(b[1]);
    for (let i = 0; i + 1 < t.length; i += 2)
      if (t[i].str != null && t[i + 1].str != null) map.set(code(t[i].str), utf16(t[i + 1].str));
  }
  for (const b of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const t = lx(b[1]);
    for (let i = 0; i + 2 < t.length; i += 3) {
      const lo = code(t[i].str),
        hi = code(t[i + 1].str),
        dst = t[i + 2];
      if (hi - lo > 65535) continue;
      if (Array.isArray(dst)) dst.forEach((x, k) => map.set(lo + k, utf16(x.str)));
      else if (dst && dst.str != null) {
        const base = utf16(dst.str);
        for (let c = lo; c <= hi; c++)
          map.set(c, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + (c - lo)));
      }
    }
  }
  return { map, bytes };
}

function makeFont(fd, get) {
  const f = { bytes: 1, map: null, enc: null, widths: {}, dw: 500, first: 0, bold: false };
  const sub = get(fd.Subtype) && get(fd.Subtype).n;
  const base = (get(fd.BaseFont) || {}).n || '';
  f.bold = /bold|black|heavy|semibold|demi/i.test(base);
  if (sub === 'Type0') {
    f.bytes = 2;
    const desc = get((get(fd.DescendantFonts) || [])[0]);
    const dd = desc && desc.d ? desc.d : {};
    f.dw = get(dd.DW) || 1000;
    const W = get(dd.W) || [];
    for (let i = 0; i < W.length;) {
      const a = get(W[i]),
        b = get(W[i + 1]);
      if (Array.isArray(b)) {
        b.forEach((w, k) => (f.widths[a + k] = get(w)));
        i += 2;
      } else {
        for (let c = a; c <= b; c++) f.widths[c] = get(W[i + 2]);
        i += 3;
      }
    }
    const fdesc = get(dd.FontDescriptor);
    if (fdesc && fdesc.d && /bold/i.test((get(fdesc.d.FontName) || {}).n || '')) f.bold = true;
  } else {
    f.first = get(fd.FirstChar) || 0;
    (get(fd.Widths) || []).forEach((w, i) => (f.widths[f.first + i] = get(w)));
    f.dw = 500;
    const enc = get(fd.Encoding);
    f.enc = {};
    if (enc && enc.d && Array.isArray(get(enc.d.Differences))) {
      let c = 0;
      for (const x of get(enc.d.Differences)) {
        if (typeof x === 'number') c = x;
        else if (x && x.n) f.enc[c++] = glyphChar(x.n);
      }
    }
  }
  const tu = get(fd.ToUnicode);
  if (tu && tu.raw != null) {
    const cm = parseCMap(decodeStream(tu, get));
    f.map = cm.map;
    if (sub === 'Type0') f.bytes = cm.bytes || 2;
  }
  return f;
}
function decodeText(f, s) {
  const out = [];
  for (let i = 0; i < s.length; i += f.bytes) {
    const code = f.bytes === 2 ? (s.charCodeAt(i) << 8) | (s.charCodeAt(i + 1) || 0) : s.charCodeAt(i);
    let ch;
    if (f.map && f.map.has(code)) ch = f.map.get(code);
    else if (f.enc && f.enc[code] != null) ch = f.enc[code];
    else if (f.bytes === 1) ch = WIN[code] || String.fromCharCode(code);
    else ch = '';
    out.push({ ch, w: (f.widths[code] != null ? f.widths[code] : f.dw) / 1000, code });
  }
  return out;
}

// ---------- pagine ----------
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];

function pageRuns(content, res, get, fontCache, runs, ctm0 = [1, 0, 0, 1, 0, 0], depth = 0) {
  const fonts = (res && get(res.Font) && get(res.Font).d) || {};
  const xobj = (res && get(res.XObject) && get(res.XObject).d) || {};
  const L = new Lexer(content);
  let ops = [];
  let ctm = ctm0;
  const stack = [];
  let tm = [1, 0, 0, 1, 0, 0],
    tlm = tm,
    font = null,
    size = 10,
    tc = 0,
    tw = 0,
    th = 1,
    tl = 0,
    rise = 0;
  const show = (str) => {
    if (!font) return;
    const glyphs = decodeText(font, str);
    const m0 = mul([size * th, 0, 0, size, 0, rise], mul(tm, ctm));
    const x0 = m0[4],
      y0 = m0[5];
    let text = '',
      adv = 0;
    for (const g of glyphs) {
      text += g.ch;
      adv += (g.w * size + tc + (g.code === 32 && font.bytes === 1 ? tw : 0)) * th;
    }
    tm = [tm[0], tm[1], tm[2], tm[3], tm[4] + adv * tm[0], tm[5] + adv * tm[1]];
    const m1 = mul(tm, ctm);
    const scale = Math.hypot(m0[2], m0[3]) || size;
    if (text) runs.push({ x: x0, y: y0, x1: m1[4], text, size: scale, bold: font.bold });
  };
  for (let v = L.value(); v !== undefined; v = L.value()) {
    if (!v || v.op == null) {
      ops.push(v);
      continue;
    }
    const op = v.op;
    const a = ops;
    ops = [];
    const n = (i) => +get(a[i]) || 0;
    switch (op) {
      case 'q':
        stack.push(ctm);
        break;
      case 'Q':
        ctm = stack.pop() || ctm0;
        break;
      case 'cm':
        ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], ctm);
        break;
      case 'BT':
        tm = tlm = [1, 0, 0, 1, 0, 0];
        break;
      case 'Tf': {
        const fn = a[0] && a[0].n;
        size = n(1);
        const ref = fonts[fn];
        const key = ref && ref.ref != null ? 'r' + ref.ref : fn;
        if (!fontCache.has(key)) {
          const fd = get(ref);
          fontCache.set(key, fd && fd.d ? makeFont(fd.d, get) : null);
        }
        font = fontCache.get(key);
        break;
      }
      case 'Tc':
        tc = n(0);
        break;
      case 'Tw':
        tw = n(0);
        break;
      case 'Tz':
        th = n(0) / 100;
        break;
      case 'TL':
        tl = n(0);
        break;
      case 'Ts':
        rise = n(0);
        break;
      case 'Td':
        tlm = tm = mul([1, 0, 0, 1, n(0), n(1)], tlm);
        break;
      case 'TD':
        tl = -n(1);
        tlm = tm = mul([1, 0, 0, 1, n(0), n(1)], tlm);
        break;
      case 'Tm':
        tlm = tm = [n(0), n(1), n(2), n(3), n(4), n(5)];
        break;
      case 'T*':
        tlm = tm = mul([1, 0, 0, 1, 0, -tl], tlm);
        break;
      case 'Tj':
        if (a[0] && a[0].str != null) show(a[0].str);
        break;
      case "'":
        tlm = tm = mul([1, 0, 0, 1, 0, -tl], tlm);
        if (a[0] && a[0].str != null) show(a[0].str);
        break;
      case '"':
        tw = n(0);
        tc = n(1);
        tlm = tm = mul([1, 0, 0, 1, 0, -tl], tlm);
        if (a[2] && a[2].str != null) show(a[2].str);
        break;
      case 'TJ':
        for (const x of a[0] || []) {
          if (x && x.str != null) show(x.str);
          else if (typeof x === 'number') {
            const adv = (-x / 1000) * size * th;
            tm = [tm[0], tm[1], tm[2], tm[3], tm[4] + adv * tm[0], tm[5] + adv * tm[1]];
          }
        }
        break;
      case 'Do': {
        // moduli (Form XObject) con dentro del testo
        const xo = get(xobj[a[0] && a[0].n]);
        if (depth < 4 && xo && xo.v && xo.v.d && get(xo.v.d.Subtype) && get(xo.v.d.Subtype).n === 'Form') {
          const xd = xo.v.d;
          const mtx = get(xd.Matrix);
          const m = Array.isArray(mtx) ? mtx.map((x) => +get(x)) : [1, 0, 0, 1, 0, 0];
          pageRuns(
            decodeStream(xo, get),
            (get(xd.Resources) || {}).d || res,
            get,
            fontCache,
            runs,
            mul(m, ctm),
            depth + 1,
          );
        }
        break;
      }
      case 'BI': {
        // immagine in linea: si salta fino a «EI»
        const e = L.s.indexOf('EI', L.p);
        L.p = e < 0 ? L.s.length : e + 2;
        break;
      }
      default:
    }
  }
}

// dai pezzi di testo alle righe (stessa altezza) e alle celle (pezzi lontani)
function toLines(runs) {
  runs.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const r of runs) {
    const row = rows.find((x) => Math.abs(x.y - r.y) < Math.max(2, Math.min(x.size, r.size) * 0.45));
    if (row) {
      row.runs.push(r);
      row.size = Math.max(row.size, r.size);
    } else rows.push({ y: r.y, size: r.size, runs: [r] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((row) => {
    const rs = row.runs.sort((a, b) => a.x - b.x);
    const cells = [],
      xs = [];
    let cur = '',
      last = null;
    for (const r of rs) {
      if (!last) xs.push(r.x);
      else {
        const gap = r.x - last.x1;
        const sz = Math.max(4, Math.min(last.size, r.size));
        if (gap > sz * 1.0) {
          cells.push(cur);
          xs.push(r.x);
          cur = '';
        } else if (gap > sz * 0.18 && !/\s$/.test(cur) && !/^\s/.test(r.text)) cur += ' ';
      }
      cur += r.text;
      last = r;
    }
    cells.push(cur);
    // simboli degli elenchi puntati all'inizio della cella
    const clean = cells.map((c) =>
      c
        .replace(/^[\uE000-\uF8FF\u2022\u25CF\u25AA\u25E6\u2013\-]\s+/, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    const keep = clean.map((c) => !!c);
    const bold = rs.every((r) => r.bold || !r.text.trim());
    const pieces = rs.map((r) => ({ x: r.x, x1: r.x1, t: r.text, s: r.size }));
    return {
      cells: clean.filter((c, i) => keep[i]),
      xs: xs.filter((x, i) => keep[i]),
      pieces,
      size: row.size,
      bold,
      y: row.y,
    };
  });
}
// righe di ogni pagina così come sono, con posizione (x di ogni cella, y), grandezza e grassetto; senza riunire le righe andate a capo
// e senza intestazioni e piè di pagina ripetuti. Serve a chi legge il PDF a blocchi (src/importpdf.js).
export function pdfRows(bytes) {
  return pdfPages(bytes).rows;
}
export function readPdf(bytes) {
  const { perPage, keep } = pdfPages(bytes);
  return readFromPages(perPage, keep);
}
function pdfPages(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const s = bin(u8);
  if (!s.startsWith('%PDF')) throw new Error('Il file non è un PDF valido.');
  if (/\/Encrypt\s/.test(s.slice(-4096)) || /\/Encrypt\s*\d+\s+\d+\s+R/.test(s))
    throw new Error(
      'Il PDF è protetto: aprilo, copia tutto il testo (Ctrl+A, Ctrl+C) e incollalo nel riquadro qui sotto.',
    );
  const objs = parseFile(s);
  const get = (v) => {
    let k = 0;
    while (v && v.ref != null && k++ < 20) {
      const o = objs.get(v.ref);
      v = o ? (o.raw != null ? o : o.v) : null;
    }
    return v;
  };
  expandObjStreams(objs, get);
  // pagine nell'ordine del documento (albero /Pages), con le risorse ereditate
  const pages = [];
  const seen = new Set();
  const walk = (node, inh) => {
    const nd = get(node);
    if (!nd || !nd.d || seen.has(nd)) return;
    seen.add(nd);
    const d = nd.d;
    const res = get(d.Resources) ? get(d.Resources).d : inh;
    const t = get(d.Type) && get(d.Type).n;
    if (t === 'Pages' || Array.isArray(get(d.Kids))) for (const k of get(d.Kids) || []) walk(k, res);
    else pages.push({ d, res });
  };
  let root = null;
  for (const [, o] of objs) {
    const d = o.v && o.v.d;
    if (d && get(d.Type) && get(d.Type).n === 'Catalog') root = get(d.Pages);
  }
  if (root) walk(root, null);
  if (!pages.length)
    for (const [, o] of objs) {
      const d = o.v && o.v.d;
      if (d && get(d.Type) && get(d.Type).n === 'Page') pages.push({ d, res: get(d.Resources) && get(d.Resources).d });
    }
  const fontCache = new Map();
  const perPage = pages.map((pg) => {
    const c = pg.d.Contents;
    const list = Array.isArray(get(c)) ? get(c) : [c];
    let content = '';
    for (const x of list) {
      const o = x && x.ref != null ? objs.get(x.ref) : null;
      if (o && o.raw != null) content += decodeStream(o, get) + '\n';
    }
    const runs = [];
    try {
      pageRuns(content, pg.res, get, fontCache, runs);
    } catch (e) {
      /* pagina illeggibile: si salta */
    }
    const mb = get(pg.d.MediaBox) || [0, 0, 595, 842];
    const H = +get(mb[3]) || 842;
    return toLines(runs).map((l) => ({ ...l, edge: l.y > H * 0.9 || l.y < H * 0.08 }));
  });
  // intestazioni e piè di pagina ripetuti su ogni pagina (studio, numero di pagina), solo nei margini: si tolgono
  const key = (l) => l.cells.join(' ').replace(/\d+/g, '#');
  const count = new Map();
  if (perPage.length >= 2)
    for (const pl of perPage)
      for (const k of new Set(pl.filter((l) => l.edge).map(key))) count.set(k, (count.get(k) || 0) + 1);
  const keep = (l) => {
    const k = key(l);
    if (l.edge && perPage.length >= 2 && count.get(k) >= Math.max(2, perPage.length * 0.6)) return false;
    return !/^(pagina|pag\.?)?\s*#(\s*(di|\/)\s*#)?$/i.test(k.trim());
  };
  const rows = [];
  perPage.forEach((pl, page) => {
    for (const l of pl)
      if (keep(l) && l.cells.length) rows.push({ cells: l.cells, xs: l.xs, y: l.y, size: l.size, bold: l.bold, page });
  });
  return { perPage, keep, rows };
}
function readFromPages(perPage, keep) {
  const sizes = perPage
    .flat()
    .map((l) => l.size)
    .sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)] || 10;
  const lines = [];
  for (const pl of perPage) {
    for (const l of pl) {
      if (!keep(l)) continue;
      const level = l.size > body * 1.25 ? (l.size > body * 1.6 ? 1 : 2) : 0;
      // riga di un paragrafo andato a capo: si riattacca alla precedente («…e in scatola» + «(sciacquare bene).»)
      const prev = lines[lines.length - 1];
      // (anche un nome lungo in tabella che continua sotto, allineato alla prima cella: «Frutta secca o crema … (es. burro» + «di arachidi)»)
      if (
        prev &&
        l.cells.length === 1 &&
        !level &&
        !prev.level &&
        prev.bold === l.bold &&
        (prev.cells.length === 1
          ? prev.cells[0].length > 45 && !/[.:;!?]$/.test(prev.cells[0])
          : prev.xs && l.xs && Math.abs(prev.xs[0] - l.xs[0]) < 3) &&
        /^[a-zà-ù(]/.test(l.cells[0]) &&
        Math.abs(prev.y - l.y) < l.size * 1.8
      ) {
        prev.cells[0] += ' ' + l.cells[0];
        if (prev.pieces) prev.pieces = [...prev.pieces, ...(l.pieces || [])];
        prev.y = l.y;
        continue;
      }
      lines.push({ cells: l.cells, xs: l.xs, pieces: l.pieces, level, bold: l.bold, y: l.y });
    }
    lines.push({ cells: [] });
  }
  if (!lines.some((l) => l.cells.some((c) => /[a-zà-ù]{2}/i.test(c))))
    throw new Error(
      'Questo PDF non contiene testo leggibile (è una scansione o una foto): servirebbe il file originale, oppure riscrivi o incolla il testo.',
    );
  return [{ name: 'PDF', lines }];
}
