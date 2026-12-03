// Tabelle dei piani: testo da e per Excel (tabulazioni, a capo, virgolette), incolla con ampliamento, svuota, elimina righe e colonne.
import {
  colName,
  widthOf,
  normGrid,
  parseGrid,
  gridText,
  pasteGrid,
  clearGrid,
  dropRows,
  dropCols,
} from '../src/gridtext.js';

let bad = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'OK ' : 'FAIL'} ${msg}`);
  if (!c) bad++;
};
const eq = (a, b, msg) =>
  ok(
    JSON.stringify(a) === JSON.stringify(b),
    `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` — ottenuto ${JSON.stringify(a)}, atteso ${JSON.stringify(b)}`}`,
  );

// intestazioni delle colonne
eq(
  [0, 1, 25, 26, 27, 51, 52].map(colName),
  ['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA'],
  'colonne: A, B … Z, AA, AB … AZ, BA',
);

// righe di lunghezza diversa o con celle vuote diventano un rettangolo di testi
eq(
  normGrid([['a'], ['b', 'c', null]]),
  [
    ['a', '', ''],
    ['b', 'c', ''],
  ],
  'normGrid: righe corte e celle nulle diventano testo vuoto',
);
eq(widthOf([[], ['x', 'y']]), 2, 'widthOf: la riga più lunga');
eq(normGrid([]), [['']], 'normGrid: una tabella vuota ha comunque una cella');

// testo degli appunti → celle
eq(
  parseGrid('a\tb\nc\td'),
  [
    ['a', 'b'],
    ['c', 'd'],
  ],
  'parseGrid: tabulazioni e a capo',
);
eq(
  parseGrid('a\tb\r\nc\td\r\n'),
  [
    ['a', 'b'],
    ['c', 'd'],
  ],
  'parseGrid: a capo di Windows e riga finale vuota ignorata',
);
eq(parseGrid('solo testo'), [['solo testo']], 'parseGrid: un solo testo è una sola cella');
eq(
  parseGrid('"riga 1\nriga 2"\tx'),
  [['riga 1\nriga 2', 'x']],
  'parseGrid: la cella fra virgolette può avere a capo (come Excel)',
);
eq(parseGrid('"dice ""ciao"""\tx'), [['dice "ciao"', 'x']], 'parseGrid: virgolette doppie dentro la cella');
eq(parseGrid('a\t\tc'), [['a', '', 'c']], 'parseGrid: cella vuota in mezzo');
eq(parseGrid(''), [], 'parseGrid: appunti vuoti');

// celle → testo (e ritorno)
const g = [
  ['Colazione', 'kcal'],
  ['Latte', '120'],
  ['Pane\ncon "burro"', '200'],
];
eq(
  gridText(g, { r1: 0, c1: 0, r2: 1, c2: 1 }),
  'Colazione\tkcal\nLatte\t120',
  'gridText: la zona scelta, righe e colonne',
);
eq(
  parseGrid(gridText(g, { r1: 0, c1: 0, r2: 2, c2: 1 })),
  g,
  'gridText poi parseGrid: stesse celle anche con a capo e virgolette',
);

// incolla: dalla cella scelta, la tabella cresce se serve
const base = [
  ['a', 'b'],
  ['c', 'd'],
];
let r = pasteGrid(
  base,
  { r: 1, c: 1 },
  [
    ['1', '2'],
    ['3', '4'],
  ],
  null,
);
eq(
  r.rows,
  [
    ['a', 'b', ''],
    ['c', '1', '2'],
    ['', '3', '4'],
  ],
  'pasteGrid: oltre il bordo aggiunge righe e colonne',
);
eq(r.rect, { r1: 1, c1: 1, r2: 2, c2: 2 }, 'pasteGrid: restituisce la zona scritta');
r = pasteGrid(base, { r: 0, c: 0 }, [['x']], { r1: 0, c1: 0, r2: 1, c2: 1 });
eq(
  r.rows,
  [
    ['x', 'x'],
    ['x', 'x'],
  ],
  'pasteGrid: un solo valore con più celle scelte le riempie tutte',
);
r = pasteGrid(base, { r: 0, c: 0 }, [['x', 'y']], { r1: 0, c1: 0, r2: 1, c2: 1 });
eq(
  r.rows,
  [
    ['x', 'y'],
    ['c', 'd'],
  ],
  'pasteGrid: più valori con più celle scelte: si incolla dall’angolo',
);
eq(
  base,
  [
    ['a', 'b'],
    ['c', 'd'],
  ],
  'pasteGrid non modifica la tabella di partenza',
);

// svuota, elimina
eq(
  clearGrid(base, { r1: 0, c1: 1, r2: 1, c2: 1 }),
  [
    ['a', ''],
    ['c', ''],
  ],
  'clearGrid: svuota solo la colonna scelta',
);
eq(dropRows([['a'], ['b'], ['c']], 1, 2), [['a']], 'dropRows: toglie le righe scelte');
eq(dropRows([['a', 'b']], 0, 0), [['', '']], 'dropRows: resta sempre una riga');
eq(
  dropCols(
    [
      ['a', 'b', 'c'],
      ['d', 'e', 'f'],
    ],
    0,
    1,
  ),
  [['c'], ['f']],
  'dropCols: toglie le colonne scelte',
);
eq(dropCols([['a'], ['b']], 0, 0), [[''], ['']], 'dropCols: resta sempre una colonna');

console.log(bad ? `\n${bad} controlli falliti` : '\nTutto a posto');
process.exit(bad ? 1 : 0);
