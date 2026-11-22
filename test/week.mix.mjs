// Piano settimanale: porzioni miste (inserimento «in proporzione») e rigenerazione delle sole grammature.
//  - 70 g di pasta + pane (porzione intera 100 g) al 50% → pane 50 g, pasta 35 g
//  - la quantità di una riga cambia → le altre si ridistribuiscono; porzione intera → l'altra riga esce; alimento tolto → l'altro torna intero
//  - «rigenera grammature»: stessi alimenti e stessi giorni, quantità riportate al protocollo, quote delle porzioni miste mantenute
//  - la generazione automatica non usa più grissini/crackers/gallette/fette a pranzo e cena e rispetta le frequenze del database
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { generateWeek, altsForLine, weekOps, regramWeek, fullPortion, shareOf, lineKcal } from '../src/week/index.js';
import { defaultWdb } from '../src/week/db.js';
const db = makeDB(FOODS);
let bad = 0,
  nOk = 0;
const must = (c, msg) => {
  if (!c) {
    bad++;
    console.log('FAIL ' + msg);
  } else {
    nOk++;
    console.log('OK   ' + msg);
  }
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const p = PROTOCOLS.find((x) => x.id === 'med-1300');
let doc = docFromProtocol(p);
const calc = calcDoc(db, doc);
doc.week = generateWeek(doc, db, calc, { seed: 3 });
const apply = (op) => {
  const d = clone(doc);
  op(d);
  doc = d;
};

// cella con la pasta a pranzo
let slotId, day, line;
for (const m of doc.week.meals)
  for (let d = 0; d < 7 && !line; d++) {
    const l = doc.week.cells[m.id][d].lines.find((x) => x.n === 'Pasta');
    if (l) {
      slotId = m.id;
      day = d;
      line = l;
    }
  }
must(!!line, 'trovata una cella con la pasta');
const L = () => doc.week.cells[slotId][day].lines;
const ln = (n) => L().find((x) => x.n === n);
const alts = altsForLine(doc, db, calc, line);
const alt = (n) => alts.find((a) => a.n === n);
const rfPasta = fullPortion(alts, line);
const paneAlt = alt('Pane integrale');
const rfPane = paneAlt.lines[0].q;
must(rfPasta > 0 && rfPane > 0, `porzioni intere dal protocollo: pasta ${rfPasta} g, pane ${rfPane} g`);

// --- l'esempio dell'utente con i numeri esatti: 70 g di pasta, pane 100 g
{
  const d0 = clone(doc);
  const c0 = d0.week.cells[slotId][day];
  const pasta = c0.lines.find((x) => x.n === 'Pasta');
  pasta.q = 70;
  const panLine = { ...paneAlt.lines[0], q: 100 };
  weekOps.mixAdd(slotId, day, pasta.id, panLine, 70, 0.5)(d0);
  const a = d0.week.cells[slotId][day].lines.find((x) => x.n === 'Pasta'),
    b = d0.week.cells[slotId][day].lines.find((x) => x.n === 'Pane integrale');
  must(
    b.q === 50 && a.q === 35,
    `70 g di pasta + pane (100 g) al 50% → pane ${b.q} g, pasta ${a.q} g (attesi 50 e 35)`,
  );
  weekOps.patchLine(slotId, day, b.id, { q: 30 })(d0);
  const a2 = d0.week.cells[slotId][day].lines.find((x) => x.n === 'Pasta'),
    b2 = d0.week.cells[slotId][day].lines.find((x) => x.n === 'Pane integrale');
  must(b2.q === 30 && a2.q === 50, `pane a 30 g → pasta ${a2.q} g (attesi 50: 70% di 70 g, arrotondato a 5 g)`);
}

// --- sul protocollo vero
const k0 = L().reduce((s, l) => s + lineKcal(db, l), 0);
apply(weekOps.mixAdd(slotId, day, line.id, paneAlt.lines[0], rfPasta, 0.5));
must(ln('Pasta').mx && ln('Pasta').mx === ln('Pane integrale').mx, 'le due righe sono collegate');
must(
  Math.abs(ln('Pasta').q - rfPasta / 2) <= 5 && Math.abs(ln('Pane integrale').q - rfPane / 2) <= 5,
  `metà e metà: pasta ${ln('Pasta').q} g, pane ${ln('Pane integrale').q} g`,
);
const k1 = L().reduce((s, l) => s + lineKcal(db, l), 0);
must(
  Math.abs(k1 - k0) / k0 < 0.05,
  `calorie del pasto praticamente invariate (${k0.toFixed(0)} → ${k1.toFixed(0)} kcal)`,
);
apply(weekOps.patchLine(slotId, day, ln('Pane integrale').id, { q: Math.round((rfPane * 0.2) / 5) * 5 }));
must(
  ln('Pasta').q > rfPasta * 0.7 && ln('Pasta').q < rfPasta * 0.9,
  `pane al 20% → pasta ${ln('Pasta').q} g (circa l'80% di ${rfPasta})`,
);
// terzo alimento
const patAlt = alt('Patate');
apply(weekOps.mixAdd(slotId, day, ln('Pasta').id, patAlt.lines[0], rfPasta, 0.25));
const mixed = L().filter((x) => x.mx);
const sum = mixed.reduce((s, x) => s + shareOf(x), 0);
must(
  mixed.length === 3 && Math.abs(sum - 1) < 0.1,
  `tre alimenti in proporzione, quote ${mixed.map((x) => x.n + ' ' + Math.round(shareOf(x) * 100) + '%').join(' · ')} (somma ${Math.round(sum * 100)}%)`,
);
// regram: stessa distribuzione
const before = L()
  .map((x) => `${x.n}:${x.q}`)
  .join('|');
apply((d) => {
  d.week = regramWeek(d, db, calc, d.week);
});
must(
  L()
    .map((x) => `${x.n}:${x.q}`)
    .join('|') === before,
  'rigenera grammature: la porzione mista (3 alimenti) resta identica se il protocollo non è cambiato',
);
// togliendo le patate gli altri si riproporzionano
apply(weekOps.removeLine(slotId, day, ln('Patate').id));
const m2 = L().filter((x) => x.mx);
must(
  m2.length === 2 && Math.abs(m2.reduce((s, x) => s + shareOf(x), 0) - 1) < 0.1,
  'tolto un alimento: le quote tornano al 100%',
);
apply(weekOps.removeLine(slotId, day, ln('Pane integrale').id));
must(
  ln('Pasta') && !ln('Pasta').mx && ln('Pasta').q === rfPasta,
  `tolto anche il pane: la pasta torna intera (${ln('Pasta').q} g)`,
);
// quantità uguale o superiore alla porzione intera: l'altro alimento esce
apply(weekOps.mixAdd(slotId, day, ln('Pasta').id, paneAlt.lines[0], rfPasta, 0.5));
apply(weekOps.patchLine(slotId, day, ln('Pane integrale').id, { q: rfPane }));
must(
  !ln('Pasta') && ln('Pane integrale').q === rfPane && !ln('Pane integrale').mx,
  'pane a porzione intera: la pasta esce e la proporzione si scioglie',
);
// sostituire una riga di una porzione mista mantiene la quota
apply(weekOps.mixAdd(slotId, day, ln('Pane integrale').id, alt('Pasta').lines[0], rfPane, 0.4));
const shBefore = shareOf(ln('Pasta'));
apply(weekOps.swapLine(slotId, day, ln('Pasta').id, alt('Riso').lines));
must(
  ln('Riso') && Math.abs(shareOf(ln('Riso')) - shBefore) < 0.12 && ln('Riso').mx === ln('Pane integrale').mx,
  `sostituita la pasta con il riso nella proporzione: quota ${Math.round(shareOf(ln('Riso')) * 100)}% (prima ${Math.round(shBefore * 100)}%)`,
);
// scollega: le quantità restano, le righe diventano indipendenti
const qs = L()
  .map((x) => x.q)
  .join(',');
apply(weekOps.unmix(slotId, day, ln('Riso').mx));
must(
  L().every((x) => !x.mx && !x.rf) &&
    L()
      .map((x) => x.q)
      .join(',') === qs,
  'scollega: quantità invariate, nessuna riga più collegata',
);
// cambiare l'alimento a mano fa uscire la riga dalla proporzione senza toccare le quantità
apply(weekOps.mixAdd(slotId, day, ln('Pane integrale').id, alt('Patate').lines[0], rfPane, 0.5));
const qs2 = L()
  .map((x) => x.q)
  .join(',');
apply(weekOps.patchLine(slotId, day, ln('Patate').id, { n: 'Polenta', f: ln('Patate').f }));
must(
  L().every((x) => !x.mx) &&
    L()
      .map((x) => x.q)
      .join(',') === qs2,
  'rinominare una riga la scollega e non cambia le quantità',
);

// --- rigenera grammature (stessi alimenti)
{
  const d = clone(doc);
  d.week = generateWeek(d, db, calc, { seed: 8 });
  const names = (w) =>
    Object.values(w.cells)
      .map((col) => col.map((c) => c.lines.map((l) => l.n).join('+')).join('/'))
      .join('#');
  const orig = clone(d.week);
  // sporco a mano molte quantità
  let dirty = 0;
  for (const col of Object.values(d.week.cells))
    for (const c of col)
      for (const l of c.lines)
        if (l.q != null && l.u === 'g' && l.f) {
          l.q += 17;
          dirty++;
        }
  const r = regramWeek(d, db, calc, d.week);
  must(names(r) === names(orig), 'rigenera grammature: alimenti e giorni identici');
  let same = 0,
    diff = 0;
  Object.keys(orig.cells).forEach((sid) =>
    orig.cells[sid].forEach((c, i) =>
      c.lines.forEach((l, j) => {
        const x = r.cells[sid][i].lines[j];
        if (x.q === l.q && x.u === l.u) same++;
        else diff++;
      }),
    ),
  );
  must(
    diff === 0 && same > 0,
    `rigenera grammature: ${dirty} quantità sporcate a mano riportate al protocollo (righe diverse dall'originale: ${diff})`,
  );
  // limitato a una cella
  const d2 = clone(d);
  const sid = d2.week.meals.find((m) => m.on).id;
  const target = d2.week.cells[sid][2].lines.find((l) => l.q != null && l.u === 'g');
  const other = d2.week.cells[sid][3].lines.find((l) => l.q != null && l.u === 'g');
  const ot = other.q;
  const r2 = regramWeek(d2, db, calc, d2.week, undefined, { slot: sid, day: 2 });
  must(
    r2.cells[sid][3].lines.find((l) => l.id === other.id).q === ot &&
      r2.cells[sid][2].lines.find((l) => l.id === target.id).q !== target.q,
    'rigenera grammature di una sola cella: le altre non cambiano',
  );
}
// --- dopo aver cambiato le grammature del protocollo le quantità lo seguono (stessi alimenti e stessi giorni)
{
  const d = clone(doc);
  d.week = generateWeek(d, db, calc, { seed: 5 });
  const pasta = d.plan
    .find((b) => /pranzo/i.test(b.title))
    .children.find((c) => c.type === 'exchange')
    .rows.find((r) => r.foodId === 'f-riso-pasta-cous-cous-farro-orzo-quinoa');
  pasta.qty = 90;
  const c2 = calcDoc(db, d);
  const r = regramWeek(d, db, c2, d.week);
  let up = 0,
    tot = 0,
    kept = 0,
    rice = [];
  const nm = (w) =>
    Object.values(w.cells)
      .map((col) => col.map((c) => c.lines.map((l) => l.n).join('+')).join('/'))
      .join('#');
  Object.keys(r.cells).forEach((sid) =>
    r.cells[sid].forEach((c, i) =>
      c.lines.forEach((l, j) => {
        const o = d.week.cells[sid][i].lines[j];
        if (
          /pranzo/i.test(d.week.meals.find((m) => m.id === sid).title) &&
          o.bx &&
          ['Pasta', 'Riso', 'Farro', 'Orzo', 'Quinoa', 'Cous cous'].includes(o.n)
        ) {
          tot++;
          if (l.q === 90) up++;
        }
        if (l.q === o.q) kept++;
      }),
    ),
  );
  must(nm(r) === nm(d.week), 'protocollo modificato: alimenti e giorni identici');
  must(
    tot > 0 && up === tot,
    'pasta nel protocollo da 60 a 90 g: tutte le righe di pasta/riso/cereali a pranzo passano a 90 g (' +
      up +
      '/' +
      tot +
      ')',
  );
  must(kept > 0, 'le altre quantità non toccate dal cambio restano uguali (' + kept + ' righe)');
}

// --- niente grissini/crackers/gallette/fette a pranzo e cena in automatico; più pasta/riso/pane che farro/quinoa
{
  const cnt = {};
  let snack = 0,
    meals = 0;
  for (let s = 1; s <= 24; s++) {
    const w = generateWeek(doc, db, calc, { seed: s });
    for (const m of w.meals.filter((x) => x.on && /pranzo|cena/i.test(x.title)))
      for (let d = 0; d < 7; d++)
        for (const l of w.cells[m.id][d].lines) {
          if (/grissin|cracker|gallett|fette bisc/i.test(l.n)) snack++;
          cnt[l.n] = (cnt[l.n] || 0) + 1;
          meals++;
        }
  }
  must(snack === 0, 'nessun grissino/cracker/galletta/fetta biscottata a pranzo e cena in 24 settimane');
  const top = ['Pasta', 'Riso', 'Pane integrale'].reduce((s, n) => s + (cnt[n] || 0), 0),
    rare = ['Farro', 'Orzo', 'Quinoa', 'Cous cous'].reduce((s, n) => s + (cnt[n] || 0), 0);
  must(top > rare * 2.5, `pasta+riso+pane (${top}) molto più frequenti di farro+orzo+quinoa+cous cous (${rare})`);
  must(
    (cnt['Patate'] || 0) + (cnt['Gnocchi'] || 0) > 0,
    `patate (${cnt['Patate'] || 0}) e gnocchi (${cnt['Gnocchi'] || 0}) presenti`,
  );
}
// --- la frequenza del database governa la generazione
{
  const W = defaultWdb();
  const set = (n, fq) => {
    const it = W.items.find((x) => x.n === n);
    if (it) it.fq = fq;
    return !!it;
  };
  must(
    set('Pasta', 0) && set('Riso', 0) && set('Pane integrale', 0),
    'database: pasta, riso e pane impostati a «Mai in automatico»',
  );
  const cnt = {};
  for (let s = 1; s <= 10; s++) {
    const w = generateWeek(doc, db, calc, { seed: s, wdb: W });
    for (const m of w.meals.filter((x) => x.on && /pranzo/i.test(x.title)))
      for (let d = 0; d < 7; d++) for (const l of w.cells[m.id][d].lines) cnt[l.n] = (cnt[l.n] || 0) + 1;
  }
  must(
    !cnt['Pasta'] && !cnt['Riso'] && !cnt['Pane integrale'],
    'con «Mai in automatico» pasta, riso e pane non escono più a pranzo',
  );
  const W2 = defaultWdb();
  W2.items.find((x) => x.n === 'Quinoa').fq = 3;
  W2.items.find((x) => x.n === 'Pasta').fq = 1;
  let qn = 0,
    pn = 0;
  for (let s = 1; s <= 24; s++) {
    const w = generateWeek(doc, db, calc, { seed: s, wdb: W2 });
    for (const m of w.meals.filter((x) => x.on && /pranzo/i.test(x.title)))
      for (let d = 0; d < 7; d++)
        for (const l of w.cells[m.id][d].lines) {
          if (l.n === 'Quinoa') qn++;
          if (l.n === 'Pasta') pn++;
        }
  }
  must(qn > pn, `quinoa «Spesso» (${qn}) più frequente della pasta «Raro» (${pn})`);
}
console.log(bad ? `week.mix: ${bad} FAIL` : `week.mix: tutto ok (${nOk} controlli)`);
process.exitCode = bad ? 1 : 0;
