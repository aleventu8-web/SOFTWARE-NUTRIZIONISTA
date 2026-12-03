// Immagini degli esercizi. Due fonti:
// - immagini di serie: disegni vettoriali inclusi nel programma (data/eximg-lib.json, CC BY-SA 4.0: Workout Guide di Bryl Lim ed Everkinetic), abbinati a mano agli esercizi della libreria;
// - immagini proprie: miniature molto leggere caricate da chi usa il programma, tenute solo su questo dispositivo (IndexedDB). Se ci sono, vincono su quelle di serie.
// Né le une né le altre entrano nella libreria sincronizzata o nei file di copia: si possono togliere in qualsiasi momento senza toccare esercizi e schede.
import { useEffect, useState } from 'react';
import { store } from './store.js';
import { EN_ALIAS } from './exalias.js';
import { kv } from '../../src/kv.js';

const DB_NAME = 'schede-img';
const ST = 'imgs';
const MAX_SIDE = 280; // lato lungo della miniatura, in pixel
const MAX_BYTES = 14 * 1024; // peso massimo di una miniatura (circa)
const PREF = 'imgs.on';
const HIDE = 'imgs.hidden'; // esercizi a cui chi usa il programma ha tolto l'immagine di serie
const LIB_URL = 'data/eximg-lib.json';
const INK = '#1f2937'; // colore dei disegni di serie

const mem = new Map(); // id esercizio -> { src (data URL), w, h, bytes }
const subs = new Set();
let ready = false;
let persistent = true;
let loading = null;
let dbp = null;
let chan = null;

let rev = 0; // cresce a ogni cambiamento: serve a far ricalcolare le anteprime
const emit = () => {
  rev++;
  subs.forEach((f) => {
    try {
      f();
    } catch (e) {
      /* un componente già smontato */
    }
  });
};

// ---------- archivio (IndexedDB) ----------
function openDb() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => {
        if (!rq.result.objectStoreNames.contains(ST)) rq.result.createObjectStore(ST, { keyPath: 'id' });
      };
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => resolve(null);
      rq.onblocked = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
  return dbp;
}
const run = (db, mode, fn) =>
  new Promise((resolve, reject) => {
    const t = db.transaction(ST, mode);
    const s = t.objectStore(ST);
    let out;
    try {
      out = fn(s);
    } catch (e) {
      reject(e);
      return;
    }
    t.oncomplete = () => resolve(out && 'result' in out ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
const tell = () => {
  try {
    if (chan) chan.postMessage('changed');
  } catch (e) {
    /* ignora */
  }
};

export function loadImages() {
  if (loading) return loading;
  loading = (async () => {
    const db = await openDb();
    if (!db) {
      persistent = false;
      ready = true;
      emit();
      return;
    }
    try {
      const all = (await run(db, 'readonly', (s) => s.getAll())) || [];
      mem.clear();
      for (const r of all) if (r && r.id && r.src) mem.set(r.id, { src: r.src, w: r.w, h: r.h, bytes: r.bytes || 0 });
    } catch (e) {
      persistent = false;
    }
    ready = true;
    emit();
  })();
  return loading;
}

// ---------- immagini di serie (si scaricano una volta, la prima volta che servono) ----------
const lib = { ex: null, img: null, sources: null, license: '', licenseUrl: '' };
const libSrc = new Map(); // 'id|fotogramma' -> data URL dell'SVG
let libLoading = null;
export function loadLibrary() {
  if (libLoading) return libLoading;
  libLoading = (async () => {
    try {
      const r = await fetch(LIB_URL);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      lib.ex = d.ex || {};
      lib.img = d.img || {};
      lib.sources = d.sources || {};
      lib.license = d.license || '';
      lib.licenseUrl = d.licenseUrl || '';
    } catch (e) {
      lib.ex = {};
      lib.img = {};
    }
    emit();
  })();
  return libLoading;
}
// nelle miniature (piccole a schermo e nel PDF) il tratto si ingrossa un po' perché resti leggibile
const svgOf = (im, f, bold) => {
  const side = Number(String(im.vb).split(' ')[2]) || 512;
  const st = bold ? ` stroke="${INK}" stroke-width="${(side * 0.007).toFixed(1)}" stroke-linejoin="round"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="${im.vb}"><path fill="${INK}" fill-rule="evenodd"${st} d="${f}"/></svg>`;
};
const b64 = (txt) => {
  try {
    return btoa(txt);
  } catch (e) {
    return btoa(unescape(encodeURIComponent(txt)));
  }
};
const hiddenSet = () => new Set(store.get(HIDE, []) || []);
// immagine di serie di un esercizio (anche se nascosta): { key, thumb, frames }
function libOf(id) {
  if (!lib.ex || !id) return null;
  const e = lib.ex[id];
  if (!e) return null;
  const im = lib.img[e[0]];
  if (!im || !im.f || !im.f.length) return null;
  return { key: e[0], thumb: Math.min(e[1] || 0, im.f.length - 1), im };
}
function libSrcOf(id, frame) {
  const b = libOf(id);
  if (!b) return '';
  const thumb = frame == null;
  const fr = thumb ? b.thumb : frame;
  const k = id + '|' + (thumb ? 't' : fr);
  if (!libSrc.has(k)) libSrc.set(k, 'data:image/svg+xml;base64,' + b64(svgOf(b.im, b.im.f[fr], thumb)));
  return libSrc.get(k);
}
const libVisible = (id, hid) => !!libOf(id) && !(hid || hiddenSet()).has(id);
// l'immagine che si vede per un esercizio: la propria se c'è, altrimenti quella di serie (se non è stata tolta)
function current(id) {
  if (mem.has(id)) return mem.get(id);
  if (libVisible(id)) return { src: libSrcOf(id), w: 512, h: 512, bytes: 0, lib: true };
  return null;
}
// riga dei crediti per le schede (PDF, vista Paziente, pagina stampabile) quando compare almeno un'immagine di serie
export function creditLine(ids) {
  if (!lib.ex || !lib.sources) return '';
  const used = new Set();
  for (const id of ids || []) if (!mem.has(id) && libVisible(id)) used.add(lib.ex[id][0].split(':')[0]);
  if (!used.size) return '';
  const who = [...used]
    .sort((a, b) => (a === 'wg' ? -1 : b === 'wg' ? 1 : 0))
    .map((k) => {
      const x = lib.sources[k] || {};
      return x.author && x.author !== x.name ? `${x.name} (${x.author})` : x.name;
    })
    .filter(Boolean);
  const list = who.length > 1 ? who.slice(0, -1).join(', ') + ' ed ' + who[who.length - 1] : who[0];
  return `Illustrazioni degli esercizi: ${list}, licenza ${lib.license || 'CC BY-SA 4.0'} (creativecommons.org/licenses/by-sa/4.0).`;
}

export function hideLibImage(id) {
  const h = hiddenSet();
  h.add(id);
  store.set(HIDE, [...h]);
  dropUrl(id);
  emit();
}
export function restoreLibImage(id) {
  const h = hiddenSet();
  h.delete(id);
  store.set(HIDE, [...h]);
  dropUrl(id);
  emit();
}
export function restoreAllLibImages() {
  store.set(HIDE, []);
  [...urls.keys()].forEach(dropUrl);
  emit();
}

try {
  if (typeof BroadcastChannel !== 'undefined') {
    chan = new BroadcastChannel('schede-img');
    chan.onmessage = () => {
      loading = null;
      loadImages();
    }; // un'altra scheda del browser ha cambiato le immagini
  }
  kv.onChange((e) => {
    if (e.key === store_key() || e.key === 'schede.v1.' + HIDE) {
      [...urls.keys()].forEach(dropUrl);
      emit();
    }
  });
} catch (e) {
  /* nessun aggiornamento fra schede */
}
function store_key() {
  return 'schede.v1.' + PREF;
}

export async function putImages(items) {
  for (const it of items) mem.set(it.id, { src: it.src, w: it.w, h: it.h, bytes: it.bytes });
  emit();
  const db = await openDb();
  if (!db) {
    persistent = false;
    emit();
    return false;
  }
  try {
    await run(db, 'readwrite', (s) => {
      items.forEach((it) => s.put({ id: it.id, src: it.src, w: it.w, h: it.h, bytes: it.bytes }));
    });
    tell();
    return true;
  } catch (e) {
    persistent = false;
    emit();
    return false;
  }
}
export async function removeImage(id) {
  mem.delete(id);
  dropUrl(id);
  emit();
  const db = await openDb();
  if (!db) return;
  try {
    await run(db, 'readwrite', (s) => {
      s.delete(id);
    });
    tell();
  } catch (e) {
    /* ignora */
  }
}
export async function clearImages() {
  mem.clear();
  [...urls.keys()].forEach(dropUrl);
  emit();
  const db = await openDb();
  if (!db) return;
  try {
    await run(db, 'readwrite', (s) => {
      s.clear();
    });
    tell();
  } catch (e) {
    /* ignora */
  }
}

// ---------- da data URL a Blob / URL temporanei (per mostrare le immagini senza ripetere i dati ovunque) ----------
export function dataToBlob(src) {
  const i = String(src).indexOf(',');
  const head = String(src).slice(5, i); // es. image/webp;base64
  const bin = atob(String(src).slice(i + 1));
  const u = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
  return new Blob([u], { type: head.split(';')[0] || 'image/webp' });
}
const urls = new Map(); // id -> { src, url }
const dropUrl = (id) => {
  const c = urls.get(id);
  if (c) {
    try {
      URL.revokeObjectURL(c.url);
    } catch (e) {
      /* ignora */
    }
    urls.delete(id);
  }
};
// indirizzo breve (blob:) di un'immagine: va bene per l'anteprima a schermo; nei file scaricati si usano i dati veri
export function blobUrlOf(id) {
  const it = current(id);
  if (!it) return '';
  const c = urls.get(id);
  if (c && c.src === it.src) return c.url;
  dropUrl(id);
  try {
    const url = URL.createObjectURL(dataToBlob(it.src));
    urls.set(id, { src: it.src, url });
    return url;
  } catch (e) {
    return it.src;
  }
}

// Prova se l'ambiente permette di mostrare immagini (data: e blob:). Se no, la funzione si spegne da sola con un avviso chiaro.
const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const tryLoad = (src) =>
  new Promise((res) => {
    try {
      const im = new Image();
      const t = setTimeout(() => res(false), 4000);
      im.onload = () => {
        clearTimeout(t);
        res(true);
      };
      im.onerror = () => {
        clearTimeout(t);
        res(false);
      };
      im.src = src;
    } catch (e) {
      res(false);
    }
  });
let canShow = null; // null = non ancora provato
let probing = null;
export function probeImages() {
  if (probing) return probing;
  probing = (async () => {
    const a = await tryLoad(PIXEL);
    let b = false;
    try {
      const u = URL.createObjectURL(dataToBlob(PIXEL));
      b = await tryLoad(u);
      URL.revokeObjectURL(u);
    } catch (e) {
      b = false;
    }
    canShow = a && b;
    emit();
  })();
  return probing;
}

// ---------- interruttore generale e lettura ----------
const readOn = () => store.get(PREF, true) !== false;
export const images = {
  get on() {
    return readOn();
  },
  setOn(v) {
    store.set(PREF, !!v);
    emit();
  },
  has: (id) => mem.has(id) || libVisible(id),
  get: (id) => current(id),
  src: (id) => {
    const c = current(id);
    return c ? c.src : '';
  },
  // immagini che si vedono (proprie + di serie non tolte)
  get count() {
    if (!lib.ex) return mem.size;
    const hid = hiddenSet();
    let n = mem.size;
    for (const id of Object.keys(lib.ex)) if (!mem.has(id) && libVisible(id, hid)) n++;
    return n;
  },
  get ownCount() {
    return mem.size;
  },
  own: (id) => mem.has(id),
  // immagine di serie: c'è? è stata tolta? fotogrammi (partenza → arrivo) da mostrare in grande
  hasLib: (id) => !!libOf(id),
  libHidden: (id) => !!libOf(id) && hiddenSet().has(id),
  get hiddenCount() {
    return lib.ex ? [...hiddenSet()].filter((id) => !!libOf(id)).length : 0;
  },
  get libCount() {
    return lib.ex ? Object.keys(lib.ex).length : 0;
  },
  frames: (id) => {
    if (mem.has(id) || !libVisible(id)) return [];
    const b = libOf(id);
    return b.im.f.map((_, i) => libSrcOf(id, i));
  },
  get credits() {
    return lib.sources ? { sources: lib.sources, license: lib.license, licenseUrl: lib.licenseUrl } : null;
  },
  get bytes() {
    let n = 0;
    mem.forEach((v) => {
      n += v.bytes || 0;
    });
    return n;
  },
  get ready() {
    return ready && !!lib.ex;
  },
  get persistent() {
    return persistent;
  },
  get rev() {
    return rev;
  },
  get canShow() {
    return canShow !== false;
  }, // finché non si sa, si presume di sì
  get probed() {
    return canShow !== null;
  },
};

// i componenti si ridisegnano quando le immagini cambiano
export function useExImages() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    subs.add(f);
    loadImages();
    loadLibrary();
    probeImages();
    return () => {
      subs.delete(f);
    };
  }, []);
  return images;
}

export const fmtBytes = (n) =>
  n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

// ---------- miniature ----------
const canvasBlob = (c, type, q) => new Promise((res) => c.toBlob((b) => res(b), type, q));
const blobUrl = (b) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
async function decode(file) {
  try {
    if (typeof createImageBitmap === 'function') return await createImageBitmap(file);
  } catch (e) {
    /* si riprova con <img> */
  }
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(u);
      res(im);
    };
    im.onerror = () => {
      URL.revokeObjectURL(u);
      rej(new Error('immagine non leggibile'));
    };
    im.src = u;
  });
}
// riduce l'immagine (di una GIF animata si usa il primo fotogramma) e la salva come WebP piccolo; restituisce {src, w, h, bytes}
export async function makeThumb(file) {
  const im = await decode(file);
  const sw = im.width || im.naturalWidth;
  const sh = im.height || im.naturalHeight;
  if (!sw || !sh) throw new Error('immagine vuota');
  let k = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  let q = 0.62;
  let w = 1;
  let h = 1;
  let blob = null;
  for (let i = 0; i < 6; i++) {
    w = Math.max(1, Math.round(sw * k));
    h = Math.max(1, Math.round(sh * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, w, h);
    blob = await canvasBlob(c, 'image/webp', q);
    if (!blob || blob.type !== 'image/webp') blob = await canvasBlob(c, 'image/jpeg', Math.min(q + 0.1, 0.8)); // browser senza WebP
    if (blob.size <= MAX_BYTES) break;
    if (q > 0.42) q -= 0.1;
    else k *= 0.85;
  }
  if (im.close) im.close();
  return { src: await blobUrl(blob), w, h, bytes: blob.size };
}

// per il PDF servono JPEG o PNG: si converte al momento dell'uso (e si riduce ancora: in stampa bastano ~200 px)
export async function jpegOf(id, q = 0.82, maxSide = 200) {
  const it = current(id);
  if (it && it.lib) maxSide = Math.max(maxSide, 260); // disegni al tratto: un po' più definiti in stampa
  if (!it) return null;
  let im = null;
  try {
    if (typeof createImageBitmap === 'function') im = await createImageBitmap(dataToBlob(it.src));
  } catch (e) {
    im = null;
  }
  if (!im)
    im = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('immagine non leggibile'));
      i.src = it.src;
    });
  const sw = im.width || im.naturalWidth;
  const sh = im.height || im.naturalHeight;
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k));
  const h = Math.max(1, Math.round(sh * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, w, h);
  if (im.close) im.close();
  return { src: c.toDataURL('image/jpeg', q), w, h };
}

// ---------- abbinamento file → esercizio ----------
const STOP = new Set([
  'con',
  'da',
  'di',
  'a',
  'al',
  'ai',
  'alla',
  'alle',
  'allo',
  'agli',
  'il',
  'la',
  'lo',
  'le',
  'i',
  'gli',
  'un',
  'una',
  'in',
  'su',
  'per',
  'e',
  'del',
  'della',
  'dei',
  'delle',
  'sul',
  'sulla',
  'nel',
  'nella',
  'dal',
  'with',
  'the',
  'an',
  'on',
  'of',
  'to',
  'and',
  'at',
  'for',
  'by',
]);
const plain = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const stem = (w) => {
  let x = w;
  if (x.length > 3 && x.endsWith('s')) x = x.slice(0, -1);
  while (x.length > 3 && /[aeiou]$/.test(x)) x = x.slice(0, -1);
  return x;
};
export const tokensOf = (s) =>
  plain(s)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !/^\d+$/.test(t) && !STOP.has(t))
    .map(stem);
const dice = (A, B) => {
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return (2 * n) / (A.size + B.size);
};
const candsOf = (e) => {
  const out = [];
  const add = (s) => {
    const t = tokensOf(s);
    if (t.length) out.push(new Set(t));
  };
  const names = [
    e.name,
    ...(e.alias ? String(e.alias).split(/[,;]/) : []),
    ...(EN_ALIAS[e.id] || []),
    String(e.id).replace(/-/g, ' '),
  ];
  for (const n of names) {
    add(n);
    const noPar = String(n).replace(/\([^)]*\)/g, ' ');
    if (noPar !== n) add(noPar);
    if (String(n).includes('/')) String(n).split('/').forEach(add);
  }
  return out;
};
export const fileKey = (file) =>
  String(file.webkitRelativePath || file.name || '')
    .split(/[\\/]/)
    .pop()
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/[-_ ]+(copy|copia)$/i, '');

// Per ogni file propone l'esercizio più simile per nome. status: ok (sicuro) · check (da controllare) · none (non riconosciuto) · dup (un altro file è più adatto)
export function matchFiles(files, exercises) {
  const cands = exercises.map((e) => ({ e, c: candsOf(e) }));
  const res = files.map((file) => {
    const T = new Set(tokensOf(fileKey(file)));
    let b1 = null;
    let s1 = 0;
    let s2 = 0;
    if (T.size) {
      for (const { e, c } of cands) {
        let s = 0;
        for (const set of c) {
          const d = dice(T, set);
          if (d > s) s = d;
        }
        if (s > s1) {
          s2 = s1;
          s1 = s;
          b1 = e;
        } else if (s > s2) s2 = s;
      }
    }
    const status = !b1 || s1 < 0.55 ? 'none' : s1 >= 0.85 && s1 - s2 >= 0.05 ? 'ok' : 'check';
    return { file, exId: status === 'none' ? null : b1.id, score: s1, status };
  });
  // un solo file per esercizio: vince il più simile
  const best = new Map();
  res.forEach((r, i) => {
    if (r.exId && (!best.has(r.exId) || r.score > res[best.get(r.exId)].score)) best.set(r.exId, i);
  });
  res.forEach((r, i) => {
    if (r.exId && best.get(r.exId) !== i) r.status = 'dup';
  });
  return res;
}
