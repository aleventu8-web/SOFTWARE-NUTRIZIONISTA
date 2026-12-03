// Tabelle di testo dei piani: da celle a testo e viceversa (come Excel: tabulazioni e a capo), incolla con ampliamento della tabella,
// svuota, elimina righe e colonne. Funzioni pure sulle righe (liste di liste di testi): le usa la tabella a celle selezionabili.

// A, B, … Z, AA, AB… per le intestazioni delle colonne
export const colName = (j) => {
  let n = j;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
};

export const widthOf = (rows) => Math.max(1, ...rows.map((r) => (r ? r.length : 0)));

// righe tutte della stessa lunghezza e solo testo (una riga più corta o una cella vuota diventano '')
export const normGrid = (rows, nR = rows.length, nC = widthOf(rows)) =>
  Array.from({ length: Math.max(1, nR) }, (_, i) =>
    Array.from({ length: Math.max(1, nC) }, (_, j) => {
      const v = rows[i] && rows[i][j];
      return v == null ? '' : String(v);
    }),
  );

// testo degli appunti → righe di celle. Le virgolette di Excel (celle con a capo o tabulazioni) sono lette come in Excel.
export function parseGrid(text) {
  const t = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
  const out = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') q = true;
    else if (ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      out.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    out.push(row);
  }
  while (out.length > 1 && out[out.length - 1].length === 1 && out[out.length - 1][0] === '') out.pop(); // riga vuota finale
  return out;
}

const quote = (s) => (/[\t\n\r"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
// celle scelte → testo per gli appunti (incollabile in Excel)
export function gridText(rows, rect) {
  const lines = [];
  for (let r = rect.r1; r <= rect.r2; r++) {
    const cells = [];
    for (let c = rect.c1; c <= rect.c2; c++)
      cells.push(quote(String((rows[r] && rows[r][c]) == null ? '' : rows[r][c])));
    lines.push(cells.join('\t'));
  }
  return lines.join('\n');
}

// incolla `data` (righe di celle) a partire da `at`; la tabella si amplia se serve.
// Con `fill` (più celle scelte) e un solo valore negli appunti, il valore va in tutte le celle scelte.
// Restituisce le nuove righe e la zona scritta.
export function pasteGrid(rows, at, data, fill) {
  const single = data.length === 1 && data[0].length === 1;
  if (fill && single) {
    const g = normGrid(rows);
    for (let r = fill.r1; r <= fill.r2; r++) for (let c = fill.c1; c <= fill.c2; c++) g[r][c] = data[0][0];
    return { rows: g, rect: { ...fill } };
  }
  const h = data.length;
  const w = Math.max(...data.map((r) => r.length));
  const nR = Math.max(rows.length, at.r + h);
  const nC = Math.max(widthOf(rows), at.c + w);
  const g = normGrid(rows, nR, nC);
  for (let i = 0; i < h; i++) for (let j = 0; j < data[i].length; j++) g[at.r + i][at.c + j] = data[i][j];
  return { rows: g, rect: { r1: at.r, c1: at.c, r2: at.r + h - 1, c2: at.c + w - 1 } };
}

export function clearGrid(rows, rect) {
  const g = normGrid(rows);
  for (let r = rect.r1; r <= rect.r2; r++) for (let c = rect.c1; c <= rect.c2; c++) if (g[r]) g[r][c] = '';
  return g;
}

// toglie le righe da r1 a r2 (ne resta sempre almeno una)
export function dropRows(rows, r1, r2) {
  const g = normGrid(rows);
  const keep = g.filter((_, i) => i < r1 || i > r2);
  return keep.length ? keep : [Array(g[0].length).fill('')];
}
// toglie le colonne da c1 a c2 (ne resta sempre almeno una)
export function dropCols(rows, c1, c2) {
  const g = normGrid(rows);
  const keep = g.map((r) => r.filter((_, j) => j < c1 || j > c2));
  return keep[0].length ? keep : g.map(() => ['']);
}
