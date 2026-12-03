// Foglio Excel dell'anamnesi: tutti i dati del paziente, i calcoli (con le formule vive dove servono) le percentuali e i grafici.
// Modulo puro: dà in uscita i byte del file .xlsx (si salva dal programma principale). DATI SANITARI: il file contiene dati sulla salute,
// resta sul dispositivo e si consegna solo al paziente.
import { Workbook } from './xlsx.js';
import { analyse, CIRC, SKIN, gripRef, ageAt, FAT_RANGE } from './body.js';
import { energyOf, SPORTS, K, normEnergy } from './energy.js';
import { SMOKE, MENO, SLEEPS, MEALS, SOURCES, GOALS, normAnam, labelOf } from './constraints.js';
import { DERIVED, heightFrom, labRef, labRefText, normMeas, valueOf, metricsOfGroup } from './track.js';
import { CHECKUP, QUESTIONS, answerText, answerNum, cleanQ } from './checkup.js';
import { parseNum } from './num.js';

const TEAL = '0F766E';
const INK = '18222D';
const MUTE = '5B6A79';
const PALE = 'EAF4F2';
const RED = 'FDE2E2';
const GREEN = 'DDF3E4';
const AMBER = 'FDEFD0';
const C_FAT = 'B45309';
const C_LEAN = '0F766E';
const C_P = '0F766E';
const C_C = 'B45309';
const C_F = '6D28D9';

const dmy = (iso) =>
  /^(\d{4})-(\d{2})-(\d{2})/.test(iso || '') ? iso.replace(/^(\d{4})-(\d{2})-(\d{2}).*/, '$3/$2/$1') : '';
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r0 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x));
const pick = (list, id) => (list.find(([k]) => k === id) || [, ''])[1];

export const sheetFileName = (name, on = new Date()) => {
  const base =
    String(name || 'paziente')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'paziente';
  const d = on instanceof Date ? on.toISOString().slice(0, 10) : String(on).slice(0, 10);
  return `Anamnesi_${base}_${d}.xlsx`;
};

// Quadro d'insieme dai dati del paziente (lo usano anche la pagina dell'anamnesi e i suoi grafici)
export function snapshot({ anam, meas, on } = {}) {
  const a = normAnam(anam);
  const m = normMeas(meas);
  const today = on || new Date().toISOString().slice(0, 10);
  const rows = [...m.rows].sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  const last = rows.length ? rows[rows.length - 1] : null;
  const height = heightFrom(m, a.height);
  const sex = a.sex === 'F' || a.sex === 'M' ? a.sex : '';
  const ctx = { height, sex, born: a.born };
  const val = (row, k) => (row ? valueOf(row, k, ctx) : null);
  const age = a.born ? ageAt(a.born, last ? last.d : today) : null;
  // peso: l'ultimo controllo se c'è, altrimenti quello scritto nell'anamnesi
  const pRow = [...rows].reverse().find((r) => r.v.peso != null) || null;
  const kg = (pRow ? pRow.v.peso : null) ?? parseNum(a.weight);
  const circ = {};
  for (const [id] of CIRC) circ[id] = last ? val(last, id) : null;
  const skin = {};
  for (const [id] of SKIN) skin[id] = last ? val(last, id) : null;
  const measuredFat = last ? val(last, 'grasso') : null;
  const an = analyse({ sex, age, height, weight: kg, circ, skin, measuredFat });
  const en = energyOf({ sex, age, kg, cm: height, en: a.en, conds: a.conds });
  return { a, m, today, rows, last, pRow, height, sex, ctx, val, age, kg, circ, skin, measuredFat, an, en };
}

// Voci dell'anamnesi per sezioni [{ t: titolo, rows: [[etichetta, testo]] }], solo i campi compilati (le usano il foglio Excel e il PDF)
export function anamSections({ a, sex, age, height, kg, internal = false }) {
  const out = [];
  let cur = null;
  const sec = (t) => {
    cur = { t, rows: [] };
    out.push(cur);
  };
  const f = (k, v) => {
    const t = Array.isArray(v) ? v.filter(Boolean).join(', ') : v == null ? '' : String(v);
    if (t.trim()) cur.rows.push([k, t]);
  };
  sec('Anagrafica');
  f('Codice fiscale', a.cf);
  f('Telefono', a.phone);
  f('Email', a.email);
  f(
    'Residenza',
    [a.addr, [a.cap, a.city].filter(Boolean).join(' ') + (a.prov ? ` (${a.prov})` : '')]
      .filter((x) => x && x.trim())
      .join(', '),
  );
  f('Studio', a.studio);
  f('Come ci ha trovato', [...a.source.map((x) => (SOURCES.find(([k]) => k === x) || [0, x])[1]), ...a.sourceX]);
  if (internal) f('Consigliato da', a.ref); // può contenere il nome di un'altra persona: solo nel file del professionista
  f('Sesso', sex === 'F' ? 'Donna' : sex === 'M' ? 'Uomo' : '');
  f('Data di nascita', dmy(a.born) + (age != null ? ` (${age} anni)` : ''));
  f('Altezza (cm)', height != null ? String(height).replace('.', ',') : '');
  f('Peso (kg)', kg != null ? String(kg).replace('.', ',') : '');
  sec('Obiettivi');
  f('Obiettivi', [...a.goals.map((x) => (GOALS.find(([k]) => k === x) || [0, x])[1]), a.goalNote]);
  sec('Alimentazione');
  f('Diete speciali', [...a.diets.map((x) => labelOf('diet', x)), ...a.dietsX]);
  f('Allergie e intolleranze', [...a.allergies.map((x) => labelOf('allergy', x)), ...a.allergiesX]);
  f('Scelte alimentari', [...a.choices.map((x) => labelOf('choice', x)), ...a.choicesX]);
  f('Da evitare o non graditi', a.avoid);
  f('Preferenze', a.prefs);
  f('Abitudini', a.habits);
  f('Diete passate', a.pastDiets);
  f('Rapporto con il cibo', a.rel);
  f('Pasti fuori casa', a.eatOut);
  f('Chi cucina', a.cook);
  f('Acqua (litri al giorno)', a.water);
  f('Alcol', a.alcohol);
  for (const [id, l] of MEALS) f(`Giornata tipo — ${l}`, a.day[id]);
  sec('Salute');
  f('Condizioni', [...a.conds.map((x) => labelOf('cond', x)), ...a.condsX]);
  f('Patologie pregresse', a.past);
  f('Disturbi intestinali', a.gut);
  f('Farmaci in corso', a.meds);
  f('Integratori in corso', a.supp);
  f('Esami e referti', a.labs);
  f('Altro sulla salute', a.health);
  f('Gravidanze', a.preg);
  f('Menopausa', pick(MENO, a.meno));
  f('Sovrappeso in famiglia', a.famObese);
  f('Complicanze in famiglia', a.famComp);
  sec('Stile di vita');
  f('Lavoro', a.job);
  f('Fumo', [pick(SMOKE, a.smoke), a.smokeNote]);
  f('Sonno', [pick(SLEEPS, a.sleep), a.sleepH ? `${a.sleepH} ore a notte` : '']);
  f('Stress (1–10)', a.stress);
  f('Motivazione (1–10)', a.motiv);
  f('Movimento e attività', a.move);
  f('Passi / km', a.steps);
  f('Conviventi', a.cohab);
  f('Altro sullo stile di vita', a.life);
  sec('Allenamento');
  f('Livello', a.level);
  f('Giorni a settimana', a.days || '');
  f('Dove', a.place);
  f(
    'Zone con dolore o limiti',
    Object.entries(a.limits).map(([z, s]) => `${labelOf('zone', z)} (${s === 1 ? 'attuale' : 'pregresso'})`),
  );
  f('Note sui limiti', a.limitsNote);
  f('PAR-Q', [dmy(a.parq.date), a.parq.result]);
  f('Certificato', a.cert);
  sec('Consensi');
  f('Informativa privacy consegnata', dmy(a.privacy));
  f('Consenso dati sulla salute', dmy(a.consent));
  f('Consenso comunicazioni promozionali', dmy(a.promo));
  f('Consenso invio documenti via email', dmy(a.mailOk));
  f('Indirizzo email verificato', dmy(a.mailCheck));
  if (internal) {
    f('Note riservate', a.note);
    f('Note importanti', a.important);
  }
  return out.filter((x) => x.rows.length);
}

// input: { name, anam, meas, on: 'AAAA-MM-GG' } → Uint8Array (.xlsx)
export function buildAnamSheet({ name = '', anam, meas, on } = {}) {
  const { a, m, today, rows, last, height, sex, val, age, kg, skin, an, en } = snapshot({ anam, meas, on });

  const wb = new Workbook({ title: `Anamnesi ${name}`.trim(), creator: 'Software Coach' });
  const S = {
    title: wb.style({ b: true, sz: 16, color: INK }),
    sub: wb.style({ sz: 10, color: MUTE, i: true }),
    sec: wb.style({ b: true, sz: 11, color: 'FFFFFF', bg: TEAL, v: 'center' }),
    th: wb.style({ b: true, color: INK, bg: PALE, bd: 'b', bdColor: TEAL, h: 'center', wrap: true, v: 'center' }),
    thL: wb.style({ b: true, color: INK, bg: PALE, bd: 'b', bdColor: TEAL, wrap: true, v: 'center' }),
    lab: wb.style({ color: INK, bd: 'b', bdColor: 'E5EAF0', v: 'top', wrap: true }),
    labB: wb.style({ b: true, color: INK, bd: 'b', bdColor: 'E5EAF0', v: 'top', wrap: true }),
    txt: wb.style({ color: INK, bd: 'b', bdColor: 'E5EAF0', v: 'top', wrap: true }),
    n0: wb.style({ fmt: '0', bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    n1: wb.style({ fmt: '0.0', bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    n2: wb.style({ fmt: '0.00', bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    p1: wb.style({ fmt: '0.0"%"', bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    n1b: wb.style({ fmt: '0.0', b: true, bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    n0b: wb.style({ fmt: '#,##0', b: true, bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    inp: wb.style({ fmt: 'General', color: '1D4ED8', bg: 'FFFBEB', bd: 'tblr', bdColor: 'E5C97A', h: 'right' }),
    inpTxt: wb.style({ color: '1D4ED8', bg: 'FFFBEB', bd: 'tblr', bdColor: 'E5C97A', h: 'right' }),
    ok: wb.style({ bg: GREEN, color: '14532D', bd: 'b', bdColor: 'E5EAF0', wrap: true, v: 'top' }),
    bad: wb.style({ bg: RED, color: '7F1D1D', bd: 'b', bdColor: 'E5EAF0', wrap: true, v: 'top' }),
    warn: wb.style({ bg: AMBER, color: '78350F', bd: 'b', bdColor: 'E5EAF0', wrap: true, v: 'top' }),
    note: wb.style({ sz: 9, color: MUTE, i: true, wrap: true, v: 'top' }),
    badN1: wb.style({ fmt: '0.0', bg: RED, color: '7F1D1D', bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    badN0: wb.style({ fmt: '0', bg: RED, color: '7F1D1D', bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    badN2: wb.style({ fmt: '0.00', bg: RED, color: '7F1D1D', bd: 'b', bdColor: 'E5EAF0', h: 'right' }),
    dsc: wb.style({ b: true, color: INK, bg: PALE, h: 'center', wrap: true }),
  };
  const nfmt = (dec) => (dec >= 2 ? S.n2 : dec === 1 ? S.n1 : S.n0);
  const badFmt = (dec) => (dec >= 2 ? S.badN2 : dec === 1 ? S.badN1 : S.badN0);
  const section = (ws, r, text, c2) => {
    ws.set(r, 0, text, S.sec);
    for (let c = 1; c <= c2; c++) ws.set(r, c, '', S.sec);
    ws.height(r, 20);
  };

  // =================================================================== MISURE (prima: serve ai grafici del riepilogo)
  const wsRi = wb.sheet('Riepilogo', {
    widths: [30, 13, 15, 22, 12, 3, 12, 12, 12, 12, 12, 12, 12, 12],
    tab: TEAL,
    grid: false,
    landscape: true,
  });
  const wsAn = wb.sheet('Anamnesi', { widths: [30, 80], tab: '1D4ED8', grid: false, landscape: false });
  const wsFa = wb.sheet('Fabbisogno', { widths: [34, 14, 12, 12, 16, 16, 3, 12], tab: C_C, grid: false });
  const nCol = Math.max(rows.length, 3);
  const wsMi = wb.sheet('Misure', { widths: [34, 14, ...Array(nCol).fill(12)], tab: '6D28D9', grid: false });
  const wsEs = wb.sheet('Esami', { widths: [30, 12, 16, ...Array(nCol).fill(12)], tab: 'BE123C', grid: false });
  const wsCo = wb.sheet('Controlli', { widths: [46, ...Array(nCol).fill(22)], tab: '0369A1', grid: false });
  const wsRf = wb.sheet('Riferimenti', { widths: [34, 100], tab: '64748B', grid: false, landscape: false });

  // ------- Misure: sedute come colonne
  section(wsMi, 0, `Misure e composizione corporea — ${name || 'paziente'}`, 1 + nCol);
  wsMi.set(1, 0, 'Data', S.thL);
  wsMi.set(1, 1, 'Riferimento (atleta)', S.th);
  for (let i = 0; i < nCol; i++) wsMi.set(1, 2 + i, rows[i] ? dmy(rows[i].d) : '', S.th);
  const refAth = (id) => {
    if (!sex || !height) return null;
    const v = an.volumes.find((x) => x.id === id);
    return v ? r1(v.expected) : null;
  };
  let mr = 2;
  const measRow = (label, unit, key, dec, ref) => {
    wsMi.set(mr, 0, unit ? `${label} (${unit})` : label, S.lab);
    wsMi.set(mr, 1, ref == null ? '' : ref, S.n1);
    for (let i = 0; i < nCol; i++) {
      const v = rows[i] ? val(rows[i], key) : null;
      wsMi.set(mr, 2 + i, v == null ? null : Number(v.toFixed(dec + 1)), nfmt(dec));
    }
    return mr++;
  };
  const mrow = {};
  for (const g of ['body', 'skin']) {
    section(wsMi, mr++, g === 'body' ? 'Misure' : 'Pliche cutanee (mm)', 1 + nCol);
    for (const mt of metricsOfGroup(m, g)) {
      if (mt.id === 'torace' && sex === 'F' && !rows.some((r) => val(r, 'torace') != null)) continue; // il torace non si misura nelle donne (se c'è già un dato resta)
      mrow[mt.id] = measRow(mt.label, mt.unit, mt.id, mt.dec, g === 'body' ? refAth(mt.id) : null);
    }
    for (const d of DERIVED.filter((x) => x.g === g)) mrow[d.id] = measRow(d.label, d.unit, d.id, d.dec, null);
  }
  wsMi.freeze(2, 2);
  wsMi.set(
    mr + 1,
    0,
    'Il grasso ufficiale è quello misurato («Massa grassa»); le stime (RFM, circonferenze, pliche) sono di supporto. La colonna «Riferimento» è la circonferenza attesa per la tua altezza (proporzioni dell’atleta).',
    S.note,
  );
  wsMi.merge(mr + 1, 0, mr + 1, 1 + nCol);
  wsMi.height(mr + 1, 30);

  // ------- Riepilogo
  const R = wsRi;
  R.set(0, 0, `Anamnesi — ${name || 'paziente'}`, S.title);
  R.merge(0, 0, 0, 3);
  R.height(0, 26);
  R.set(
    1,
    0,
    `Aggiornato il ${dmy(today)}${last ? ` · ultimo controllo ${dmy(last.d)}` : ''} · dati sulla salute: non condividere`,
    S.sub,
  );
  R.merge(1, 0, 1, 3);
  let r = 3;
  section(R, r++, 'Dati', 3);
  const kv = (k, v, st = S.txt) => {
    R.set(r, 0, k, S.lab);
    R.set(r, 1, v == null ? '' : v, st);
    R.merge(r, 1, r, 3);
    r++;
  };
  kv('Sesso', sex === 'F' ? 'Donna' : sex === 'M' ? 'Uomo' : '');
  kv('Età', age != null ? `${age} anni` : '');
  kv('Altezza', height ? `${height} cm` : '');
  kv(
    'Peso',
    kg
      ? `${String(r1(kg)).replace('.', ',')} kg${last && last.v.peso != null ? ` (controllo del ${dmy(last.d)})` : ''}`
      : '',
  );
  kv(
    'Obiettivi',
    [...a.goals.map((x) => (GOALS.find(([k]) => k === x) || [0, x])[1]), a.goalNote].filter(Boolean).join(' · '),
  );
  kv('Diete speciali', [...a.diets.map((x) => labelOf('diet', x)), ...a.dietsX].join(', '));
  kv('Allergie', [...a.allergies.map((x) => labelOf('allergy', x)), ...a.allergiesX].join(', '));
  kv('Condizioni', [...a.conds.map((x) => labelOf('cond', x)), ...a.condsX].join(', '));
  r++;
  section(R, r++, 'Indici', 3);
  R.row(r++, 0, ['Indice', 'Valore', 'Riferimento', 'Esito'], [S.thL, S.th, S.th, S.th]);
  const idx = (label, v, dec, ref, esito, tone) => {
    R.set(r, 0, label, S.lab);
    R.set(r, 1, v == null ? '' : Number(v.toFixed(dec + 1)), dec === 2 ? S.n2 : dec === 1 ? S.n1 : S.n0);
    R.set(r, 2, ref || '', S.txt);
    R.set(r, 3, esito || '', tone === 'ok' ? S.ok : tone === 'bad' ? S.bad : tone === 'warn' ? S.warn : S.txt);
    r++;
  };
  const toneOf = (cls) =>
    /normo|ottim|atlet|nella norma|armon|basso/i.test(cls)
      ? 'ok'
      : /sovrappeso|obes|alto|android|sottopeso|elevat/i.test(cls)
        ? 'warn'
        : '';
  idx('BMI (kg/m²)', an.bmi, 1, '18,5 – 24,9', an.bmiClass, toneOf(an.bmiClass));
  const fb = sex ? FAT_RANGE[sex] : null;
  idx(
    'Massa grassa (%)',
    an.fm ? an.fm.pct : null,
    1,
    fb ? `${fb.lo} – ${fb.hi}` : '',
    an.fm ? `${an.fatClass} (${an.fm.source})` : '',
    toneOf(an.fatClass),
  );
  idx(
    'Rapporto vita/fianchi',
    an.whr,
    2,
    sex === 'F' ? '< 0,80' : '< 0,90',
    an.shape,
    an.whr == null ? '' : an.whr < (sex === 'F' ? 0.8 : 0.9) ? 'ok' : 'warn',
  );
  idx(
    'Rapporto vita/altezza',
    an.whtr,
    2,
    '< 0,50',
    an.whtr == null ? '' : an.whtr < 0.5 ? 'OK' : 'Da monitorare',
    an.whtr == null ? '' : an.whtr < 0.5 ? 'ok' : 'warn',
  );
  if (an.rfm != null) idx('Grasso stimato dalla vita (RFM, %)', an.rfm, 1, 'stima', '', '');
  if (an.jp7)
    idx(
      'Grasso 7 pliche (%)',
      an.jp7.pct,
      1,
      'stima',
      an.cautions.length ? 'Poco affidabile: ' + an.cautions.join(', ') : '',
      an.cautions.length ? 'warn' : '',
    );
  if (an.jp3) idx('Grasso 3 pliche (%)', an.jp3.pct, 1, 'stima', '', '');
  if (an.band)
    idx(
      'Peso nell’intervallo BMI (kg)',
      kg,
      1,
      `${r1(an.band.min)} – ${r1(an.band.max)}`,
      kg == null ? '' : kg < an.band.min ? 'Sotto' : kg > an.band.max ? 'Sopra' : 'Dentro',
      kg == null ? '' : kg >= an.band.min && kg <= an.band.max ? 'ok' : 'warn',
    );
  r++;
  // composizione: formule vive
  section(R, r++, 'Composizione corporea', 3);
  R.row(r++, 0, ['Componente', 'kg', '%', ''], [S.thL, S.th, S.th, S.th]);
  const rowFat = r;
  const rowLean = r + 1;
  const pesoCell = `B${rowFat + 4}`; // cella con il peso, scritta sotto
  R.set(rowFat, 0, 'Massa grassa', S.lab);
  R.set(rowLean, 0, 'Massa magra', S.lab);
  if (an.fm && kg) {
    R.set(rowFat, 2, Number(an.fm.pct.toFixed(2)), S.p1);
    R.set(rowFat, 1, { f: `${pesoCell}*C${rowFat + 1}/100`, v: an.fmKg }, S.n1);
    R.set(rowLean, 2, { f: `100-C${rowFat + 1}`, v: 100 - an.fm.pct }, S.p1);
    R.set(rowLean, 1, { f: `${pesoCell}-B${rowFat + 1}`, v: an.ffmKg }, S.n1);
  } else {
    R.set(rowFat, 1, '', S.n1);
    R.set(rowFat, 2, '', S.p1);
    R.set(rowLean, 1, '', S.n1);
    R.set(rowLean, 2, '', S.p1);
  }
  R.set(rowFat, 3, an.fm ? `grasso ${an.fm.source}` : 'serve il grasso (misurato o stimato)', S.txt);
  R.set(rowLean, 3, '', S.txt);
  R.set(rowFat + 3, 0, 'Peso (kg)', S.labB);
  R.set(rowFat + 3, 1, kg == null ? '' : Number(kg.toFixed(2)), S.n1b);
  r = rowFat + 5;
  // intervallo di peso
  section(R, r++, 'Peso rispetto all’intervallo BMI (kg)', 3);
  R.row(r++, 0, ['', 'Sotto', 'Normale', 'Sopra', 'Attuale'], [S.thL, S.th, S.th, S.th, S.th]);
  const bandRow = r;
  R.set(r, 0, 'Intervallo BMI', S.lab);
  if (an.band) {
    R.set(r, 1, r1(an.band.min), S.n1);
    R.set(r, 2, r1(an.band.max - an.band.min), S.n1);
    R.set(r, 3, r1(an.band.bmi40 - an.band.max), S.n1);
  }
  r++;
  R.set(r, 0, 'Peso attuale', S.lab);
  R.set(r, 4, kg == null ? '' : r1(kg), S.n1);
  r++;
  r++;
  // volumi
  const volStart = r;
  if (an.volumes.length) {
    section(R, r++, 'Distribuzione dei volumi (scostamento dalle proporzioni dell’atleta)', 3);
    R.row(r++, 0, ['Circonferenza', 'Misura (cm)', 'Attesa (cm)', 'Scostamento %'], [S.thL, S.th, S.th, S.th]);
    for (const v of an.volumes) {
      R.set(r, 0, v.label, S.lab);
      R.set(r, 1, r1(v.value), S.n1);
      R.set(r, 2, r1(v.expected), S.n1);
      R.set(r, 3, { f: `(B${r + 1}/C${r + 1}-1)*100`, v: v.dev }, Math.abs(v.dev) > 10 ? badFmt(1) : S.n1);
      r++;
    }
    r++;
  }
  const volEnd = r;
  // proporzioni
  if (an.proportions.length) {
    section(R, r++, 'Proporzioni', 3);
    R.row(r++, 0, ['Rapporto', 'Valore', 'Esito', ''], [S.thL, S.th, S.th, S.th]);
    for (const p of an.proportions) {
      R.set(r, 0, p.label, S.lab);
      R.set(r, 1, Number(p.value.toFixed(3)), S.n2);
      R.set(r, 2, p.text, p.ok ? S.ok : S.warn);
      R.merge(r, 2, r, 3);
      r++;
    }
    r++;
  }
  // pliche
  const plHas = SKIN.some(([id]) => skin[id] != null);
  if (plHas) {
    section(R, r++, 'Pliche cutanee (ultimo controllo, mm)', 3);
    R.row(r++, 0, ['Sede', 'mm', '', ''], [S.thL, S.th, S.th, S.th]);
    const p0 = r;
    for (const [id, label] of SKIN) {
      R.set(r, 0, label, S.lab);
      R.set(r, 1, skin[id] == null ? '' : r1(skin[id]), S.n1);
      r++;
    }
    R.set(r, 0, 'Somma 7 pliche', S.labB);
    R.set(r, 1, { f: `SUM(B${p0 + 1}:B${r})`, v: r1(skin && SKIN.reduce((s, [id]) => s + (skin[id] || 0), 0)) }, S.n1b);
    R.__pl = [p0, r - 1];
    r += 2;
  }
  // energia
  if (en.ok) {
    section(R, r++, 'Fabbisogno giornaliero', 3);
    R.row(r++, 0, ['Voce', 'kcal', '%', ''], [S.thL, S.th, S.th, S.th]);
    const e0 = r;
    for (const p of en.parts) {
      R.set(r, 0, p.label, S.lab);
      R.set(r, 1, r0(p.kcal), S.n0);
      R.set(r, 2, { f: `B${r + 1}/SUM(B${e0 + 1}:B${e0 + en.parts.length})*100`, v: p.pct }, S.p1);
      r++;
    }
    R.__en = [e0, r - 1];
    R.set(r, 0, 'Mantenimento', S.labB);
    R.set(r, 1, { f: `SUM(B${e0 + 1}:B${r})`, v: r0(en.maintenance) }, S.n0b);
    r++;
    R.set(r, 0, 'Obiettivo (kcal al giorno)', S.labB);
    R.set(r, 1, r0(en.target), S.n0b);
    R.set(
      r,
      3,
      en.goal ? `${en.goal > 0 ? '+' : ''}${r0(en.goal)} kcal rispetto al mantenimento` : 'mantenimento',
      S.txt,
    );
    r += 2;
    if (en.prot && en.prot.g != null) {
      section(R, r++, 'Macronutrienti (proposta)', 3);
      R.row(r++, 0, ['Macro', 'g', 'kcal', '%'], [S.thL, S.th, S.th, S.th]);
      const m0 = r;
      [
        ['Proteine', en.prot],
        ['Carboidrati', en.carb],
        ['Grassi', en.fat],
      ].forEach(([l, x]) => {
        R.set(r, 0, l, S.lab);
        R.set(r, 1, r0(x.g), S.n0);
        R.set(r, 2, r0(x.kcal), S.n0);
        R.set(r, 3, { f: `C${r + 1}/SUM(C${m0 + 1}:C${m0 + 3})*100`, v: (x.kcal / en.target) * 100 }, S.p1);
        r++;
      });
      R.__mac = [m0, m0 + 2];
      R.set(
        r,
        0,
        en.fatDefault
          ? 'Grassi al 30 % delle kcal (valore di partenza, modificabile).'
          : `Grassi al ${en.fatPct} % delle kcal.`,
        S.note,
      );
      R.merge(r, 0, r, 3);
      r++;
    }
  }
  // andamento
  const trend = rows.length >= 2 ? [mrow.peso, mrow.grasso].filter((x) => x != null) : [];
  const dates = wsMi.rng(1, 2, 1, 1 + rows.length);
  // grafici del riepilogo (a destra, da colonna F)
  let cr = 0;
  const place = (h) => {
    const a2 = { r: cr, c: 6, rr: cr + h, cc: 14 };
    cr += h + 1;
    return a2;
  };
  if (an.fm && kg)
    R.chart({
      type: 'doughnut',
      title: 'Composizione corporea',
      cats: R.rng(rowFat, 0, rowLean, 0),
      series: [{ name: '%', vals: R.rng(rowFat, 2, rowLean, 2), colors: [C_FAT, C_LEAN], labels: true, fmt: '0%' }],
      anchor: place(15),
      legend: 'r',
    });
  if (an.band && kg)
    R.chart({
      type: 'bar',
      grouping: 'stacked',
      title: 'Peso rispetto all’intervallo BMI (kg)',
      cats: R.rng(bandRow, 0, bandRow + 1, 0),
      series: [
        { name: 'Sotto', vals: R.rng(bandRow, 1, bandRow + 1, 1), color: 'F59E0B', labels: true, fmt: '0.0' },
        { name: 'Normale', vals: R.rng(bandRow, 2, bandRow + 1, 2), color: '15803D', labels: true, fmt: '0.0' },
        { name: 'Sopra', vals: R.rng(bandRow, 3, bandRow + 1, 3), color: 'B91C1C', labels: true, fmt: '0.0' },
        { name: 'Peso attuale', vals: R.rng(bandRow, 4, bandRow + 1, 4), color: INK, labels: true, fmt: '0.0' },
      ],
      anchor: place(12),
      axis: { min: 0 },
    });
  if (R.__mac)
    R.chart({
      type: 'doughnut',
      title: 'Macronutrienti (% delle kcal)',
      cats: R.rng(R.__mac[0], 0, R.__mac[1], 0),
      series: [
        { name: '%', vals: R.rng(R.__mac[0], 3, R.__mac[1], 3), colors: [C_P, C_C, C_F], labels: true, fmt: '0%' },
      ],
      anchor: place(15),
      legend: 'r',
    });
  if (R.__en)
    R.chart({
      type: 'col',
      title: 'Da dove vengono le kcal',
      cats: R.rng(R.__en[0], 0, R.__en[1], 0),
      series: [{ name: 'kcal', vals: R.rng(R.__en[0], 1, R.__en[1], 1), color: C_C, labels: true, fmt: '#,##0' }],
      anchor: place(13),
      legend: '',
    });
  if (an.volumes.length)
    R.chart({
      type: 'bar',
      title: 'Volumi: scostamento dall’atleta (%)',
      cats: R.rng(volStart + 2, 0, volEnd - 2, 0),
      series: [
        { name: 'Scostamento %', vals: R.rng(volStart + 2, 3, volEnd - 2, 3), color: '6D28D9', labels: true, fmt: '0' },
      ],
      anchor: place(15),
      legend: '',
    });
  if (R.__pl)
    R.chart({
      type: 'col',
      title: 'Pliche (mm)',
      cats: R.rng(R.__pl[0], 0, R.__pl[1], 0),
      series: [{ name: 'mm', vals: R.rng(R.__pl[0], 1, R.__pl[1], 1), color: C_FAT, labels: true, fmt: '0.0' }],
      anchor: place(13),
      legend: '',
    });
  if (trend.length) {
    R.chart({
      type: 'line',
      title: 'Peso (kg) nel tempo',
      cats: dates,
      series: [
        {
          name: 'Peso',
          vals: wsMi.rng(mrow.peso, 2, mrow.peso, 1 + rows.length),
          color: TEAL,
          labels: true,
          fmt: '0.0',
        },
      ],
      anchor: place(13),
      legend: '',
    });
    if (mrow.grasso != null && rows.some((x) => val(x, 'grasso') != null))
      R.chart({
        type: 'line',
        title: 'Massa grassa (%) nel tempo',
        cats: dates,
        series: [
          {
            name: 'Grasso %',
            vals: wsMi.rng(mrow.grasso, 2, mrow.grasso, 1 + rows.length),
            color: C_FAT,
            labels: true,
            fmt: '0.0',
          },
        ],
        anchor: place(13),
        legend: '',
      });
  }

  // =================================================================== ANAMNESI
  const A = wsAn;
  A.set(0, 0, `Anamnesi — ${name || 'paziente'}`, S.title);
  A.merge(0, 0, 0, 1);
  A.height(0, 26);
  let ar = 2;
  const sec = (t) => {
    section(A, ar++, t, 1);
  };
  for (const sc of anamSections({ a, sex, age, height, kg, internal: true })) {
    sec(sc.t);
    for (const [k, t] of sc.rows) {
      A.set(ar, 0, k, S.labB);
      A.set(ar, 1, t, S.txt);
      ar++;
    }
  }

  // =================================================================== FABBISOGNO (formule vive)
  const F = wsFa;
  F.set(0, 0, 'Fabbisogno energetico', S.title);
  F.merge(0, 0, 0, 5);
  F.set(
    1,
    0,
    'Le celle gialle si possono cambiare: il resto si ricalcola. Formule del foglio del professionista (media di Harris-Benedict e Mifflin).',
    S.sub,
  );
  F.merge(1, 0, 1, 5);
  const e = normEnergy(a.en);
  const nn = (x) => {
    const n = parseNum(x);
    return n != null && n > 0 ? n : 0;
  };
  const inp = (row, label, v, st = S.inp) => {
    F.set(row, 0, label, S.lab);
    F.set(row, 1, v, st);
  };
  section(F, 3, 'Dati', 5);
  inp(4, 'Sesso (M / F)', sex || '', S.inpTxt);
  inp(5, 'Età (anni)', age ?? '');
  inp(6, 'Altezza (cm)', height ?? '');
  inp(7, 'Peso (kg)', kg == null ? '' : r1(kg));
  inp(8, 'Peso da perdere al mese (kg)', nn(e.loss) || '');
  inp(9, 'Peso da prendere al mese (kg)', nn(e.gain) || '');
  inp(10, 'Passi al giorno', nn(e.steps) || '');
  inp(11, 'Km a piedi al giorno', nn(e.km) || '');
  inp(12, 'Minuti di cammino al giorno', nn(e.walk) || '');
  inp(13, 'Proteine (g per kg)', nn(e.prot) || '');
  inp(14, 'Grassi (% delle kcal)', nn(e.fat) || K.fatDefault);
  section(F, 16, 'Metabolismo e movimento', 5);
  const L = (row, label, f2, v, st = S.n0) => {
    F.set(row, 0, label, S.lab);
    F.set(row, 1, f2 ? { f: f2, v: v == null ? null : v } : v == null ? '' : v, st);
  };
  L(
    17,
    'Harris-Benedict (kcal)',
    'IF(B5="F",655.095+9.563*B8+1.8496*B7-4.6756*B6,66.473+13.7516*B8+5.0033*B7-6.755*B6)',
    en.ok ? en.bmr.hb : null,
  );
  L(18, 'Mifflin (kcal)', 'IF(B5="F",-161,5)+10*B8+6.25*B7-5*B6', en.ok ? en.bmr.mif : null);
  L(19, 'Metabolismo basale (media, kcal)', '(B18+B19)/2', en.ok ? en.bmr.avg : null, S.n0b);
  L(20, 'Quota TEF/NEAT (10 % del basale)', `B20*${K.tef}`, en.ok ? en.tef : null);
  L(21, 'Cammino (kcal al giorno)', `B11*${K.stepKcal}+B12*${K.kmKcal}+B13*${K.minKcal}`, en.ok ? en.walk.total : null);
  section(F, 23, 'Sport', 5);
  F.row(
    24,
    0,
    ['Attività', 'MET', 'Ore a seduta', 'Sedute a settimana', 'kcal a settimana', ''],
    [S.thL, S.th, S.th, S.th, S.th, S.th],
  );
  const sp = [
    ...SPORTS.map((s) => ({ ...s, ...(e.sport[s.id] || {}) })),
    ...e.extra.map((x) => ({ label: x.n || 'Altra attività', met: nn(x.met), h: x.h, f: x.f })),
  ];
  let sr = 25;
  const used = sp.filter((s) => nn(s.h) || nn(s.f));
  const listed = [
    ...SPORTS.map((s) => ({ ...s, ...(e.sport[s.id] || {}) })).filter((s) => nn(s.h) || nn(s.f)),
    ...sp.filter((s) => !s.id),
  ];
  const toShow = listed.length ? listed : SPORTS.slice(0, 4).map((s) => ({ ...s }));
  const s0 = sr;
  for (const s of toShow) {
    F.set(sr, 0, s.label, S.lab);
    F.set(sr, 1, s.met, S.inp);
    F.set(sr, 2, nn(s.h) || '', S.inp);
    F.set(sr, 3, nn(s.f) || '', S.inp);
    F.set(sr, 4, { f: `B${sr + 1}*$B$8*C${sr + 1}*D${sr + 1}`, v: en.ok ? s.met * kg * nn(s.h) * nn(s.f) : 0 }, S.n0);
    sr++;
  }
  void used;
  F.set(sr, 0, 'Totale sport (kcal al giorno)', S.labB);
  F.set(sr, 4, { f: `SUM(E${s0 + 1}:E${sr})/7`, v: en.ok ? en.sportDay : null }, S.n0b);
  const sportCell = `E${sr + 1}`;
  sr += 2;
  section(F, sr++, 'Fabbisogno', 5);
  const base = sr;
  L(base, 'Mantenimento (kcal al giorno)', `B20+B21+B22+${sportCell}`, en.ok ? en.maintenance : null, S.n0b);
  L(base + 1, 'Differenza per l’obiettivo (kcal al giorno)', `(B10-B9)*${K.kcalKg}/${K.days}`, en.goal);
  L(base + 2, 'Fabbisogno obiettivo (kcal al giorno)', `B${base + 1}+B${base + 2}`, en.ok ? en.target : null, S.n0b);
  const T = `B${base + 3}`;
  section(F, base + 4, 'Macronutrienti (proposta)', 5);
  F.row(base + 5, 0, ['Macro', 'g', 'kcal', '% kcal', '', ''], [S.thL, S.th, S.th, S.th, S.th, S.th]);
  const mg = base + 6;
  const prot = en.prot && en.prot.g != null;
  F.set(mg, 0, 'Proteine', S.lab);
  F.set(mg, 1, { f: `B14*B8`, v: prot ? en.prot.g : null }, S.n0);
  F.set(mg, 2, { f: `B${mg + 1}*${K.kcalP}`, v: prot ? en.prot.kcal : null }, S.n0);
  F.set(mg, 3, { f: `C${mg + 1}/${T}*100`, v: prot ? en.prot.pct : null }, S.p1);
  F.set(mg + 1, 0, 'Carboidrati', S.lab);
  F.set(mg + 1, 1, { f: `C${mg + 2}/${K.kcalC}`, v: prot ? en.carb.g : null }, S.n0);
  F.set(mg + 1, 2, { f: `${T}-C${mg + 1}-C${mg + 3}`, v: prot ? en.carb.kcal : null }, S.n0);
  F.set(mg + 1, 3, { f: `C${mg + 2}/${T}*100`, v: prot ? en.carb.pct : null }, S.p1);
  F.set(mg + 2, 0, 'Grassi', S.lab);
  F.set(mg + 2, 1, { f: `C${mg + 3}/${K.kcalF}`, v: prot ? en.fat.g : null }, S.n0);
  F.set(mg + 2, 2, { f: `${T}*B15/100`, v: prot ? en.fat.kcal : null }, S.n0);
  F.set(mg + 2, 3, { f: `C${mg + 3}/${T}*100`, v: prot ? (en.fat.kcal / en.target) * 100 : null }, S.p1);
  F.set(mg + 3, 0, 'Carboidrati semplici (20 % dei carboidrati, g)', S.lab);
  F.set(mg + 3, 1, { f: `B${mg + 2}*${K.carbSimple}`, v: prot ? en.carb.simple : null }, S.n0);
  F.set(mg + 4, 0, 'Acqua (litri al giorno)', S.lab);
  F.set(
    mg + 4,
    1,
    {
      f: `TEXT(B8*${K.waterLo}/1000,"0.0")&" – "&TEXT(B8*${K.waterHi}/1000,"0.0")`,
      v: en.ok ? `${en.water.lo.toFixed(1)} – ${en.water.hi.toFixed(1)}` : '',
    },
    S.txt,
  );
  F.set(mg + 5, 0, 'Leucina per pasto (g)', S.lab);
  F.set(mg + 5, 1, { f: `B8*${K.leucine}`, v: en.ok ? en.leucine : null }, S.n1);
  if (!en.ok) {
    F.set(base + 8 + 6, 0, `Per il calcolo mancano: ${en.missing.join(', ')}.`, S.warn);
    F.merge(base + 14, 0, base + 14, 5);
  }
  en.warn.forEach((w, i) => {
    F.set(base + 15 + i, 0, '⚠ ' + w.text, S.warn);
    F.merge(base + 15 + i, 0, base + 15 + i, 5);
    F.height(base + 15 + i, 30);
  });
  F.chart({
    type: 'doughnut',
    title: 'Macronutrienti',
    cats: F.rng(mg, 0, mg + 2, 0),
    series: [{ name: '% kcal', vals: F.rng(mg, 3, mg + 2, 3), colors: [C_P, C_C, C_F], labels: true, fmt: '0%' }],
    anchor: { r: 3, c: 7, rr: 20, cc: 14 },
    legend: 'r',
  });

  // =================================================================== ESAMI
  const E = wsEs;
  section(E, 0, 'Esami del sangue', 2 + nCol);
  E.row(
    1,
    0,
    ['Esame', 'Unità', 'Riferimento', ...Array.from({ length: nCol }, (_, i) => (rows[i] ? dmy(rows[i].d) : ''))],
    [S.thL, S.th, S.th, ...Array(nCol).fill(S.th)],
  );
  let er = 2;
  for (const mt of metricsOfGroup(m, 'lab')) {
    const ref = labRef(m, mt.id, sex);
    E.set(er, 0, mt.label, S.lab);
    E.set(er, 1, mt.unit, S.txt);
    E.set(er, 2, labRefText(m, mt.id, sex).replace('–', ' – '), S.txt);
    for (let i = 0; i < nCol; i++) {
      const v = rows[i] ? val(rows[i], mt.id) : null;
      const out = ref && v != null && ((ref[0] != null && v < ref[0]) || (ref[1] != null && v > ref[1]));
      E.set(er, 3 + i, v == null ? '' : Number(v.toFixed(mt.dec + 1)), out ? badFmt(mt.dec) : nfmt(mt.dec));
    }
    er++;
  }
  E.set(
    er + 1,
    0,
    'In rosso i valori fuori dall’intervallo di riferimento (quello del laboratorio, se lo hai indicato nella cartella del paziente). Il programma non interpreta gli esami.',
    S.note,
  );
  E.merge(er + 1, 0, er + 1, 2 + nCol);
  E.height(er + 1, 30);
  E.freeze(2, 3);

  // =================================================================== CONTROLLI
  const C = wsCo;
  section(C, 0, 'Colloqui di controllo', nCol);
  C.row(
    1,
    0,
    ['', ...Array.from({ length: nCol }, (_, i) => (rows[i] ? dmy(rows[i].d) : ''))],
    [S.thL, ...Array(nCol).fill(S.th)],
  );
  const wb3 = QUESTIONS.filter((q) => q.short);
  let cr2 = 2;
  const wellStart = cr2;
  for (const q of wb3) {
    C.set(cr2, 0, `${q.short} (1–10)`, S.lab);
    for (let i = 0; i < nCol; i++) {
      const v = rows[i] ? answerNum(q, cleanQ(rows[i].q)[q.id]) : null;
      C.set(cr2, 1 + i, v == null ? '' : v, S.n0);
    }
    cr2++;
  }
  const wellEnd = cr2 - 1;
  cr2++;
  for (const sec2 of CHECKUP) {
    section(C, cr2++, sec2.title, nCol);
    for (const q of sec2.q) {
      C.set(cr2, 0, q.l, S.lab);
      for (let i = 0; i < nCol; i++) C.set(cr2, 1 + i, rows[i] ? answerText(q, cleanQ(rows[i].q)[q.id]) : '', S.txt);
      cr2++;
    }
  }
  C.freeze(2, 1);
  if (rows.length >= 2 && wb3.length) {
    const hasAny = rows.some((x) => wb3.some((q) => answerNum(q, cleanQ(x.q)[q.id]) != null));
    if (hasAny)
      C.chart({
        type: 'line',
        title: 'Benessere nel tempo (1–10)',
        cats: C.rng(1, 1, 1, rows.length),
        series: wb3.map((q, i) => ({
          name: q.short,
          vals: C.rng(wellStart + i, 1, wellStart + i, rows.length),
          color: ['0F766E', '6D28D9', 'B45309'][i % 3],
          labels: false,
        })),
        anchor: { r: cr2 + 1, c: 0, rr: cr2 + 16, cc: 4 },
        axis: { min: 0, max: 10, unit: 1 },
        legend: 'b',
      });
  }
  void wellEnd;

  // =================================================================== RIFERIMENTI
  const Rf = wsRf;
  Rf.set(0, 0, 'Come sono calcolati i numeri', S.title);
  Rf.merge(0, 0, 0, 1);
  const notes = [
    ['Metabolismo basale', 'Media di Harris-Benedict e Mifflin-St Jeor.'],
    ['Quota TEF/NEAT', '10 % del metabolismo basale (come nel foglio).'],
    [
      'Cammino',
      '0,045 kcal per passo, 60 kcal per km, 6 kcal per minuto. Passi, km e minuti sono modi diversi di dire la stessa cosa: se li compili tutti le kcal si sommano.',
    ],
    ['Sport', 'MET × peso (kg) × ore × sedute a settimana, diviso 7. I MET sono quelli del foglio.'],
    ['Obiettivo', '(kg da prendere − kg da perdere) × 7000 kcal ÷ 30 giorni, sommato al mantenimento.'],
    [
      'Proteine, grassi, carboidrati',
      'Proteine = g/kg × peso. Grassi = % delle kcal (30 % se non indicato). Carboidrati = il resto. È una proposta: il foglio calcola solo i grammi di proteine. L’ultima parola è del professionista.',
    ],
    ['Acqua e leucina', 'Acqua 30–40 ml per kg al giorno. Leucina 0,045 g per kg a pasto.'],
    [
      'Massa grassa',
      'Quella ufficiale è il valore misurato («Massa grassa»). Le stime sono di supporto: RFM (dalla vita e dall’altezza), circonferenze, 3 e 7 pliche Jackson-Pollock con formula di Siri. Con sovrappeso, somma pliche oltre 120 mm, età oltre 65 anni o pliche molto asimmetriche la formula a 7 pliche è poco affidabile.',
    ],
    ['Massa grassa: intervalli', 'Uomo 12–24 %, donna 14–35 % (zona di riferimento del foglio, non una diagnosi).'],
    ['BMI e peso', 'Intervallo di peso per BMI 18,5–24,9; il limite alto del grafico è BMI 40.'],
    [
      'Rapporto vita/fianchi',
      'Uomo: sotto 0,90 ginoide, fino a 1,0 armonica, sopra androide. Donna: sotto 0,78 ginoide, fino a 0,85 armonica, sopra androide.',
    ],
    [
      'Volumi',
      'Circonferenza attesa = coefficiente × altezza, con i coefficienti del foglio per sesso. Lo scostamento è in %.',
    ],
    [
      'Forza di presa',
      a.born && sex ? `Valori attesi per età: ${(gripRef(sex, age) || {}).text || 'n.d.'}.` : 'Servono sesso ed età.',
    ],
    [
      'Limiti',
      'Il programma propone, il professionista decide. Le stime sono indicative. I dati qui dentro sono dati sulla salute: conservali e condividili solo con la persona interessata.',
    ],
  ];
  notes.forEach(([k, v], i) => {
    Rf.set(2 + i, 0, k, S.labB);
    Rf.set(2 + i, 1, v, S.txt);
    Rf.height(2 + i, v.length > 110 ? 45 : v.length > 60 ? 30 : 18);
  });

  return wb.build();
}
