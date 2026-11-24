// Archivio ZIP minimo (senza compressione): serve a confezionare i file .xlsx senza librerie esterne.
// Ogni voce è «memorizzata» così com'è (metodo 0): Excel, LibreOffice e Google Fogli la leggono come qualunque altro .xlsx.

let TABLE = null;
const crcTable = () => {
  if (TABLE) return TABLE;
  TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    TABLE[n] = c >>> 0;
  }
  return TABLE;
};
export function crc32(bytes) {
  const t = crcTable();
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const enc = new TextEncoder();
const u16 = (v, n, x) => v.setUint16(n, x, true);
const u32 = (v, n, x) => v.setUint32(n, x >>> 0, true);

// files: [{ name, data: string | Uint8Array }] → Uint8Array
export function zip(files) {
  const entries = files.map((f) => {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    return { name, data, crc: crc32(data) };
  });
  let size = 22;
  for (const e of entries) size += 30 + e.name.length + e.data.length + 46 + e.name.length;
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  const DOS_TIME = 0;
  const DOS_DATE = (46 << 9) | (1 << 5) | 1; // 1 gennaio 2026: data fissa, così lo stesso contenuto dà sempre lo stesso file
  let p = 0;
  const offsets = [];
  for (const e of entries) {
    offsets.push(p);
    u32(v, p, 0x04034b50);
    u16(v, p + 4, 20);
    u16(v, p + 6, 0x0800); // nomi in UTF-8
    u16(v, p + 8, 0);
    u16(v, p + 10, DOS_TIME);
    u16(v, p + 12, DOS_DATE);
    u32(v, p + 14, e.crc);
    u32(v, p + 18, e.data.length);
    u32(v, p + 22, e.data.length);
    u16(v, p + 26, e.name.length);
    u16(v, p + 28, 0);
    out.set(e.name, p + 30);
    out.set(e.data, p + 30 + e.name.length);
    p += 30 + e.name.length + e.data.length;
  }
  const cdStart = p;
  entries.forEach((e, i) => {
    u32(v, p, 0x02014b50);
    u16(v, p + 4, 20);
    u16(v, p + 6, 20);
    u16(v, p + 8, 0x0800);
    u16(v, p + 10, 0);
    u16(v, p + 12, DOS_TIME);
    u16(v, p + 14, DOS_DATE);
    u32(v, p + 16, e.crc);
    u32(v, p + 20, e.data.length);
    u32(v, p + 24, e.data.length);
    u16(v, p + 28, e.name.length);
    u16(v, p + 30, 0);
    u16(v, p + 32, 0);
    u16(v, p + 34, 0);
    u16(v, p + 36, 0);
    u32(v, p + 38, 0);
    u32(v, p + 42, offsets[i]);
    out.set(e.name, p + 46);
    p += 46 + e.name.length;
  });
  u32(v, p, 0x06054b50);
  u16(v, p + 4, 0);
  u16(v, p + 6, 0);
  u16(v, p + 8, entries.length);
  u16(v, p + 10, entries.length);
  u32(v, p + 12, p - cdStart);
  u32(v, p + 16, cdStart);
  u16(v, p + 20, 0);
  return out;
}
