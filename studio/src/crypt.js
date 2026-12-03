// Copie protette da password: cifra e decifra il testo di una copia di sicurezza con AES-GCM a 256 bit e una chiave ricavata
// dalla password con PBKDF2-SHA256 (310 000 passaggi, sale casuale). Tutto avviene nel browser con WebCrypto: la password non
// viene mai salvata né inviata. Senza la password il file non si può aprire (nemmeno da chi ha scritto il programma).
// Funzioni pure (nessun DOM): si provano anche in Node 20+, che ha `crypto.subtle`.

const ITER = 310000;
const subtle = () => globalThis.crypto && globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function keyOf(password, salt, iter) {
  const base = await subtle().importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export const cryptoReady = () => !!subtle();

// testo in chiaro → testo del file protetto (JSON con i soli parametri e il contenuto cifrato)
export async function encryptText(text, password, meta = {}) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await keyOf(password, salt, ITER);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)));
  return JSON.stringify({
    studio: 1,
    protected: 1,
    ...meta,
    alg: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iter: ITER,
    salt: b64(salt),
    iv: b64(iv),
    data: b64(ct),
  });
}

// il testo di un file è una copia protetta?
export function isProtected(text) {
  try {
    const j = JSON.parse(text);
    return !!(j && j.studio === 1 && j.protected === 1 && j.data && j.salt && j.iv);
  } catch (e) {
    return false;
  }
}

// testo del file protetto → testo in chiaro; con password sbagliata (o file rovinato) lancia un errore con code 'password'
export async function decryptText(text, password) {
  const j = JSON.parse(text);
  try {
    const key = await keyOf(password, unb64(j.salt), j.iter || ITER);
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, key, unb64(j.data));
    return dec.decode(pt);
  } catch (e) {
    const err = new Error('Password sbagliata o file rovinato');
    err.code = 'password';
    throw err;
  }
}
