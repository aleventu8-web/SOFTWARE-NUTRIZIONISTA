// Allenamento: le schede del programma (Scheda 1, Scheda 2… e lo scarico finale), ognuna con un nome facoltativo,
// una durata (settimane o mesi) e le sue date, calcolate dall'inizio del programma. Funzioni pure: niente DOM, si provano in Node.
// Le usano la parte allenamento (schede-allenamento/src/engine.js e le schermate) e il guscio (cartella del paziente).
//
// Nei dati le schede restano le «settimane» di prima: chiavi '1', '2'… e 'D' (scarico) in block.over, block.weekNote,
// plan.weekNotes, plan.base e plan.log, così niente di già salvato va perso. Cambia solo come si chiamano e quanto durano:
//   plan.phases = { [chiave]: { name?: 'Fase di forza', dur?: { n: 8, u: 'w' | 'm' } } }   (vuoto = valori di partenza)
//   plan.params.dur = durata di partenza delle schede (di serie 4 settimane), plan.params.deloadDur = dello scarico (1 settimana)
//   plan.start = inizio del programma (AAAA-MM-GG); se manca vale plan.date
//   plan.params.split = 'settimane' per chi programma settimana per settimana: «Settimana 1, 2…», ognuna di 1 settimana
//   (di serie 'schede': «Scheda 1, 2…», ognuna con la sua durata)

export const DEF_DUR = { n: 4, u: 'w' };
export const DEF_DELOAD_DUR = { n: 1, u: 'w' };
export const MAX_PHASES = 24;
const UNIT = { w: ['settimana', 'settimane'], m: ['mese', 'mesi'] };
const MAXN = { w: 104, m: 24 };

// le chiavi delle schede in ordine: '1'…'N' e, se c'è, 'D'
export function phaseKeys(params) {
  const a = [];
  const n = Math.max(1, Math.min(MAX_PHASES, Math.round(Number(params && params.weeks) || 1)));
  for (let i = 1; i <= n; i++) a.push(String(i));
  if (params && params.deload) a.push('D');
  return a;
}

// durata valida o quella di partenza
export function normDur(d, def = DEF_DUR) {
  if (!d || typeof d !== 'object' || !UNIT[d.u]) return { ...def };
  const n = Math.round(Number(d.n));
  if (!Number.isFinite(n) || n < 1) return { ...def };
  return { n: Math.min(MAXN[d.u], n), u: d.u };
}
export const fmtPhaseDur = (d) => (d ? `${d.n} ${UNIT[d.u][d.n === 1 ? 0 : 1]}` : '');
// settimane (arrotondate) di una durata: 2 mesi ≈ 9 settimane
export const durWeeks = (d) => (d.u === 'm' ? Math.max(1, Math.round((d.n * 52) / 12)) : d.n);
export const sameDur = (a, b) => !!a && !!b && a.n === b.n && a.u === b.u;

// ---------- date (AAAA-MM-GG, senza fusi orari) ----------
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIso = (d) => typeof d === 'string' && ISO.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00Z'));
const toIso = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (iso, n) => toIso(Date.parse(iso + 'T12:00:00Z') + n * 86400000);
export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const mi = m - 1 + n;
  const yy = y + Math.floor(mi / 12);
  const mm = ((mi % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
// giorno in cui comincia la scheda successiva
export const afterDur = (iso, d) => (d.u === 'm' ? addMonths(iso, d.n) : addDays(iso, d.n * 7));
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export const fmtDay = (iso, year = true) =>
  isIso(iso) ? `${+iso.slice(8, 10)} ${MESI[+iso.slice(5, 7) - 1]}${year ? ' ' + iso.slice(0, 4) : ''}` : '';
// «1 dic 2026 – 25 gen 2027», senza ripetere l'anno se è lo stesso
export function fmtSpan(a, b) {
  if (!isIso(a) || !isIso(b)) return '';
  return a.slice(0, 4) === b.slice(0, 4) ? `${fmtDay(a, false)} – ${fmtDay(b)}` : `${fmtDay(a)} – ${fmtDay(b)}`;
}

export const startOf = (plan) => (plan && isIso(plan.start) ? plan.start : plan && isIso(plan.date) ? plan.date : '');

// programma «settimana per settimana»: ogni scheda è una settimana
export const isWeekly = (params) => !!params && params.split === 'settimane';
// come si chiama una scheda in generale: «scheda» o «settimana» (per i testi dell'interfaccia)
export const phaseWord = (params, plural = false) =>
  isWeekly(params) ? (plural ? 'settimane' : 'settimana') : plural ? 'schede' : 'scheda';

// ---------- una scheda ----------
// { w, name, label, short, dur, own (durata scritta per questa scheda), deload, n }
export function phaseOf(plan, w) {
  const p = (plan && plan.params) || {};
  const own = (plan && plan.phases && plan.phases[w]) || {};
  const deload = w === 'D';
  const name = typeof own.name === 'string' ? own.name.trim() : '';
  const weekly = isWeekly(p);
  const def = weekly ? { n: 1, u: 'w' } : deload ? normDur(p.deloadDur, DEF_DELOAD_DUR) : normDur(p.dur, DEF_DUR);
  const dur = own.dur && !weekly ? normDur(own.dur, def) : def;
  return {
    w,
    deload,
    n: deload ? null : Number(w),
    name,
    label: name || (deload ? 'Scarico' : `${weekly ? 'Settimana' : 'Scheda'} ${w}`),
    short: deload ? 'Scarico' : `S${w}`,
    dur,
    own: !!own.dur && !weekly,
  };
}

// nome della scheda dentro una frase: «scheda 2», «scarico», ma i nomi scelti restano come sono («Fase di forza»)
export const phaseInText = (ph) => (ph.name ? ph.name : `${ph.label.charAt(0).toLowerCase()}${ph.label.slice(1)}`);
// voce di menu per una scheda sola: «Solo scheda 2», «Solo scarico», «Solo «Fase di forza»»
export const onlyText = (ph) => (ph.name ? `Solo «${ph.name}»` : `Solo ${phaseInText(ph)}`);

// tutte le schede con le date (se il programma ha un inizio): start = primo giorno, end = ultimo giorno
export function phaseList(plan) {
  let at = startOf(plan);
  return phaseKeys(plan && plan.params).map((w) => {
    const ph = phaseOf(plan, w);
    if (!at) return { ...ph, start: '', end: '' };
    const next = afterDur(at, ph.dur);
    const out = { ...ph, start: at, end: addDays(next, -1) };
    at = next;
    return out;
  });
}

// riassunto del programma: «6 schede + scarico · circa 25 settimane · 1 dic 2026 – 24 mag 2027»
export function programSummary(plan) {
  const list = phaseList(plan);
  const n = list.filter((x) => !x.deload).length;
  const dl = list.some((x) => x.deload);
  const weeks = list.reduce((a, x) => a + durWeeks(x.dur), 0);
  const allW = list.every((x) => x.dur.u === 'w');
  const first = list[0];
  const last = list[list.length - 1];
  const weekly = isWeekly(plan && plan.params);
  const bits = weekly
    ? [`${n === 1 ? '1 settimana' : n + ' settimane'}${dl ? ' + scarico' : ''}`]
    : [
        `${n === 1 ? '1 scheda' : n + ' schede'}${dl ? ' + scarico' : ''}`,
        `${allW ? '' : 'circa '}${weeks === 1 ? '1 settimana' : weeks + ' settimane'}`,
      ];
  if (first && first.start) bits.push(fmtSpan(first.start, last.end));
  return {
    n,
    deload: dl,
    weeks,
    start: first ? first.start : '',
    end: last ? last.end : '',
    text: bits.join(' · '),
    list,
  };
}

// la scheda in corso in un giorno (per «in corso» nell'elenco), '' se il programma non è cominciato o è finito
export function phaseAt(plan, today) {
  if (!isIso(today)) return '';
  const x = phaseList(plan).find((ph) => ph.start && ph.start <= today && today <= ph.end);
  return x ? x.w : '';
}

// pezzo del nome del file: « - SCHEDA 1», « - SCARICO», o il nome scelto in maiuscolo
export function phaseFileSuffix(plan, w) {
  if (!w || w === 'all') return '';
  const ph = phaseOf(plan, w);
  return (
    ' - ' +
    ph.label
      .toUpperCase()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

// ---------- settimane dentro una scheda (per il registro carichi) ----------
// la prima settimana usa la chiave della scheda ('3'), le altre '3.2', '3.3'…: così i carichi segnati prima restano nella settimana 1
export const logKey = (w, k) => (!k || k <= 1 ? String(w) : `${w}.${k}`);
export const logWeeks = (plan, w) => Math.min(60, durWeeks(phaseOf(plan, w).dur));
export const logKeyParts = (key) => {
  const [w, k] = String(key).split('.');
  return { w, k: k ? Number(k) || 1 : 1 };
};

// ---------- modifiche (le usa il reducer di engine.js; lavorano su una copia) ----------
// nome e durata di una scheda; patch.dur = null torna alla durata di partenza
export function setPhase(p, w, patch) {
  const cur = { ...((p.phases && p.phases[w]) || {}) };
  if ('name' in patch) {
    const nm = String(patch.name || '')
      .trim()
      .slice(0, 60);
    if (nm) cur.name = nm;
    else delete cur.name;
  }
  if ('dur' in patch) {
    if (patch.dur) cur.dur = normDur(patch.dur);
    else delete cur.dur;
  }
  p.phases = { ...(p.phases || {}) };
  if (Object.keys(cur).length) p.phases[w] = cur;
  else delete p.phases[w];
  if (!Object.keys(p.phases).length) delete p.phases;
  return p;
}

// una scheda in più in fondo (prima dello scarico), con la stessa durata dell'ultima
export function addPhase(p) {
  const n = Math.max(1, Number(p.params.weeks) || 1);
  if (n >= MAX_PHASES) return p;
  const last = phaseOf(p, String(n));
  p.params = { ...p.params, weeks: n + 1 };
  if (last.own) setPhase(p, String(n + 1), { dur: last.dur });
  return p;
}

// toglie l'ultima scheda (mai la sola rimasta) con tutto ciò che la riguardava: eccezioni, note, carichi, specializzazioni
export function removeLastPhase(p) {
  const n = Math.max(1, Number(p.params.weeks) || 1);
  if (n <= 1) return p;
  const w = String(n);
  const strip = (o) => {
    if (!o) return;
    if (o.over) delete o.over[w];
    if (o.weekNote) delete o.weekNote[w];
  };
  for (const s of p.sessions || [])
    for (const b of s.blocks || []) {
      strip(b);
      if (b.items) b.items.forEach(strip);
    }
  if (p.weekNotes) delete p.weekNotes[w];
  if (p.phases) {
    delete p.phases[w];
    if (!Object.keys(p.phases).length) delete p.phases;
  }
  if (p.sent) {
    delete p.sent[w];
    if (!Object.keys(p.sent).length) delete p.sent;
  }
  if (p.base && p.base.w) delete p.base.w[w];
  if (p.log && p.log.s) for (const k of Object.keys(p.log.s)) if (logKeyParts(k).w === w) delete p.log.s[k];
  p.params = { ...p.params, weeks: n - 1, spec: (p.params.spec || []).filter((r) => r.week !== n) };
  if (p.clientView && p.clientView.weeks === w) p.clientView = { ...p.clientView, weeks: 'all' };
  return p;
}

// la scheda ha dati che si perderebbero togliendola? (per chiedere conferma)
export function phaseHasData(p, w) {
  const has = (o) => !!o && ((o.over && o.over[w]) || (o.weekNote && o.weekNote[w]));
  if ((p.sessions || []).some((s) => (s.blocks || []).some((b) => has(b) || (b.items || []).some(has)))) return true;
  if (p.weekNotes && p.weekNotes[w]) return true;
  if (p.log && p.log.s && Object.keys(p.log.s).some((k) => logKeyParts(k).w === w)) return true;
  return false;
}

// ---------- schede consegnate al paziente ----------
// plan.sent = { [chiave]: 'AAAA-MM-GG' }: quando una scheda è stata esportata (PDF di quella scheda, testo per WhatsApp)
// o segnata a mano come inviata. Serve a sapere a che punto è il paziente e da dove ripartire.
export const sentOf = (plan) => (plan && plan.sent && typeof plan.sent === 'object' ? plan.sent : {});

export function setSent(p, w, date) {
  const s = { ...sentOf(p) };
  if (date && isIso(date)) s[w] = date;
  else delete s[w];
  if (Object.keys(s).length) p.sent = s;
  else delete p.sent;
  return p;
}

// a che punto è il programma: l'ultima scheda inviata, quella da cui ripartire (la successiva) e il testo per l'interfaccia.
// Senza schede segnate come inviate la scheda attuale è quella in corso oggi secondo le date, altrimenti la prima.
export function progressOf(plan, today) {
  const keys = phaseKeys(plan && plan.params);
  const sent = sentOf(plan);
  let cur = '';
  for (const k of keys) if (sent[k]) cur = k;
  const byDate = !cur ? phaseAt(plan, today) : '';
  const base = cur || byDate || keys[0];
  const i = keys.indexOf(base);
  const next = i >= 0 && i < keys.length - 1 ? keys[i + 1] : '';
  const lab = (w) => phaseInText(phaseOf(plan, w));
  let text = '';
  if (cur)
    text =
      `${lab(cur).charAt(0).toUpperCase()}${lab(cur).slice(1)} inviata il ${fmtDay(sent[cur])}` +
      (next ? ` · prossima: ${lab(next)}` : ' · programma completato');
  return { last: cur, current: base, next, done: !!cur && !next, text, sent };
}

// «Passa alla prossima scheda»: la scheda da aprire nell'ultimo programma, o '' se è finito (allora si crea un programma nuovo)
export const nextPhaseOf = (plan, today) => progressOf(plan, today).next;
