// Piano settimanale: per ogni protocollo (e per ogni variante) si genera una settimana e si verifica
//  - ogni pasto attivo ha un contenuto in tutti i 7 giorni, con alimenti specifici (niente gruppi generici)
//  - nessuna riga senza alimento collegato (calorie sempre calcolabili) né quantità non valide
//  - le calorie medie sono vicine a quelle del protocollo; nessuna frequenza supera il massimo del protocollo oltre la tolleranza
//  - il risultato è riproducibile con lo stesso seme
import { FOODS, PROTOCOLS } from '../data/load.mjs';
import { makeDB, calcDoc } from '../src/engine.js';
import { docFromProtocol } from '../src/doc.js';
import { generateWeek, weekStats, lineKcal, lineLabel, DAYS_S } from '../src/week/index.js';
const db = makeDB(FOODS);
let bad = 0;
const fail = (m) => {
  bad++;
  console.log('FAIL ' + m);
};
const GENERIC =
  /\(vedi tabella\)|qualsiasi|^(carne|pesce) (magra|media|grassa|grasso|medio|magro)\b|^formaggio (fresco|stagionato)|^riso, pasta|^legumi cotti|^affettati|^frutta secca$|^gallette\/crackers|scegli|altri light|\bo altri\b/i;
const variants = [null, 'sl', 'sg', 'rf', 'fm', 'ck'];
let n = 0,
  tot = 0;
for (const p of PROTOCOLS) {
  if (!p.plan.length) {
    console.log('--   ' + p.id + ': nessun pasto (solo parte generale), non si genera');
    continue;
  }
  for (const v of variants) {
    if (p.variant && v !== null) continue; // protocolli con variante propria (cheto, FODMAP): si prova solo quella
    const doc = docFromProtocol(p);
    if (v !== null) doc.variant = v;
    else if (p.variant) doc.variant = p.variant;
    const calc = calcDoc(db, doc);
    const t0 = Date.now();
    const w = generateWeek(doc, db, calc, { seed: 11 });
    const ms = Date.now() - t0;
    const w2 = generateWeek(doc, db, calc, { seed: 11 });
    const tag = `${p.id}/${doc.variant || '-'}`;
    let ok = true;
    const f = (m) => {
      ok = false;
      fail(`${tag}: ${m}`);
    };
    const on = w.meals.filter((m) => m.on);
    if (!on.length) f('nessun pasto attivo');
    for (const m of on)
      for (let d = 0; d < 7; d++) {
        const c = w.cells[m.id] && w.cells[m.id][d];
        if (!c || !c.lines.length) {
          f(`${m.title} ${DAYS_S[d]} vuoto`);
          continue;
        }
        for (const l of c.lines) {
          if (!l.n || ((v !== 'ck' || p.variant) && GENERIC.test(l.n)))
            f(`${m.title} ${DAYS_S[d]}: nome generico «${l.n}»`);
          if (l.q != null && !(l.q > 0)) f(`${m.title} ${DAYS_S[d]}: quantità non valida (${l.q}) per ${l.n}`);
          if (l.q != null && !l.f) f(`${m.title} ${DAYS_S[d]}: «${l.n}» senza alimento collegato`);
          if (l.f && !db.byId.get(l.f)) f(`${m.title} ${DAYS_S[d]}: alimento inesistente ${l.f}`);
        }
      }
    // niente nomi non ammessi dalla variante (es. pasta di frumento per i celiaci)
    if (doc.variant === 'sg')
      for (const m of on)
        for (let d = 0; d < 7; d++)
          for (const l of w.cells[m.id][d].lines)
            if (
              /pasta di semola|^pasta$|^farro|^orzo|couscous|cous cous/i.test(l.n) &&
              !/senza/i.test(l.n) &&
              !((db.byId.get(l.f) || {}).labels || {}).sg
            )
              f(`senza glutine: «${l.n}» in ${m.title} ${DAYS_S[d]}`);
    const st = weekStats(doc, db, calc, w);
    if (
      JSON.stringify(
        w.cells &&
          Object.fromEntries(
            Object.entries(w.cells).map(([k, a]) => [k, a.map((c) => c.lines.map((l) => [l.n, l.q, l.u]))]),
          ),
      ) !==
      JSON.stringify(
        Object.fromEntries(
          Object.entries(w2.cells).map(([k, a]) => [k, a.map((c) => c.lines.map((l) => [l.n, l.q, l.u]))]),
        ),
      )
    )
      f('non riproducibile con lo stesso seme');
    const dev = st.kcalRef ? (st.kcalAvg / st.kcalRef - 1) * 100 : 0;
    if (Math.abs(dev) > 4)
      f(`calorie medie ${Math.round(st.kcalAvg)} vs protocollo ${Math.round(st.kcalRef)} (${dev.toFixed(1)}%)`);
    const worstDay = Math.max(...st.kcal.map((k) => Math.abs(k / st.kcalRef - 1))) * 100;
    if (worstDay > 9) f(`un giorno si scosta del ${worstDay.toFixed(0)}% dalle calorie del protocollo`);
    if (st.unknown) f(`${st.unknown} righe senza alimento collegato`);
    const strict = !v || v === 'sl' || v === 'sg' || v === 'rf' || v === 'fm'; // con 'ck' su un protocollo non keto molti alimenti non sono ammessi: si controlla solo la struttura
    const over = st.rules.filter((r) => r.status === 'high');
    if (strict && over.length)
      f('frequenze oltre il massimo: ' + over.map((r) => `${r.label} ${r.count}>${r.max}`).join(', '));
    const low = st.rules.filter((r) => r.status === 'low' && r.min - r.count > 1);
    if (strict && low.length)
      f('frequenze molto sotto il minimo: ' + low.map((r) => `${r.label} ${r.count}<${r.min}`).join(', '));
    const warn = st.rules.filter((r) => r.status === 'warn' && r.bad.length > 2);
    if (strict && warn.length)
      f(
        'regole giornaliere violate in più di 2 giorni: ' +
          warn.map((r) => `${r.label} (${r.bad.map((x) => DAYS_S[x]).join(',')})`).join(', '),
      );
    n++;
    if (ok) tot++;
    console.log(
      (ok ? 'OK   ' : 'FAIL ') +
        tag.padEnd(18) +
        String(ms).padStart(5) +
        ' ms · kcal ' +
        Math.round(st.kcalAvg) +
        '/' +
        Math.round(st.kcalRef) +
        ' (' +
        dev.toFixed(1) +
        '%) · ' +
        st.rules
          .map((r) => `${r.key}:${r.count != null ? r.count : r.bad.length ? 'KO' + r.bad.length : 'ok'}`)
          .join(' '),
    );
  }
}
console.log('week.all: ' + (bad ? bad + ' FAIL' : 'tutto ok') + ` (${tot}/${n} combinazioni)`);
process.exit(bad ? 1 : 0);
