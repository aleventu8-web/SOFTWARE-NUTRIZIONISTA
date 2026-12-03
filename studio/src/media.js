// Foto dei pazienti (Andamento) e PDF esportati (archivio della cartella), nel database del browser (IndexedDB «studio-media»).
// DATI PERSONALI E SANITARI: restano SOLO su questo dispositivo. Non vanno nelle copie di sicurezza, nella libreria, nel `db`
// del programma né nei PDF. Eliminare il paziente elimina anche le sue foto e i suoi PDF.
// Le foto si rimpiccioliscono prima di salvarle (lato lungo 1280 px, JPEG): circa 100-250 KB l'una, più una miniatura da 320 px.
const DB = 'studio-media';
const VER = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') {
      rej(new Error('Il browser non permette di salvare foto e file'));
      return;
    }
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of ['photos', 'files'])
        if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }).createIndex('pid', 'pid');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => {
      dbp = null;
      rej(r.error || new Error('Database del browser non disponibile'));
    };
  });
  return dbp;
}
const tx = async (store, mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => {
      out = v;
    });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('Operazione annullata'));
  });
};
const req = (r) =>
  new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
const rid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function listOf(store, pid) {
  const all = await tx(store, 'readonly', (s) => req(s.index('pid').getAll(pid)));
  return (all || []).sort((a, b) => (a.d || '').localeCompare(b.d || '') || a.at - b.at);
}
const put = (store, rec) => tx(store, 'readwrite', (s) => req(s.put(rec))).then(() => rec);
const del = (store, id) => tx(store, 'readwrite', (s) => req(s.delete(id)));

// ---------------- foto ----------------
export const POSES = [
  ['fronte', 'Fronte'],
  ['lato', 'Lato'],
  ['retro', 'Retro'],
  ['altro', 'Altro'],
];
// immagine → JPEG rimpicciolito (lato lungo al massimo `max` px)
async function shrink(file, max, q) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Non riesco a leggere questa immagine'));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
    if (!blob) throw new Error('Non riesco a comprimere questa immagine');
    return { blob, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}
export const listPhotos = (pid) => listOf('photos', pid);
export async function addPhoto(pid, file, { d, pose = 'fronte', note = '' } = {}) {
  if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|heic|gif)$/i.test(file.name || ''))
    throw new Error(`«${file.name}» non è un'immagine`);
  const big = await shrink(file, 1280, 0.8);
  const small = await shrink(file, 320, 0.72);
  return put('photos', {
    id: rid('f'),
    pid,
    d,
    pose,
    note,
    w: big.w,
    h: big.h,
    blob: big.blob,
    thumb: small.blob,
    size: big.blob.size,
    at: Date.now(),
  });
}
export const updatePhoto = (rec, patch) => put('photos', { ...rec, ...patch });
export const deletePhoto = (id) => del('photos', id);

// ---------------- PDF esportati ----------------
export const listFiles = (pid) => listOf('files', pid).then((l) => l.reverse()); // i più recenti prima
export async function addFile(pid, name, data, meta = {}) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/pdf' });
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return put('files', { id: rid('p'), pid, name, d: day, at: Date.now(), size: blob.size, blob, ...meta });
}
export const deleteFile = (id) => del('files', id);

// paziente eliminato: via anche foto e PDF
export async function deleteAllOf(pid) {
  for (const s of ['photos', 'files']) {
    const l = await listOf(s, pid).catch(() => []);
    for (const r of l) await del(s, r.id).catch(() => {});
  }
}

// avviso alle pagine aperte (cartella, Andamento) che qualcosa è cambiato
export const MEDIA_EVENT = 'studio-media';
export const notifyMedia = (pid) => {
  try {
    window.dispatchEvent(new CustomEvent(MEDIA_EVENT, { detail: { pid } }));
  } catch (e) {
    /* niente */
  }
};
