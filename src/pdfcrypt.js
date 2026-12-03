// Protezione con password dei PDF già creati dal programma (pdfmake), per mandarli via email come chiede il Garante privacy:
// il file si apre solo con la password, che il paziente riceve per un altro canale. Cifratura standard PDF 2.0
// (gestore «Standard», V5 R6, AES-256): la leggono Acrobat, Anteprima del Mac, Chrome, Edge, Firefox, iPhone e Android.
// Funzione pura (niente DOM): usa solo WebCrypto (crypto.subtle), presente nei browser e in Node 20.
// Legge PDF con tabella xref classica (come quelli di pdfmake); se il file è di un altro tipo si ferma con un errore chiaro.

const subtle = () => {
  const c = globalThis.crypto && globalThis.crypto.subtle;
  if (!c) throw new Error('Questo browser non permette di cifrare i file');
  return c;
};
const rnd = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const cat = (...a) => {
  const out = new Uint8Array(a.reduce((s, x) => s + x.length, 0));
  let o = 0;
  for (const x of a) {
    out.set(x, o);
    o += x.length;
  }
  return out;
};
const latin1 = (b) => {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return s;
};
const bytesOf = (s) => {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
  return b;
};
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

async function sha(name, data) {
  return new Uint8Array(await subtle().digest(name, data));
}
// AES-CBC di WebCrypto aggiunge sempre il riempimento PKCS#7: per «senza riempimento» si toglie l'ultimo blocco
async function aesCbc(key, iv, data, pad = true) {
  const k = await subtle().importKey('raw', key, { name: 'AES-CBC' }, false, ['encrypt']);
  const out = new Uint8Array(await subtle().encrypt({ name: 'AES-CBC', iv }, k, data));
  return pad ? out : out.subarray(0, data.length);
}

// password → byte: UTF-8 dopo normalizzazione (SASLprep semplificato), al massimo 127 byte
const pwBytes = (pw) => new TextEncoder().encode(String(pw || '').normalize('NFKC')).subarray(0, 127);

// algoritmo 2.B della norma ISO 32000-2 (hash della password per R6)
export async function hash2B(pw, salt, udata = new Uint8Array(0)) {
  let k = await sha('SHA-256', cat(pw, salt, udata));
  let e = new Uint8Array([0]);
  for (let i = 0; i < 64 || e[e.length - 1] > i - 32; i++) {
    const one = cat(pw, k, udata);
    const k1 = new Uint8Array(one.length * 64);
    for (let j = 0; j < 64; j++) k1.set(one, j * one.length);
    e = await aesCbc(k.subarray(0, 16), k.subarray(16, 32), k1, false);
    let sum = 0;
    for (let j = 0; j < 16; j++) sum += e[j];
    k = await sha(['SHA-256', 'SHA-384', 'SHA-512'][sum % 3], e);
  }
  return k.subarray(0, 32);
}

// ---------- lettura del PDF ----------
const WS = new Set([0, 9, 10, 12, 13, 32]);
const isWs = (c) => WS.has(c);
const DELIM = new Set('()<>[]{}/%'.split('').map((c) => c.charCodeAt(0)));

// stringa letterale (…) che inizia in s[i] === '(' → { bytes, end } (end = posizione dopo la «)»)
function readLiteral(s, i) {
  const out = [];
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') {
      const n = s[++j];
      const map = { n: 10, r: 13, t: 9, b: 8, f: 12, '(': 40, ')': 41, '\\': 92 };
      if (n in map) out.push(map[n]);
      else if (n >= '0' && n <= '7') {
        let o = n;
        while (o.length < 3 && s[j + 1] >= '0' && s[j + 1] <= '7') o += s[++j];
        out.push(parseInt(o, 8) & 255);
      } else if (n === '\r') {
        if (s[j + 1] === '\n') j++;
      } else if (n !== '\n') out.push(n.charCodeAt(0));
      continue;
    }
    if (c === '(') {
      depth++;
      if (depth === 1) continue;
    }
    if (c === ')') {
      depth--;
      if (depth === 0) return { bytes: new Uint8Array(out), end: j + 1 };
    }
    out.push(c.charCodeAt(0) & 255);
  }
  throw new Error('PDF non leggibile (stringa non chiusa)');
}

// riscrive un pezzo di PDF (dizionario, array…) cifrando ogni stringa; restituisce il testo nuovo
async function encStrings(s, enc) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '(') {
      const { bytes, end } = readLiteral(s, i);
      out += '<' + hex(await enc(bytes)) + '>';
      i = end;
    } else if (c === '<' && s[i + 1] !== '<') {
      const j = s.indexOf('>', i);
      if (j < 0) throw new Error('PDF non leggibile (stringa esadecimale non chiusa)');
      let h = s.slice(i + 1, j).replace(/\s+/g, '');
      if (h.length % 2) h += '0';
      const b = new Uint8Array(h.length / 2);
      for (let k = 0; k < b.length; k++) b[k] = parseInt(h.substr(k * 2, 2), 16);
      out += '<' + hex(await enc(b)) + '>';
      i = j + 1;
    } else if (c === '<' || c === '>') {
      out += c + s[i + 1];
      i += 2;
    } else if (c === '%') {
      const j = s.slice(i).search(/[\r\n]/);
      i = j < 0 ? s.length : i + j;
    } else if (c === '/') {
      let j = i + 1;
      while (j < s.length && !isWs(s.charCodeAt(j)) && !DELIM.has(s.charCodeAt(j))) j++;
      out += s.slice(i, j);
      i = j;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function parseXref(s) {
  const sx = s.lastIndexOf('startxref');
  if (sx < 0) throw new Error('PDF non leggibile (manca startxref)');
  const at = parseInt(s.slice(sx + 9).trim(), 10);
  if (!/^xref\b/.test(s.slice(at, at + 5)))
    throw new Error('Questo PDF non è stato creato dal programma: non si può proteggere qui');
  const offs = new Map();
  let i = at + 4;
  const rd = () => {
    const m = /^\s*(\S+)/.exec(s.slice(i, i + 40));
    i += m[0].length;
    return m[1];
  };
  for (;;) {
    const a = rd();
    if (a === 'trailer') break;
    const start = parseInt(a, 10);
    const n = parseInt(rd(), 10);
    for (let k = 0; k < n; k++) {
      const off = parseInt(rd(), 10);
      const gen = parseInt(rd(), 10);
      const t = rd();
      if (t === 'n' && start + k > 0) offs.set(start + k, { off, gen });
    }
  }
  const tEnd = s.indexOf('startxref', i);
  const trailer = s.slice(i, tEnd);
  return { offs, trailer };
}

const refIn = (txt, key) => {
  const m = new RegExp('/' + key + '\\s+(\\d+)\\s+(\\d+)\\s+R').exec(txt);
  return m ? `${m[1]} ${m[2]} R` : null;
};

/**
 * Cifra un PDF con una password di apertura.
 * @param {Uint8Array|ArrayBuffer} input PDF in chiaro
 * @param {string} password password che il paziente userà per aprirlo (almeno 6 caratteri)
 * @returns {Promise<Uint8Array>} PDF cifrato (AES-256)
 */
export async function protectPdf(input, password) {
  const pw = pwBytes(password);
  if (String(password || '').length < 6) throw new Error('La password deve avere almeno 6 caratteri');
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const s = latin1(b);
  if (!s.startsWith('%PDF-')) throw new Error('Il file non è un PDF');
  const { offs, trailer } = parseXref(s);
  if (/\/Encrypt\b/.test(trailer)) throw new Error('Questo PDF è già protetto');
  const root = refIn(trailer, 'Root');
  if (!root) throw new Error('PDF non leggibile (manca /Root)');
  const info = refIn(trailer, 'Info');
  const idm = /\/ID\s*\[\s*<([0-9a-fA-F]+)>/.exec(trailer);
  const id = idm ? idm[1] : hex(rnd(16));

  // chiave del file e voci del dizionario /Encrypt (ISO 32000-2, 7.6.4.4)
  const fileKey = rnd(32);
  const owner = rnd(24);
  const vs = rnd(8),
    ks = rnd(8);
  const U = cat(await hash2B(pw, vs), vs, ks);
  const UE = await aesCbc(await hash2B(pw, ks), new Uint8Array(16), fileKey, false);
  const ovs = rnd(8),
    oks = rnd(8);
  const O = cat(await hash2B(owner, ovs, U), ovs, oks);
  const OE = await aesCbc(await hash2B(owner, oks, U), new Uint8Array(16), fileKey, false);
  const P = -3904 | 4 | 16 | 2048; // stampa, copia del testo, stampa di qualità; niente modifiche
  const perm = new Uint8Array(16);
  new DataView(perm.buffer).setInt32(0, P, true);
  perm.set([255, 255, 255, 255, 84, 97, 100, 98], 4); // FFFFFFFF, «T» (metadati cifrati), «adb»
  perm.set(rnd(4), 12);
  const Perms = await aesCbc(fileKey, new Uint8Array(16), perm, false);

  const enc = async (data) => {
    const iv = rnd(16);
    return cat(iv, await aesCbc(fileKey, iv, data));
  };

  // oggetti: si leggono dalla tabella xref, si cifrano stringhe e flussi
  const nums = [...offs.keys()].sort((a, c) => a - c);
  const objs = new Map();
  const lenOf = (dict) => {
    const ind = /\/Length\s+(\d+)\s+(\d+)\s+R/.exec(dict);
    if (ind) {
      const o = offs.get(+ind[1]);
      const m = o && /^\s*\d+\s+\d+\s+obj\s*(\d+)/.exec(s.slice(o.off, o.off + 60));
      if (!m) throw new Error('PDF non leggibile (lunghezza di un flusso)');
      return +m[1];
    }
    const d = /\/Length\s+(\d+)/.exec(dict);
    if (!d) throw new Error('PDF non leggibile (flusso senza lunghezza)');
    return +d[1];
  };
  for (const n of nums) {
    const { off, gen } = offs.get(n);
    const head = /^(\d+)\s+(\d+)\s+obj\b/.exec(s.slice(off, off + 40));
    if (!head || +head[1] !== n) throw new Error('PDF non leggibile (tabella xref non corrisponde)');
    const bodyStart = off + head[0].length;
    const endobj = s.indexOf('endobj', bodyStart);
    const st = s.indexOf('stream', bodyStart);
    if (st >= 0 && st < endobj && !/endstream/.test(s.slice(st - 3, st))) {
      const dict = s.slice(bodyStart, st);
      if (/\/Type\s*\/(XRef|ObjStm)\b/.test(dict))
        throw new Error('Questo PDF non è stato creato dal programma: non si può proteggere qui');
      let ds = st + 6;
      if (s[ds] === '\r') ds++;
      if (s[ds] === '\n') ds++;
      const len = lenOf(dict);
      const data = await enc(b.subarray(ds, ds + len));
      const d2 = (await encStrings(dict, enc)).replace(/\/Length\s+\d+(\s+\d+\s+R)?/, '/Length ' + data.length).trim();
      objs.set(n, { gen, text: d2, data });
      const es = s.indexOf('endobj', ds + len);
      if (es < 0) throw new Error('PDF non leggibile (oggetto non chiuso)');
    } else {
      objs.set(n, { gen, text: (await encStrings(s.slice(bodyStart, endobj), enc)).trim() });
    }
  }

  // dizionario /Encrypt (non cifrato) come nuovo oggetto
  const size = Math.max(0, ...nums) + 1;
  const encNum = size;
  objs.set(encNum, {
    gen: 0,
    text: `<<\n/Filter /Standard\n/V 5\n/R 6\n/Length 256\n/P ${P}\n/EncryptMetadata true\n/CF << /StdCF << /Type /CryptFilter /CFM /AESV3 /AuthEvent /DocOpen /Length 32 >> >>\n/StmF /StdCF\n/StrF /StdCF\n/O <${hex(O)}>\n/U <${hex(U)}>\n/OE <${hex(OE)}>\n/UE <${hex(UE)}>\n/Perms <${hex(Perms)}>\n>>`,
  });

  // riscrittura: intestazione 1.7, oggetti, xref, trailer
  const parts = [bytesOf('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')];
  let pos = parts[0].length;
  const xoff = new Map();
  for (const n of [...objs.keys()].sort((a, c) => a - c)) {
    const o = objs.get(n);
    xoff.set(n, { off: pos, gen: o.gen });
    const chunk = o.data
      ? cat(bytesOf(`${n} ${o.gen} obj\n${o.text}\nstream\n`), o.data, bytesOf('\nendstream\nendobj\n'))
      : bytesOf(`${n} ${o.gen} obj\n${o.text}\nendobj\n`);
    parts.push(chunk);
    pos += chunk.length;
  }
  const total = encNum + 1;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) {
    const e = xoff.get(n);
    x += e ? `${String(e.off).padStart(10, '0')} ${String(e.gen).padStart(5, '0')} n \n` : '0000000000 00000 f \n';
  }
  x += `trailer\n<<\n/Size ${total}\n/Root ${root}\n${info ? `/Info ${info}\n` : ''}/ID [<${id}> <${id}>]\n/Encrypt ${encNum} 0 R\n>>\nstartxref\n${pos}\n%%EOF\n`;
  parts.push(bytesOf(x));
  return cat(...parts);
}

// password da dettare o scrivere al paziente: 10 caratteri senza quelli che si confondono (0/O, 1/l/I), a gruppi di 5
export function newDocPassword() {
  const A = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = rnd(10);
  const out = Array.from(r, (v) => A[v % A.length]).join('');
  return out.slice(0, 5) + '-' + out.slice(5);
}
