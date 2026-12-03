// Decompressione «deflate» (RFC 1951) scritta in casa, sincrona e tollerante: serve a leggere i PDF, dove i flussi compressi
// hanno spesso byte in più alla fine che il decompressore del browser rifiuta. inflate(bytes) per i dati zlib (con intestazione),
// inflateRaw(bytes) per quelli senza. Restituisce un Uint8Array; se i dati sono rovinati restituisce quanto letto fin lì.

const LBASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577,
];
const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CLORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

// tabella di Huffman: { count[len], sym[] }
function table(lengths) {
  const count = new Uint16Array(16),
    offs = new Uint16Array(16),
    sym = new Uint16Array(lengths.length);
  for (const l of lengths) count[l]++;
  count[0] = 0;
  for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
  lengths.forEach((l, i) => {
    if (l) sym[offs[l]++] = i;
  });
  return { count, sym };
}
let FIXED_L, FIXED_D;
function fixed() {
  if (!FIXED_L) {
    const l = new Array(288);
    for (let i = 0; i < 288; i++) l[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8;
    FIXED_L = table(l);
    FIXED_D = table(new Array(30).fill(5));
  }
}

export function inflateRaw(src) {
  let pos = 0,
    bit = 0,
    out = new Uint8Array(Math.max(1024, src.length * 4)),
    n = 0;
  const need = (k) => {
    if (n + k <= out.length) return;
    let m = out.length * 2;
    while (m < n + k) m *= 2;
    const o = new Uint8Array(m);
    o.set(out.subarray(0, n));
    out = o;
  };
  const bits = (k) => {
    let v = 0;
    for (let i = 0; i < k; i++) {
      if (pos >= src.length) throw new Error('fine');
      v |= ((src[pos] >> bit) & 1) << i;
      if (++bit === 8) {
        bit = 0;
        pos++;
      }
    }
    return v;
  };
  const decode = (t) => {
    let code = 0,
      first = 0,
      index = 0;
    for (let len = 1; len < 16; len++) {
      code |= bits(1);
      const c = t.count[len];
      if (code - c < first) return t.sym[index + (code - first)];
      index += c;
      first += c;
      first <<= 1;
      code <<= 1;
    }
    throw new Error('codice');
  };
  try {
    let last = 0;
    while (!last) {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        if (bit) {
          bit = 0;
          pos++;
        }
        const len = src[pos] | (src[pos + 1] << 8);
        pos += 4;
        need(len);
        out.set(src.subarray(pos, pos + len), n);
        n += Math.min(len, src.length - pos);
        pos += len;
        continue;
      }
      let lt, dt;
      if (type === 1) {
        fixed();
        lt = FIXED_L;
        dt = FIXED_D;
      } else if (type === 2) {
        const hl = bits(5) + 257,
          hd = bits(5) + 1,
          hc = bits(4) + 4;
        const cl = new Array(19).fill(0);
        for (let i = 0; i < hc; i++) cl[CLORD[i]] = bits(3);
        const ct = table(cl);
        const lens = [];
        while (lens.length < hl + hd) {
          const s = decode(ct);
          if (s < 16) lens.push(s);
          else if (s === 16) {
            const p = lens[lens.length - 1] || 0;
            for (let r = 3 + bits(2); r > 0; r--) lens.push(p);
          } else if (s === 17) for (let r = 3 + bits(3); r > 0; r--) lens.push(0);
          else for (let r = 11 + bits(7); r > 0; r--) lens.push(0);
        }
        lt = table(lens.slice(0, hl));
        dt = table(lens.slice(hl));
      } else throw new Error('tipo');
      for (;;) {
        const s = decode(lt);
        if (s < 256) {
          need(1);
          out[n++] = s;
        } else if (s === 256) break;
        else {
          const li = s - 257;
          const len = LBASE[li] + bits(LEXT[li]);
          const di = decode(dt);
          const dist = DBASE[di] + bits(DEXT[di]);
          need(len);
          for (let i = 0; i < len; i++, n++) out[n] = out[n - dist];
        }
      }
    }
  } catch (e) {
    // dati finiti o rovinati: si tiene quel che si è letto
  }
  return out.subarray(0, n);
}
export const inflate = (src) => inflateRaw(src.subarray(2));
