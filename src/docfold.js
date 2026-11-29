// Testi a titoli comprimibili (parte generale di diete e schede): cosa si nasconde comprimendo un titolo e quanto c'è sotto.
// Funzioni pure, usate dalla dieta (src/ui/general.jsx) e dall'allenamento (schede-allenamento/src/general.js).
// Un blocco è un titolo se `kind` è 'h2' (titolo) o 'h3' (sottotitolo); tutto il resto (paragrafi, elenchi, tabelle…) è contenuto.

// `folded` = Set degli id compressi. Un titolo nasconde fino al titolo seguente, un sottotitolo fino al sottotitolo
// o titolo seguente. Ritorna il Set degli id nascosti.
export function hiddenByFold(blocks, folded) {
  const hid = new Set();
  let h2 = false;
  let h3 = false;
  for (const b of blocks) {
    if (b.kind === 'h2') {
      h3 = false;
      h2 = folded.has(b.id);
      continue;
    }
    if (b.kind === 'h3') {
      if (h2) hid.add(b.id);
      else h3 = folded.has(b.id);
      continue;
    }
    if (h2 || h3) hid.add(b.id);
  }
  return hid;
}

// quanti blocchi ci sono sotto il titolo in posizione i (per «3 testi nascosti» quando è compresso)
export function countUnder(blocks, i) {
  const k = blocks[i].kind;
  let n = 0;
  for (let j = i + 1; j < blocks.length; j++) {
    const kj = blocks[j].kind;
    if (kj === 'h2' || (k === 'h3' && kj === 'h3')) break;
    n++;
  }
  return n;
}

export const isHead = (b) => !!b && (b.kind === 'h2' || b.kind === 'h3');
