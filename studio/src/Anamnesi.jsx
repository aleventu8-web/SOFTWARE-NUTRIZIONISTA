// Anamnesi del paziente. Si compila nella cartella, si salva da sola e comanda dieta e schede di allenamento:
// intolleranze, allergie e scelte alimentari diventano vincoli dei piani; le zone con dolore segnalano gli esercizi.
// DATI SANITARI: restano nella cartella del paziente (solo sul dispositivo e nei file di copia che salva l'utente).
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, createContext, useContext } from 'react';
import { Ic, cx } from './ui.jsx';
import {
  DIETS, ALLERGENS, CHOICES, CONDITIONS, STUDIOS, SOURCES, GOALS, ZONES, LIMIT_NOW, LIMIT_PAST, normAnam, constraintsOf, describeDiet, docDrift, labelOf,
} from '../../src/constraints.js';
import { fmtDay, daysAgo, tsOf, smartCase } from './util.js';
import { SMOKE, MENO, SLEEPS, MEALS } from '../../src/constraints.js';
import { SPORTS, EXTRA_SPORTS, harrisBenedict, mifflin, K } from '../../src/energy.js';
import { upsertRow, normMeas, labRef, labRefText, refText, labAlerts, outOfRef, fmtVal, metricsOfGroup } from '../../src/track.js';
import { snapshot, buildAnamSheet, sheetFileName } from '../../src/anamSheet.js';
import { RangeBar, Donut, DevBars, Stack } from './Charts.jsx';

const LEVELS = [['principiante', 'Principiante'], ['intermedio', 'Intermedio'], ['avanzato', 'Avanzato']];
const PLACES = [['palestra', 'Palestra'], ['casa', 'Casa'], ['outdoor', 'All’aperto'], ['misto', 'Misto']];
const SEXES = [['F', 'Donna'], ['M', 'Uomo']];
const PARQ = [['', 'Non compilato'], ['neg', 'Tutte le risposte NO'], ['pos', 'Almeno un SÌ']];
const SEC = [
  ['ana', 'Anagrafica'],
  ['dati', 'Obiettivi'],
  ['alim', 'Alimentazione'],
  ['salute', 'Salute'],
  ['vita', 'Stile di vita'],
  ['esami', 'Esami'],
  ['consensi', 'Consensi'],
  ['alle', 'Allenamento'],
];
// esami più usati nell'anamnesi (gli altri si inseriscono dalla scheda Andamento)
const todayIso = () => new Date().toISOString().slice(0, 10);
const COL = { fat: '#b45309', lean: '#0f766e', p: '#0f766e', c: '#b45309', f: '#6d28d9' };
const REVIEW_DAYS = 365; // oltre un anno: da riverificare con il paziente

const num = (s) => parseFloat(String(s || '').replace(',', '.'));
const ageOf = (iso) => {
  const t = tsOf(iso);
  if (!t) return null;
  const d = new Date(t);
  const n = new Date();
  let y = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) y--;
  return y >= 0 && y < 120 ? y : null;
};
const bmiOf = (h, w) => {
  const hh = num(h) / 100;
  const ww = num(w);
  return hh > 0.5 && hh < 2.5 && ww > 20 && ww < 400 ? Math.round((ww / (hh * hh)) * 10) / 10 : null;
};

// casella da spuntare con titolo e, se serve, una riga di spiegazione
const Pick = ({ on, onClick, label, hint, dk }) => (
  <button type="button" role="checkbox" aria-checked={!!on} className={cx('pick', on && 'on')} onClick={onClick} data-pk={dk}>
    <span className="pk-box">{on ? <Ic n="check" s={12} /> : null}</span>
    <span className="pk-t">
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </span>
  </button>
);
// scelta a pillola (una sola, o più d'una)
const Pill = ({ on, onClick, children, dk }) => (
  <button type="button" role="checkbox" aria-checked={!!on} className={cx('pill', on && 'on')} onClick={onClick} data-pk={dk}>
    {children}
  </button>
);
// sezioni comprimibili: tutte tranne «Dati e obiettivi»; lo stato (aperta/chiusa) si ricorda
const FoldCtx = createContext(null);
const Sec = ({ id, icon, title, sub, children }) => {
  const f = useContext(FoldCtx);
  const fold = !!f;
  const open = !fold || !!f.open[id];
  return (
    <section className={cx('card an-sec', fold && 'foldable', fold && !open && 'closed')} id={'an-' + id} data-an={id}>
      <h2>
        {fold ? (
          <button type="button" className="sec-t" aria-expanded={open} onClick={() => f.toggle(id)} data-sec-toggle={id}>
            <Ic n={icon} s={17} /> <span>{title}</span>
            {!open && f.sums[id] ? <small className="sec-sum">{f.sums[id]}</small> : null}
            <span className="sec-chev" aria-hidden="true"><Ic n="chevron" s={16} /></span>
          </button>
        ) : (
          <>
            <Ic n={icon} s={17} /> {title}
          </>
        )}
      </h2>
      <div className="sec-b" hidden={!open}>
        {sub && <p className="hint an-sub">{sub}</p>}
        {children}
      </div>
    </section>
  );
};

const focusNext = (el) => {
  const all = [...document.querySelectorAll('.anam input:not([type=checkbox]):not([type=hidden]):not(.ms-add), .anam textarea, .anam select')].filter((x) => x.offsetParent !== null && !x.disabled);
  const k = all.indexOf(el);
  if (k >= 0 && all[k + 1]) all[k + 1].focus();
};
// campo di testo che si allunga con quello che scrivi; Invio passa al campo successivo (nei campi lunghi, Maiusc+Invio va a capo)
function Grow({ multi, rows = 1, onChange, className = 'inp', ...r }) {
  const ref = useRef(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  };
  useLayoutEffect(fit, [r.value]);
  useEffect(() => {
    const on = () => fit();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cx(className, 'grow')}
      onChange={onChange}
      onKeyDown={(e) => {
        if (!multi && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); focusNext(e.currentTarget); }
      }}
      {...r}
    />
  );
}
// elenco a tendina con ricerca: si scrive subito, l'elenco si restringe (senza badare ad accenti e maiuscole), Invio sceglie la prima voce
// oppure, dove è consentito, aggiunge quello che hai scritto. Una sola scelta (si toglie con la ×) o più scelte.
const fmt0 = (n) => Math.round(n).toLocaleString('it-IT');
const fmt1 = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// elenco unico degli sport: quelli con MET pronto e le altre attività
const ALL_SPORTS = [...SPORTS, ...EXTRA_SPORTS];

function Drop({ items, value, onPick, dk, label, empty = 'Scrivi per cercare…', multi, others = [], onAddOther, onDropOther, hideChips }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const ref = useRef(null);
  const inp = useRef(null);
  const close = () => { setOpen(false); setQ(''); setHi(0); };
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const vals = multi ? value : value === '' || value == null ? [] : [value];
  const sel = items.filter((d) => vals.includes(d.id));
  const toks = nrm(q).split(/\s+/).filter(Boolean);
  const shown = (d) => !toks.length || toks.every((t) => nrm(d.label).includes(t));
  const vis = items.filter(shown);
  const typed = q.trim();
  const canAdd = !!onAddOther && typed.length > 0 && !others.some((x) => nrm(x) === nrm(typed)) && !items.some((d) => nrm(d.label) === nrm(typed));
  const rowsN = vis.length + (canAdd ? 1 : 0);
  const choose = (k) => {
    if (k < vis.length) {
      onPick(vis[k].id);
      if (multi) { setQ(''); setHi(0); } else close();
    } else if (canAdd) {
      onAddOther(typed.slice(0, 60));
      setQ(''); setHi(0);
    }
    if (inp.current) inp.current.focus();
  };
  return (
    <div className={cx('ms', open && 'open')} ref={ref} data-ms={dk}>
      <div className="ms-b" onClick={() => { setOpen(true); if (inp.current) inp.current.focus(); }}>
        <span className="ms-v">
          {!hideChips && sel.map((d) => (
            <i key={d.id} className="ms-c">{d.label}<button type="button" className="ms-x" aria-label={'Togli ' + d.label} onClick={(e) => { e.stopPropagation(); onPick(d.id); }}>×</button></i>
          ))}
          {others.map((t) => (
            <i key={'x' + t} className="ms-c other">{t}<button type="button" className="ms-x" aria-label={'Togli ' + t} onClick={(e) => { e.stopPropagation(); onDropOther && onDropOther(t); }}>×</button></i>
          ))}
          <input
            ref={inp}
            className="ms-in"
            value={q}
            aria-label={label}
            role="combobox"
            aria-expanded={open}
            placeholder={!hideChips && (sel.length || others.length) ? '' : empty}
            data-ms-open={dk}
            data-ms-add={dk}
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, Math.max(0, rowsN - 1))); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
              else if (e.key === 'Enter') {
                e.preventDefault(); e.stopPropagation();
                if (open && rowsN > 0 && typed) choose(Math.min(hi, rowsN - 1));
                else if (open && rowsN > 0 && hi > 0) choose(Math.min(hi, rowsN - 1));
                else focusNext(e.currentTarget);
              }
              else if (e.key === 'Escape') { e.stopPropagation(); close(); }
              else if (e.key === 'Backspace' && !q) {
                if (others.length && onDropOther) onDropOther(others[others.length - 1]);
                else if (sel.length) onPick(sel[sel.length - 1].id);
              }
            }}
          />
        </span>
        <button type="button" className="ms-chev" tabIndex={-1} aria-label="Apri l’elenco" onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}><Ic n="chevron" s={15} /></button>
      </div>
      <div className="ms-pop" hidden={!open} role="listbox" aria-label={label}>
        {vis.length === 0 && !canAdd && <p className="ms-none">Nessun risultato</p>}
        {items.map((d) => {
          const k = vis.indexOf(d);
          return (
            <div key={d.id} hidden={k < 0} className={cx('ms-row', k === hi && 'hi')} onMouseEnter={() => k >= 0 && setHi(k)}>
              <Pick on={vals.includes(d.id)} onClick={() => choose(k)} label={d.label} hint={d.hint} dk={dk + ':' + d.id} />
            </div>
          );
        })}
        {canAdd && (
          <button type="button" className={cx('ms-addrow', hi === vis.length && 'hi')} onClick={() => choose(vis.length)} onMouseEnter={() => setHi(vis.length)} data-ms-addrow={dk}>
            <Ic n="plus" s={13} /> Aggiungi «{typed}»
          </button>
        )}
      </div>
    </div>
  );
}
const Fld = ({ label, hint, children }) => (
  <label className="fld">
    <span>
      {label} {hint && <small>{hint}</small>}
    </span>
    {children}
  </label>
);

// «chip» con i vincoli del paziente (intestazione della cartella)
export function ConsChips({ cons, labs = [], onClick }) {
  const fromCons = cons && cons.checked ? cons.items : [];
  if (!fromCons.length && !labs.length) return null;
  const order = { allergy: 0, diet: 1, choice: 2, word: 3, zone: 4, cond: 5, lab: 6 };
  const items = [...fromCons, ...labs.map((l) => ({ kind: 'lab', id: l.id, label: `${l.label} ${l.dir === 'alto' ? '↑' : '↓'} ${fmtVal(l.v, l.dec)} ${l.unit}`, dir: l.dir }))].sort((x, y) => order[x.kind] - order[y.kind]);
  const max = 7;
  return (
    <div className="cchips" data-cons-chips>
      {items.slice(0, max).map((i) => (
        <button type="button" key={i.kind + i.id} className={cx('cchip', i.kind, i.dir)} onClick={onClick} title={i.kind === 'lab' ? 'Esame del sangue fuori intervallo: apri l’anamnesi' : 'Apri l’anamnesi'}>
          {i.label}
        </button>
      ))}
      {items.length > max && (
        <button type="button" className="cchip more" onClick={onClick} title="Apri l’anamnesi">
          +{items.length - max}
        </button>
      )}
    </div>
  );
}

export function Anamnesi({ p, onSave, onNew, onOpenPlan, onBlankPdf, onMeas, onExport, onOpenMeas }) {
  const [a, setA] = useState(() => normAnam(p.anam));
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const [xbusy, setXbusy] = useState(false);
  const [labDate, setLabDate] = useState(todayIso); // data della prossima colonna di esami
  const [labPick, setLabPick] = useState([]); // esami aggiunti dall'elenco, anche se ancora senza valori
  const [openS, setOpenS] = useState(() => { try { return JSON.parse(localStorage.getItem('anam.open') || '{}') || {}; } catch (e) { return {}; } });
  const saveOpen = (o) => { setOpenS(o); try { localStorage.setItem('anam.open', JSON.stringify(o)); } catch (e) { /* nessuna memoria: resta in pagina */ } };
  // voci aggiunte da te (studi, «come ci ha trovato»): restano nell'elenco per tutti i pazienti
  const [mine, setMine] = useState(() => { try { const o = JSON.parse(localStorage.getItem('anam.custom.v1') || '{}') || {}; return { studios: Array.isArray(o.studios) ? o.studios : [], sources: Array.isArray(o.sources) ? o.sources : [] }; } catch (e) { return { studios: [], sources: [] }; } });
  const addMine = (k, t) => {
    const v = String(t).trim().slice(0, 60);
    if (!v) return;
    setMine((m) => {
      if (m[k].some((x) => x.toLowerCase() === v.toLowerCase())) return m;
      const n = { ...m, [k]: [...m[k], v] };
      try { localStorage.setItem('anam.custom.v1', JSON.stringify(n)); } catch (e) { /* resta in pagina */ }
      return n;
    });
  };
  const aRef = useRef(a);
  const dirty = useRef(false);
  const timer = useRef(null);
  const alive = useRef(true);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  const flush = () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    saveRef.current(aRef.current);
    if (alive.current) setSaved(Date.now());
  };
  // ogni modifica si salva da sola dopo una breve pausa; uscendo dalla pagina si salva subito
  const set = (patch) => {
    const next = { ...aRef.current, ...patch, updated: Date.now() };
    aRef.current = next;
    setA(next);
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  };
  useEffect(() => {
    const f = () => flush();
    window.addEventListener('pagehide', f);
    return () => {
      window.removeEventListener('pagehide', f);
      alive.current = false;
      flush();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tog = (k, id) => {
    const cur = aRef.current[k];
    set({ [k]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  };
  // «Senza lattosio» (diete speciali) e «Intolleranza al lattosio» (allergie e intolleranze) vanno insieme: si accendono e si spengono in coppia
  const togLink = (k, id) => {
    if (id !== 'lattosio') return tog(k, id);
    const on = !aRef.current[k].includes(id);
    const put = (list) => (on ? (list.includes(id) ? list : [...list, id]) : list.filter((x) => x !== id));
    set({ diets: put(aRef.current.diets), allergies: put(aRef.current.allergies) });
  };
  const addX = (k, t) => {
    const cur = aRef.current[k] || [];
    if (cur.some((x) => x.toLowerCase() === t.toLowerCase())) return;
    set({ [k]: [...cur, t.slice(0, 60)].slice(0, 12) });
  };
  const dropX = (k, t) => set({ [k]: (aRef.current[k] || []).filter((x) => x !== t) });
  const one = (k, v) => set({ [k]: aRef.current[k] === v ? '' : v });
  const text = (k) => (e) => set({ [k]: e.target.value });
  const setZone = (z, v) => {
    const lim = { ...aRef.current.limits };
    if (v) lim[z] = v;
    else delete lim[z];
    set({ limits: lim });
  };

  const cons = useMemo(() => constraintsOf(a), [a]);
  const labFlags = useMemo(() => labAlerts(normMeas(p.meas), a.sex), [p.meas, a.sex]);
  const snap = useMemo(() => snapshot({ anam: a, meas: p.meas }), [a, p.meas]);
  const { an, en, kg: kgNow, pRow, height: hNow, age: ageNow, sex: sexNow } = snap;
  const setEn = (patch) => set({ en: { ...aRef.current.en, ...patch } });
  const setSport = (id, patch) => {
    const cur = aRef.current.en.sport;
    setEn({ sport: { ...cur, [id]: { ...(cur[id] || { h: '', f: '', met: '' }), ...patch } } });
  };
  const togSport = (id) => {
    const cur = { ...aRef.current.en.sport };
    if (cur[id]) delete cur[id];
    else cur[id] = { h: '', f: '' };
    setEn({ sport: cur });
  };
  const setExtra = (i, patch) => setEn({ extra: aRef.current.en.extra.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  // un solo elenco «Sport»: gli sport con il MET già pronto, tutte le altre attività del Compendium e quelle scritte a mano (voci in `extra`)
  const MAX_EXTRA = 12;
  const pickSport = (id) => {
    if (SPORTS.some((sp) => sp.id === id)) return togSport(id);
    const d = EXTRA_SPORTS.find((z) => z.id === id);
    if (!d) return undefined;
    const cur = aRef.current.en.extra;
    const i = cur.findIndex((x) => x.n === d.label);
    return setEn({ extra: i >= 0 ? cur.filter((_, k) => k !== i) : [...cur, { n: d.label, met: String(d.met).replace('.', ','), h: '', f: '' }].slice(0, MAX_EXTRA) });
  };
  const addCustomSport = (t) => {
    const cur = aRef.current.en.extra;
    if (cur.some((x) => x.n.toLowerCase() === t.toLowerCase())) return;
    setEn({ extra: [...cur, { n: t.slice(0, 40), met: '', h: '', f: '' }].slice(0, MAX_EXTRA) });
  };
  const dropCustomSport = (t) => setEn({ extra: aRef.current.en.extra.filter((x) => x.n !== t) });
  const doExport = async () => {
    if (!onExport || xbusy) return;
    flush();
    setXbusy(true);
    try {
      const bytes = buildAnamSheet({ name: `${p.surname || ''} ${p.first || ''}`.trim(), anam: aRef.current, meas: p.meas });
      await onExport(sheetFileName(`${p.surname || ''} ${p.first || ''}`.trim()), bytes);
    } finally {
      if (alive.current) setXbusy(false);
    }
  };
  // esami: tabella con una colonna per data; ogni valore si salva nel controllo di quella data (insieme alle misure dello stesso giorno)
  const setLab = (id, d, text) => {
    if (!onMeas) return;
    const row = normMeas(p.meas).rows.find((r) => r.d === d);
    const cur = row && row.v[id] != null ? String(row.v[id]).replace('.', ',') : '';
    if (String(text).trim() === cur) return;
    onMeas(upsertRow(p.meas, { d, v: { [id]: text } }));
  };
  // cammino (passi, km o minuti: tre modi di dire la stessa cosa, ne vale uno) e obiettivo di peso (perdere o aumentare)
  const hasN = (x) => num(x) > 0;
  const [walkSel, setWalkSel] = useState(() => (hasN(a.en.steps) ? 'steps' : hasN(a.en.km) ? 'km' : hasN(a.en.walk) ? 'min' : 'steps'));
  const [goalSel, setGoalSel] = useState(() => (hasN(a.en.gain) && !hasN(a.en.loss) ? 'gain' : 'loss'));
  const WALK_F = { steps: 'steps', km: 'km', min: 'walk' };
  const setWalkVal = (v) => setEn({ steps: '', km: '', walk: '', [WALK_F[walkSel]]: v });
  const setWalkUnit = (u) => {
    if (u === walkSel) return;
    const e = aRef.current.en;
    const kcal = (num(e.steps) || 0) * K.stepKcal + (num(e.km) || 0) * K.kmKcal + (num(e.walk) || 0) * K.minKcal; // stesse kcal, altra unità
    const val = u === 'steps' ? kcal / K.stepKcal : u === 'km' ? kcal / K.kmKcal : kcal / K.minKcal;
    const txt = kcal > 0 ? String(u === 'km' ? Math.round(val * 10) / 10 : Math.round(val)).replace('.', ',') : '';
    setWalkSel(u);
    setEn({ steps: '', km: '', walk: '', [WALK_F[u]]: txt });
  };
  const setGoalMode = (m) => {
    if (m === goalSel) return;
    const e = aRef.current.en;
    const v = m === 'gain' ? e.loss || e.gain : e.gain || e.loss;
    setGoalSel(m);
    setEn(m === 'gain' ? { gain: v, loss: '' } : { loss: v, gain: '' });
  };
  const [labCols, setLabCols] = useState([]); // date aggiunte ma ancora senza valori
  const stale = useMemo(() => p.dPlans.filter((pl) => pl.doc && docDrift(pl.doc, cons)), [p.dPlans, cons]);
  const first = p.first || p.surname;
  const age = ageOf(a.born);
  const bmi = bmiOf(hNow, kgNow);
  const old = cons.checked && daysAgo(a.updated) >= REVIEW_DAYS;
  const zonesNow = ZONES.filter((z) => a.limits[z.id] === LIMIT_NOW);
  const zonesPast = ZONES.filter((z) => a.limits[z.id] === LIMIT_PAST);
  const condLabels = [...a.conds.map((c) => labelOf('cond', c)), ...(a.condsX || [])];
  const go = (id) => {
    if (!({ dati: true, ana: true, ...openS })[id]) saveOpen({ ...openS, [id]: true });
    setTimeout(() => {
      const el = document.getElementById('an-' + id);
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };
  const [showTrain, setShowTrainS] = useState(() => { try { return localStorage.getItem('anam.train') !== '0'; } catch (e) { return true; } });
  const setShowTrain = (v) => { setShowTrainS(v); try { localStorage.setItem('anam.train', v ? '1' : '0'); } catch (e) { /* resta in pagina */ } };
  const folds = SEC.map(([id]) => id).filter((id) => id !== 'alle' || showTrain);
  const allOpen = folds.every((id) => ({ dati: true, ana: true, ...openS })[id]);
  const n = (x) => (x ? String(x) : '');
  const nAlim = a.diets.length + a.allergies.length - (a.diets.includes('lattosio') ? 1 : 0) + a.choices.length; // il lattosio compare in due elenchi ma è una scelta sola
  const sums = {
    alim: [nAlim ? `${nAlim} scelte` : '', a.avoid ? 'alimenti da evitare' : ''].filter(Boolean).join(' · '),
    salute: a.conds.length ? `${a.conds.length} ${a.conds.length === 1 ? 'condizione' : 'condizioni'}` : '',
    alle: Object.keys(a.limits).length ? `${Object.keys(a.limits).length} ${Object.keys(a.limits).length === 1 ? 'zona' : 'zone'} con limiti` : n(a.level),
  };
  const fold = { open: { dati: true, ana: true, ...openS }, sums, toggle: (id) => saveOpen({ ...openS, [id]: !({ dati: true, ana: true, ...openS })[id] }) };

  return (
    <FoldCtx.Provider value={fold}>
    <div className="anam" data-anam onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !['checkbox', 'button'].includes(e.target.type) && !e.target.classList.contains('ms-add')) { e.preventDefault(); focusNext(e.target); } }}>
      <div className="an-main">
        <div className={cx('an-status', cons.checked ? 'ok' : 'todo')} role="status" data-anam-status={cons.checked ? 'ok' : 'todo'}>
          <Ic n={cons.checked ? 'check' : 'alert'} s={16} />
          {cons.checked ? (
            <span>
              Salvata automaticamente · aggiornata il {fmtDay(a.updated)}
              {old && <b className="warn"> · da riverificare con il paziente</b>}
            </span>
          ) : (
            <>
              <span>
                <b>Non ancora compilata.</b> Basta indicare quello che serve: intolleranze, allergie e zone con dolore sono ciò che cambia dieta e schede.
              </span>
              <button type="button" className="btn sm" onClick={() => set({})} data-anam-ok>
                Niente da segnalare
              </button>
            </>
          )}
        </div>
        {labFlags.length > 0 && (
          <div className="an-labs" role="status" data-anam-labs>
            <Ic n="alert" s={16} />
            <div>
              <b>Esami del sangue fuori intervallo</b>
              <div className="al-chips">
                {labFlags.map((l) => (
                  <button type="button" key={l.id} className={cx('cchip', 'lab', l.dir)} onClick={() => go('esami')} data-lab-alert={l.id} title={`Intervallo ${refText(l.ref)} ${l.unit} · referto del ${fmtDay(l.d)}`}>
                    {l.label} {l.dir === 'alto' ? '↑' : '↓'} {fmtVal(l.v, l.dec)} {l.unit}
                  </button>
                ))}
              </div>
              <small>Intervalli indicativi per adulti (per sesso dove cambia): il programma non interpreta gli esami, la valutazione resta tua.</small>
            </div>
          </div>
        )}
        <p className="hint an-priv">
          <Ic n="shield" s={13} /> Sono dati sanitari: restano solo su questo dispositivo, nella cartella del paziente e nei file che salvi tu. Non entrano nella libreria,
          non vanno nello spazio del programma e non compaiono nei PDF di dieta e schede. Il PDF dell’anamnesi lo scarichi tu, solo per il paziente.
        </p>

        {onBlankPdf && (
          <div className="an-print" data-anam-blank>
            <button type="button" className="btn sm" onClick={() => { setBusy(true); Promise.resolve(onBlankPdf({ name: `${p.surname || ''} ${p.first || ''}`.trim(), anam: aRef.current, meas: p.meas })).finally(() => alive.current && setBusy(false)); }} disabled={busy} data-anam-blank-btn>
              <Ic n="download" s={14} /> {busy ? 'Preparo il PDF…' : 'Scarica l’anamnesi in PDF'}
            </button>
            <small>Contiene i campi compilati, con l’intestazione del tuo studio. Contiene dati sanitari: consegnalo solo al paziente.</small>
          </div>
        )}

        <nav className="an-nav" aria-label="Sezioni dell’anamnesi">
          {SEC.filter(([id]) => id !== 'alle' || showTrain).map(([id, l]) => (
            <button type="button" key={id} className="link small" onClick={() => go(id)}>
              {l}
            </button>
          ))}
          <button type="button" className="link small" onClick={() => saveOpen(Object.fromEntries(folds.map((id) => [id, !allOpen])))} data-sec-all>
            {allOpen ? 'Comprimi tutto' : 'Espandi tutto'}
          </button>
          <label className="chk small" title="Se non fai anche il personal trainer, nascondi la parte di allenamento (zone con limiti, livello, luogo): resta in fondo e puoi riattivarla quando vuoi">
            <input type="checkbox" checked={showTrain} onChange={(e) => setShowTrain(e.target.checked)} data-train-toggle /> Parte di allenamento
          </label>
        </nav>

        <Sec id="ana" icon="user" title="Anagrafica">
          <div className="grid2">
            <Fld label="Sesso">
              <div className="pills">
                {SEXES.map(([v, l]) => (
                  <Pill key={v} on={a.sex === v} onClick={() => one('sex', v)} dk={'sex:' + v}>
                    {l}
                  </Pill>
                ))}
              </div>
            </Fld>
            <Fld label="Data di nascita" hint={age != null ? `${age} anni` : ''}>
              <input className="inp" type="date" value={a.born} onChange={text('born')} data-f="born" />
            </Fld>
          </div>
          <p className="hint" data-anam-weight-from-meas>
            {pRow ? (
              <>Ultimo peso: {String(pRow.v.peso).replace('.', ',')} kg ({fmtDay(pRow.d)}). Peso e altezza li aggiorni dalle </>
            ) : (
              <>Peso e altezza si inseriscono dalle </>
            )}
            <button type="button" className="link" onClick={() => { flush(); onOpenMeas(); }}>Misurazioni</button>.
            {bmi != null && <> BMI {String(bmi).replace('.', ',')} (solo indicativo).</>}
          </p>
          <div className="grid2">
            <Fld label="Codice fiscale">
              <input className="inp" maxLength={16} value={a.cf} onChange={(e) => set({ cf: e.target.value.toUpperCase().replace(/\s+/g, '') })} placeholder="RSSMRA80A01F205X" autoComplete="off" data-f="cf" />
            </Fld>
            <Fld label="Telefono">
              <input className="inp" inputMode="tel" maxLength={30} value={a.phone} onChange={text('phone')} placeholder="es. 333 1234567" autoComplete="off" data-f="phone" />
              {!a.phone && p.contact && (
                <button type="button" className="link small" onClick={() => set({ phone: p.contact })} data-phone-use>Usa «{p.contact}» salvato in precedenza</button>
              )}
            </Fld>
            <Fld label="Email">
              <input className="inp" type="email" inputMode="email" maxLength={80} value={a.email} onChange={text('email')} placeholder="es. nome@email.it" autoComplete="off" data-f="email" />
            </Fld>
          </div>
          <Fld label="Residenza" hint="(via e numero civico)">
            <input className="inp" value={a.addr} onChange={text('addr')} placeholder="es. Via Roma 12" autoComplete="off" data-f="addr" />
          </Fld>
          <div className="grid3" style={{ gridTemplateColumns: '110px 1fr 90px' }}>
            <Fld label="CAP">
              <input className="inp" inputMode="numeric" maxLength={5} value={a.cap} onChange={(e) => set({ cap: e.target.value.replace(/\D/g, '') })} placeholder="20015" autoComplete="off" data-f="cap" />
            </Fld>
            <Fld label="Città">
              <input className="inp" value={a.city} onChange={text('city')} onBlur={() => a.city && a.city !== smartCase(a.city) && set({ city: smartCase(a.city) })} placeholder="es. Parabiago" autoComplete="off" data-f="city" />
            </Fld>
            <Fld label="Provincia">
              <input className="inp" maxLength={2} value={a.prov} onChange={(e) => set({ prov: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} placeholder="MI" autoComplete="off" data-f="prov" />
            </Fld>
          </div>
          <div className="grid2" style={{ alignItems: 'start' }}>
            <Fld label="Studio" hint="(dove viene seguito)">
              <Drop items={[...STUDIOS, ...mine.studios.filter((x) => !STUDIOS.includes(x))].map((x) => ({ id: x, label: x }))} value={a.studio} onPick={(id) => one('studio', id)} dk="studio" label="Studio" empty="Scegli o scrivi un nuovo studio" others={a.studio && !STUDIOS.includes(a.studio) && !mine.studios.includes(a.studio) ? [a.studio] : []} onAddOther={(t) => { addMine('studios', t); set({ studio: t.slice(0, 60) }); }} onDropOther={() => set({ studio: '' })} />
            </Fld>
            <Fld label="Come ci ha trovato">
              <Drop multi items={[...SOURCES.map(([id, l]) => ({ id, label: l })), ...mine.sources.map((x) => ({ id: 'x:' + x, label: x }))]} value={[...a.source, ...a.sourceX.filter((x) => mine.sources.includes(x)).map((x) => 'x:' + x)]} onPick={(id) => (id.startsWith('x:') ? (a.sourceX.includes(id.slice(2)) ? dropX('sourceX', id.slice(2)) : addX('sourceX', id.slice(2))) : tog('source', id))} dk="source" label="Come ci ha trovato" empty="Scegli o scrivi una nuova voce" others={a.sourceX.filter((x) => !mine.sources.includes(x))} onAddOther={(t) => { addMine('sources', t); addX('sourceX', t); }} onDropOther={(t) => dropX('sourceX', t)} />
            </Fld>
          </div>
        </Sec>

        <Sec id="dati" icon="target" title="Obiettivi">
          <Fld label="Obiettivi">
            <Drop multi items={GOALS.map(([id, l]) => ({ id, label: l }))} value={a.goals} onPick={(id) => tog('goals', id)} dk="goal" label="Obiettivi" empty="Nessuno" />
          </Fld>
          <Fld label="L’obiettivo con le sue parole" hint="(facoltativo)">
            <Grow multi className="inp" rows={2} value={a.goalNote} onChange={text('goalNote')} placeholder="es. perdere 6 kg entro l’estate e stare meglio con la schiena" data-f="goalNote" autoComplete="off" />
          </Fld>
        </Sec>

        <Sec
          id="alim"
          icon="leaf"
          title="Alimentazione"
          sub="Queste scelte cambiano i piani alimentari di questo paziente: il programma imposta la variante giusta, segna gli alimenti in conflitto e li esclude dalla settimana generata."
        >
          <div className="grid2">
            <Fld label="Diete speciali">
              <Drop multi items={DIETS} value={a.diets} onPick={(id) => togLink('diets', id)} dk="diet" label="Diete speciali" empty="Nessuna" others={a.dietsX} onAddOther={(t) => addX('dietsX', t)} onDropOther={(t) => dropX('dietsX', t)} />
            </Fld>
            <Fld label="Scelte alimentari">
              <Drop multi items={CHOICES} value={a.choices} onPick={(id) => tog('choices', id)} dk="choice" label="Scelte alimentari" empty="Nessuna" others={a.choicesX} onAddOther={(t) => addX('choicesX', t)} onDropOther={(t) => dropX('choicesX', t)} />
            </Fld>
          </div>
          <Fld label="Allergie e intolleranze" hint="(i 14 allergeni del Regolamento UE 1169/2011 e il lattosio)">
            <Drop multi items={ALLERGENS} value={a.allergies} onPick={(id) => togLink('allergies', id)} dk="allergy" label="Allergie e intolleranze" empty="Nessuna" others={a.allergiesX} onAddOther={(t) => addX('allergiesX', t)} onDropOther={(t) => dropX('allergiesX', t)} />
          </Fld>
          <Fld label="Alimenti da evitare o non graditi" hint="(separati da virgola: il programma segna ogni alimento che li contiene)">
            <Grow className="inp" value={a.avoid} onChange={text('avoid')} placeholder="es. funghi, cipolla, coriandolo" data-f="avoid" />
          </Fld>
          <Fld label="Abitudini alimentari">
            <Grow multi
              className="inp"
              rows={3}
              value={a.habits}
              onChange={text('habits')}
              placeholder="Pasti al giorno e orari, dove mangia, chi cucina, appetito e fame nervosa, spuntini, bevande…"
              data-f="habits"
            />
          </Fld>
          <div className="grid2">
            <Fld label="Preferenze alimentari">
              <Grow className="inp" value={a.prefs} onChange={text('prefs')} placeholder="cibi che ama, cucina preferita" data-f="prefs" />
            </Fld>
            <Fld label="Diete fatte in passato ed esperienze">
              <Grow className="inp" value={a.pastDiets} onChange={text('pastDiets')} data-f="pastDiets" />
            </Fld>
            <Fld label="Rapporto con il cibo" hint="(fame nervosa, abbuffate, senso di colpa…)">
              <Grow className="inp" value={a.rel} onChange={text('rel')} data-f="rel" />
            </Fld>
            <Fld label="Pasti fuori casa" hint="(quanti a settimana)">
              <Grow className="inp" value={a.eatOut} onChange={text('eatOut')} data-f="eatOut" />
            </Fld>
            <Fld label="Chi cucina in casa">
              <Grow className="inp" value={a.cook} onChange={text('cook')} data-f="cook" />
            </Fld>
            <Fld label="Acqua" hint="litri al giorno">
              <input className="inp" inputMode="decimal" maxLength={5} value={a.water} onChange={text('water')} data-f="water" />
            </Fld>
            <Fld label="Alcol">
              <Grow className="inp" value={a.alcohol} onChange={text('alcohol')} placeholder="es. 2 bicchieri nel weekend" data-f="alcohol" />
            </Fld>
          </div>
          <Fld label="Giornata tipo">
            <div className="day-grid">
              {MEALS.map(([id, l]) => (
                <label key={id} className="day-i">
                  <span>{l}</span>
                  <Grow className="inp" value={a.day[id]} onChange={(e) => set({ day: { ...aRef.current.day, [id]: e.target.value } })} data-f={'day-' + id} />
                </label>
              ))}
            </div>
          </Fld>
        </Sec>

        <Sec id="salute" icon="heart" title="Salute" sub="Il programma non dà indicazioni cliniche: ricorda queste condizioni nei piani, la valutazione resta tua.">
          <Fld label="Condizioni">
            <Drop multi items={CONDITIONS} value={a.conds} onPick={(id) => tog('conds', id)} dk="cond" label="Condizioni" empty="Nessuna" others={a.condsX} onAddOther={(t) => addX('condsX', t)} onDropOther={(t) => dropX('condsX', t)} />
          </Fld>
          {a.conds.includes('dca') && (
            <p className="callout warn">
              <Ic n="alert" s={14} />
              <span>Disturbi alimentari: valuta con cautela restrizioni, conteggi e pesate, e coinvolgi lo specialista. Lo ricordo in cima ai piani.</span>
            </p>
          )}
          <div className="grid2">
            <Fld label="Farmaci in corso" hint="(nome, dose, da quando)">
              <Grow multi className="inp" rows={2} value={a.meds} onChange={text('meds')} data-f="meds" />
            </Fld>
            <Fld label="Integratori in corso" hint="(nome, dose, da quando)">
              <Grow multi className="inp" rows={2} value={a.supp} onChange={text('supp')} data-f="supp" />
            </Fld>
          </div>
          <div className="grid2">
            <Fld label="Patologie pregresse">
              <Grow className="inp" value={a.past} onChange={text('past')} data-f="past" />
            </Fld>
            <Fld label="Disturbi intestinali">
              <Grow className="inp" value={a.gut} onChange={text('gut')} placeholder="gonfiore, stitichezza, diarrea…" data-f="gut" />
            </Fld>
            <Fld label="Sovrappeso o obesità in famiglia">
              <Grow className="inp" value={a.famObese} onChange={text('famObese')} data-f="famObese" />
            </Fld>
            <Fld label="Complicanze in famiglia" hint="(diabete, cuore…)">
              <Grow className="inp" value={a.famComp} onChange={text('famComp')} data-f="famComp" />
            </Fld>
            {a.sex !== 'M' && (
              <>
                <Fld label="Gravidanze">
                  <Grow className="inp" value={a.preg} onChange={text('preg')} data-f="preg" />
                </Fld>
                <Fld label="Menopausa">
                  <Drop items={MENO.map(([id, l]) => ({ id, label: l }))} value={a.meno} onPick={(id) => one('meno', id)} dk="meno" label="Menopausa" />
                </Fld>
              </>
            )}
          </div>
          <Fld label="Altre note sanitarie" hint="(interventi, familiarità, apparato digerente, ciclo…)">
            <Grow multi className="inp" rows={2} value={a.health} onChange={text('health')} data-f="health" />
          </Fld>
        </Sec>


        <Sec id="vita" icon="sun" title="Stile di vita">
          <Fld label="Lavoro / attività quotidiana">
            <Grow className="inp" value={a.job} onChange={text('job')} placeholder="es. impiegata, sedentario" data-f="job" />
          </Fld>
          <div className="grid2">
            <Fld label="Fumo">
              <Drop items={SMOKE.map(([id, l]) => ({ id, label: l }))} value={a.smoke} onPick={(id) => one('smoke', id)} dk="smoke" label="Fumo" />
              {a.smoke && a.smoke !== 'no' && <Grow className="inp" value={a.smokeNote} onChange={text('smokeNote')} placeholder="quante al giorno, da quanto" data-f="smokeNote" />}
            </Fld>
            <Fld label="Sonno">
              <Drop items={SLEEPS.map(([id, l]) => ({ id, label: l }))} value={a.sleep} onPick={(id) => one('sleep', id)} dk="sleep" label="Sonno" />
              <input className="inp" inputMode="decimal" maxLength={4} value={a.sleepH} onChange={text('sleepH')} placeholder="ore a notte" data-f="sleepH" />
            </Fld>
            <Fld label="Stress" hint="da 1 a 10">
              <select className="sel" value={a.stress} onChange={(e) => set({ stress: e.target.value })} data-f="stress">
                <option value="">Non indicato</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={String(n)}>{n}</option>
                ))}
              </select>
            </Fld>
            <Fld label="Motivazione" hint="da 1 a 10">
              <select className="sel" value={a.motiv} onChange={(e) => set({ motiv: e.target.value })} data-f="motiv">
                <option value="">Non indicato</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={String(n)}>{n}</option>
                ))}
              </select>
            </Fld>
            <Fld label="Attività fisica e movimento">
              <Grow className="inp" value={a.move} onChange={text('move')} data-f="move" />
            </Fld>
            {a.steps && (
              <Fld label="Passi o km al giorno" hint="(nota precedente: ora passi, km o minuti si inseriscono in «Dispendio energetico»)">
                <Grow className="inp" value={a.steps} onChange={text('steps')} data-f="steps" />
              </Fld>
            )}
            <Fld label="Con chi vive">
              <Grow className="inp" value={a.cohab} onChange={text('cohab')} data-f="cohab" />
            </Fld>
          </div>
          <Grow multi
            className="inp"
            rows={3}
            value={a.life}
            onChange={text('life')}
            placeholder="Sonno (ore e qualità), stress, fumo, alcol, acqua, passi al giorno, lavoro sedentario…"
            aria-label="Stile di vita"
            data-f="life"
          />
        </Sec>


        <Sec id="esami" icon="heart" title="Esami del sangue" sub="Scegli gli esami e scrivi i valori. Per confrontare nel tempo aggiungi una colonna con la data del nuovo referto: i valori si salvano nelle misurazioni (grafici dell’Andamento e foglio Excel). Intervalli indicativi per adulti: la valutazione resta tua.">
          {(() => {
            const labs = metricsOfGroup(p.meas, 'lab');
            const mrows = normMeas(p.meas).rows;
            const hasAny = (r) => labs.some((m) => r.v[m.id] != null);
            const dated = [...new Set([...mrows.filter(hasAny).map((r) => r.d), ...labCols])].sort();
            const cols = dated.length ? dated : [labDate]; // sempre almeno una colonna in cui scrivere
            const rowOf = (d) => mrows.find((r) => r.d === d);
            const has = (id) => cols.some((d) => { const r = rowOf(d); return r && r.v[id] != null; });
            const shownIds = labs.filter((m) => has(m.id) || labPick.includes(m.id)).map((m) => m.id);
            const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
            const addCol = () => { if (labDate && !cols.includes(labDate)) setLabCols((l) => [...l, labDate]); };
            const dropCol = (d) => setLabCols((l) => l.filter((x) => x !== d));
            // Invio scende alla riga sotto, nella stessa colonna
            const down = (e, d) => {
              if (e.key !== 'Enter') return;
              e.preventDefault(); e.stopPropagation();
              const all = [...document.querySelectorAll(`.lab-tab input[data-lab-d="${d}"]`)];
              const k = all.indexOf(e.currentTarget);
              const nx = all[k + 1];
              if (nx) nx.focus(); else e.currentTarget.blur();
            };
            return (
              <>
                <div className="lab-bar">
                  <div className="lab-add">
                    <Drop multi hideChips items={labs.map((m) => ({ id: m.id, label: m.label, hint: m.unit }))} value={shownIds} onPick={(id) => { if (!has(id)) setLabPick((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])); }} dk="lab" label="Esami da aggiungere" empty="Aggiungi un esame: scrivi per cercare…" />
                  </div>
                  <div className="lab-col">
                    <input className="inp" type="date" value={labDate} max={todayIso()} onChange={(e) => e.target.value && setLabDate(e.target.value)} aria-label="Data del referto" data-f="lab-date" />
                    {dated.length > 0 && (
                      <button type="button" className="btn sm" onClick={addCol} disabled={!onMeas || cols.includes(labDate)} title="Aggiunge una colonna con questa data, per confrontare con i referti precedenti" data-lab-addcol>
                        <Ic n="plus" s={13} /> Colonna
                      </button>
                    )}
                  </div>
                </div>
                {!onMeas && <p className="hint">Si inseriscono dalla scheda Andamento.</p>}
                {shownIds.length === 0 ? (
                  <p className="hint lab-empty">
                    Nessun esame in tabella. Aggiungili dall’elenco qui sopra oppure{' '}
                    <button type="button" className="link" onClick={() => setLabPick(labs.filter((m) => m.quick).map((m) => m.id))} data-lab-quick>inserisci gli esami più comuni</button>.
                  </p>
                ) : (
                  <div className="lab-tab-wrap">
                    <table className="lab-tab" data-lab-table>
                      <thead>
                        <tr>
                          <th className="lt-n" scope="col">Esame</th>
                          <th className="lt-r" scope="col">Rif.</th>
                          {cols.map((d) => (
                            <th key={d} className="lt-d" scope="col" data-lab-col={d}>
                              {dm(d)}
                              {labCols.includes(d) && !mrows.some((r) => r.d === d && hasAny(r)) && (
                                <button type="button" className="lt-x" aria-label={'Togli la colonna del ' + dm(d)} onClick={() => dropCol(d)}>×</button>
                              )}
                            </th>
                          ))}
                          <th className="lt-e" aria-hidden="true" />
                        </tr>
                      </thead>
                      <tbody>
                        {shownIds.map((id) => {
                          const mt = labs.find((x) => x.id === id);
                          const ref = labRef(p.meas, id, a.sex);
                          const refTxt = labRefText(p.meas, id, a.sex);
                          return (
                            <tr key={id} data-lab-row={id}>
                              <th className="lt-n" scope="row">
                                {mt.label} <small>{mt.unit}</small>
                              </th>
                              <td className="lt-r">{refTxt}</td>
                              {cols.map((d) => {
                                const r = rowOf(d);
                                const val = r && r.v[id] != null ? r.v[id] : null;
                                const v = val != null ? String(val).replace('.', ',') : '';
                                const out = val != null && outOfRef(ref, val);
                                const low = out && ref[0] != null && val < ref[0];
                                return (
                                  <td key={d} className={cx('lt-v', out && 'out', out && (low ? 'basso' : 'alto'))}>
                                    <input
                                      key={d + id + v}
                                      className="inp"
                                      inputMode="decimal"
                                      maxLength={8}
                                      defaultValue={v}
                                      onBlur={(e) => setLab(id, d, e.target.value)}
                                      onKeyDown={(e) => down(e, d)}
                                      disabled={!onMeas}
                                      title={out ? `${low ? 'Sotto' : 'Sopra'} l’intervallo indicativo (${refTxt})` : undefined}
                                      aria-label={`${mt.label}, ${dm(d)}`}
                                      data-lab={id}
                                      data-lab-d={d}
                                    />
                                  </td>
                                );
                              })}
                              <td className="lt-e">
                                {!has(id) && <button type="button" className="lt-x" aria-label={'Togli ' + mt.label} onClick={() => setLabPick((l) => l.filter((x) => x !== id))}>×</button>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            );
          })()}
          <Fld label="Altri esami e note sui referti" hint="(per ciò che non è nell’elenco)">
            <Grow multi className="inp" rows={2} value={a.labs} onChange={text('labs')} data-f="labs" />
          </Fld>
        </Sec>

        <Sec id="consensi" icon="shield" title="Consensi e note riservate">
          <div className="grid2">
            <Fld label="Informativa privacy consegnata il">
              <input className="inp" type="date" value={a.privacy} onChange={text('privacy')} data-f="privacy" />
            </Fld>
            <Fld label="Consenso ai dati sulla salute firmato il">
              <input className="inp" type="date" value={a.consent} onChange={text('consent')} data-f="consent" />
            </Fld>
          </div>
          <p className="hint">
            Promemoria, non un parere legale: per l’attività sanitaria l’informativa va sempre consegnata; per l’allenamento, che non è un atto sanitario, conviene raccogliere
            anche il consenso esplicito. In caso di dubbi chiedi al tuo consulente privacy.
          </p>
          <Fld label="Note riservate sull’anamnesi" hint="(non compaiono mai nei PDF)">
            <Grow multi className="inp" rows={2} value={a.note} onChange={text('note')} data-f="note" />
          </Fld>
        </Sec>

        {showTrain && (
        <Sec
          id="alle"
          icon="dumbbell"
          title="Allenamento (facoltativo)"
          sub="Indica dove ha dolore o limitazioni: gli esercizi a rischio vengono segnalati nelle schede e, di default, nascosti dalla scelta degli esercizi."
        >
          <div className="zones" role="group" aria-label="Zone con dolore o limitazioni">
            {ZONES.map((z) => {
              const v = a.limits[z.id] || 0;
              return (
                <div className="zone" key={z.id}>
                  <span className="z-n">{z.label}</span>
                  <div className="seg" role="radiogroup" aria-label={z.label}>
                    {[[0, 'Ok'], [LIMIT_NOW, 'Attuale'], [LIMIT_PAST, 'Pregresso']].map(([n, l]) => (
                      <button
                        type="button"
                        key={n}
                        role="radio"
                        aria-checked={v === n}
                        className={cx('seg-b', v === n && 'on', n === LIMIT_NOW && 'now', n === LIMIT_PAST && 'past')}
                        onClick={() => setZone(z.id, n)}
                        data-zone={z.id}
                        data-v={n}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="hint">
            <b>Attuale</b>: dolore o limitazione in corso, gli esercizi più a rischio sono sconsigliati. <b>Pregresso</b>: recuperato, gli esercizi più impegnativi restano da valutare.
          </p>
          <Fld label="Dettagli" hint="(diagnosi, cosa scatena il dolore, indicazioni del fisioterapista)">
            <Grow multi className="inp" rows={2} value={a.limitsNote} onChange={text('limitsNote')} data-f="limitsNote" />
          </Fld>
          <div className="grid2">
            <Fld label="Livello">
              <Drop items={LEVELS.map(([id, l]) => ({ id, label: l }))} value={a.level} onPick={(id) => one('level', id)} dk="level" label="Livello" />
            </Fld>
            <Fld label="Dove si allena">
              <Drop items={PLACES.map(([id, l]) => ({ id, label: l }))} value={a.place} onPick={(id) => one('place', id)} dk="place" label="Dove si allena" />
            </Fld>
          </div>
          <Fld label="Giorni a settimana in cui può allenarsi">
            <Drop items={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: n, label: String(n) }))} value={a.days || ''} onPick={(n) => set({ days: aRef.current.days === n ? 0 : n })} dk="days" label="Giorni a settimana" />
          </Fld>
          <div className="parq">
            <b>PAR-Q+</b> <small>(questionario di idoneità all’attività fisica)</small>
            <p className="hint">
              Il questionario ufficiale è gratuito e non si può modificare né riprodurre: compilalo dal sito ufficiale <b>www.parqplus.org</b> e qui registra solo data ed esito.
            </p>
            <div className="grid2">
              <Fld label="Data">
                <input className="inp" type="date" value={a.parq.date} onChange={(e) => set({ parq: { ...aRef.current.parq, date: e.target.value } })} data-f="parq-date" />
              </Fld>
              <Fld label="Esito">
                <select className="sel" value={a.parq.result} onChange={(e) => set({ parq: { ...aRef.current.parq, result: e.target.value } })} data-f="parq-result">
                  {PARQ.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </Fld>
            </div>
            {a.parq.result === 'pos' && (
              <p className="callout warn">
                <Ic n="alert" s={14} />
                <span>Con almeno un SÌ il PAR-Q+ prevede domande di approfondimento e, secondo l’esito, il parere di un medico o di un professionista qualificato prima di iniziare.</span>
              </p>
            )}
          </div>
          <Fld label="Certificato medico" hint="(tipo e scadenza)">
            <Grow className="inp" value={a.cert} onChange={text('cert')} placeholder="es. non agonistico, scade 03/2027" data-f="cert" />
          </Fld>
        </Sec>
        )}
        {saved > 0 && <p className="hint an-saved" aria-live="polite" data-anam-saved>Salvata alle {new Date(saved).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.</p>}
      </div>

      <aside className="an-side">
        <div className={cx('card', 'an-imp', a.important && 'filled')} data-anam-important>
          <h2>
            <Ic n="alert" s={16} /> Note importanti
          </h2>
          <Grow multi className="inp" rows={2} value={a.important} onChange={text('important')} placeholder="es. allergia grave, da richiamare dopo gli esami, non si pesa…" aria-label="Note importanti" data-f="important" autoComplete="off" />
          <small className="hint">Solo per te: restano nella cartella e non compaiono nei PDF.</small>
        </div>
        <div className="card an-energy" data-anam-energy>
          <h2>
            <Ic n="trend" s={16} /> Dispendio energetico
          </h2>
          <p className="en-w" data-anam-meas-sum>
            <span>
              {kgNow ? (
                <>
                  Peso di riferimento <b>{fmt1(kgNow)} kg</b>
                </>
              ) : (
                <>Nessun peso inserito</>
              )}
            </span>
            {onOpenMeas && (
              <button type="button" className="link small" onClick={() => { flush(); onOpenMeas(); }} data-anam-meas-open>
                Misurazioni
              </button>
            )}
            {pRow && <span className="en-s">dall’ultima misurazione, {fmtDay(pRow.d)}</span>}
          </p>
          <div className="en-r" data-en-walk>
            <span className="en-l">Cammino al giorno</span>
            <div className="en-in">
              <div className="seg sm" role="radiogroup" aria-label="Unità del cammino">
                {[['steps', 'Passi'], ['km', 'Km'], ['min', 'Minuti']].map(([u, l]) => (
                  <button type="button" key={u} role="radio" aria-checked={walkSel === u} className={cx('seg-b', walkSel === u && 'on')} onClick={() => setWalkUnit(u)} data-walk-unit={u}>
                    {l}
                  </button>
                ))}
              </div>
              <input
                className="inp"
                inputMode="decimal"
                maxLength={6}
                value={a.en[WALK_F[walkSel]]}
                onChange={(e) => setWalkVal(e.target.value)}
                placeholder={walkSel === 'steps' ? 'es. 8000' : walkSel === 'km' ? 'es. 5' : 'es. 60'}
                aria-label={walkSel === 'steps' ? 'Passi al giorno' : walkSel === 'km' ? 'Km a piedi al giorno' : 'Minuti di cammino al giorno'}
                data-f={'en-' + WALK_F[walkSel]}
              />
            </div>
            {en.walk.total > 0 && (
              <small className="en-k" data-en-walk-kcal>
                ≈ <b>{fmt0(en.walk.total)}</b> kcal al giorno
              </small>
            )}
          </div>
          <div className="en-r" data-en-goal>
            <span className="en-l">Obiettivo di peso</span>
            <div className="en-in">
              <div className="seg sm" role="radiogroup" aria-label="Perdere o aumentare di peso">
                {[['loss', 'Perdere'], ['gain', 'Aumentare']].map(([m, l]) => (
                  <button type="button" key={m} role="radio" aria-checked={goalSel === m} className={cx('seg-b', goalSel === m && 'on')} onClick={() => setGoalMode(m)} data-goal-mode={m}>
                    {l}
                  </button>
                ))}
              </div>
              <input
                className="inp"
                inputMode="decimal"
                maxLength={5}
                value={goalSel === 'gain' ? a.en.gain : a.en.loss}
                onChange={(e) => setEn(goalSel === 'gain' ? { gain: e.target.value, loss: '' } : { loss: e.target.value, gain: '' })}
                placeholder="kg al mese"
                aria-label={goalSel === 'gain' ? 'Peso da prendere, kg al mese' : 'Peso da perdere, kg al mese'}
                data-f={goalSel === 'gain' ? 'en-gain' : 'en-loss'}
              />
            </div>
            {en.goal !== 0 && (
              <small className="en-k" data-en-goal-kcal>
                {en.goal > 0 ? '+' : '−'}
                <b>{fmt0(Math.abs(en.goal))}</b> kcal al giorno rispetto al mantenimento
              </small>
            )}
          </div>
          <div className="en-r two">
            <label>
              <span className="en-l">Proteine</span>
              <span className="en-in">
                <input className="inp" inputMode="decimal" maxLength={5} value={a.en.prot} onChange={(e) => setEn({ prot: e.target.value })} placeholder="es. 1,6" data-f="en-prot" />
                <span className="en-u">g per kg</span>
              </span>
            </label>
            <label>
              <span className="en-l">Grassi</span>
              <span className="en-in">
                <input className="inp" inputMode="decimal" maxLength={4} value={a.en.fat} onChange={(e) => setEn({ fat: e.target.value })} placeholder="30" data-f="en-fat" />
                <span className="en-u">% delle kcal</span>
              </span>
            </label>
            {hasN(a.en.prot) && (
              <small className="en-k wide" data-en-prot-g>
                {kgNow ? (
                  <>
                    {fmt1(num(a.en.prot))} g × {fmt1(kgNow)} kg (peso dell’ultima misurazione) = <b>{fmt0(num(a.en.prot) * kgNow)}</b> g di proteine al giorno
                  </>
                ) : (
                  <>Per i grammi serve il peso: inseriscilo nelle Misurazioni.</>
                )}
              </small>
            )}
          </div>
          <div className="en-r" data-en-sport>
            <span className="en-l">Sport</span>
            <Drop
              multi
              items={ALL_SPORTS}
              value={[...SPORTS.filter((sp) => a.en.sport[sp.id]).map((sp) => sp.id), ...EXTRA_SPORTS.filter((d) => a.en.extra.some((x) => x.n === d.label)).map((d) => d.id)]}
              onPick={pickSport}
              dk="sport"
              label="Sport"
              empty="Aggiungi uno sport: cerca o scrivilo…"
              others={a.en.extra.map((x) => x.n).filter((n) => n && !EXTRA_SPORTS.some((d) => d.label === n))}
              onAddOther={addCustomSport}
              onDropOther={dropCustomSport}
            />
          </div>
          {SPORTS.filter((sp) => a.en.sport[sp.id]).map((sp) => {
            const row = en.rows.find((r) => r.id === sp.id);
            const cur = a.en.sport[sp.id];
            return (
              <div className="sport-r" key={sp.id} data-sport-row={sp.id}>
                <b>{sp.label}</b>
                <label>
                  <span>MET</span>
                  <input className="inp" inputMode="decimal" maxLength={5} value={cur.met !== undefined && cur.met !== '' ? cur.met : ''} placeholder={String(sp.met).replace('.', ',')} onChange={(e) => setSport(sp.id, { met: e.target.value })} data-f={'sp-met-' + sp.id} title="Equivalente metabolico: lo puoi cambiare" />
                </label>
                <label>
                  <span>ore a seduta</span>
                  <input className="inp" inputMode="decimal" maxLength={4} value={cur.h} onChange={(e) => setSport(sp.id, { h: e.target.value })} data-f={'sp-h-' + sp.id} />
                </label>
                <label>
                  <span>sedute/sett.</span>
                  <input className="inp" inputMode="numeric" maxLength={2} value={cur.f} onChange={(e) => setSport(sp.id, { f: e.target.value })} data-f={'sp-f-' + sp.id} />
                </label>
                {row && row.week > 0 && (
                  <span className="sport-k" data-sport-kcal={sp.id}>
                    <b>{fmt0(row.day)}</b> kcal/giorno
                  </span>
                )}
              </div>
            );
          })}
          {a.en.extra.map((x, i) => {
            const row = en.rows.find((r) => r.id === 'x' + i);
            return (
              <div className="sport-r" key={i} data-sport-row={'x' + i}>
                <b>{x.n || 'Altra attività'}</b>
                <label>
                  <span>MET</span>
                  <input className="inp" inputMode="decimal" maxLength={5} value={x.met} placeholder="es. 6" onChange={(e) => setExtra(i, { met: e.target.value })} data-f={'xs-met-' + i} title="Equivalente metabolico: per le attività scritte a mano va indicato" />
                </label>
                <label>
                  <span>ore a seduta</span>
                  <input className="inp" inputMode="decimal" maxLength={4} value={x.h} onChange={(e) => setExtra(i, { h: e.target.value })} data-f={'xs-h-' + i} />
                </label>
                <label>
                  <span>sedute/sett.</span>
                  <input className="inp" inputMode="numeric" maxLength={2} value={x.f} onChange={(e) => setExtra(i, { f: e.target.value })} data-f={'xs-f-' + i} />
                </label>
                {row && row.week > 0 && (
                  <span className="sport-k" data-sport-kcal={'x' + i}>
                    <b>{fmt0(row.day)}</b> kcal/giorno
                  </span>
                )}
              </div>
            );
          })}
          {en.ok ? (
            <div className="en-res" data-en-result>
              <div className="er-main">
                <small>Fabbisogno</small>
                <b>{fmt0(en.target)}</b>
                <em>kcal al giorno</em>
              </div>
              <div className="er-sub">
                Basale {fmt0(en.bmr.avg)} · TEF/NEAT {fmt0(en.tef)} · cammino {fmt0(en.walk.total)} · sport {fmt0(en.sportDay)}
                {en.goal !== 0 && <> · obiettivo {en.goal > 0 ? '+' : '−'}{fmt0(Math.abs(en.goal))}</>}
              </div>
              {en.prot && en.prot.g != null && (
                <div className="er-mac">
                  <span>P <b>{fmt0(en.prot.g)}</b> g</span>
                  <span>C <b>{fmt0(Math.max(0, en.carb.g))}</b> g</span>
                  <span>G <b>{fmt0(en.fat.g)}</b> g</span>
                </div>
              )}
            </div>
          ) : (
            <p className="hint" data-en-missing>
              Per calcolare il fabbisogno mancano: {en.missing.join(', ')}. Sesso e data di nascita sono in Anagrafica, peso e altezza nelle Misurazioni.
            </p>
          )}
          {en.warn.map((w) => (
            <p className="callout warn" key={w.id} data-en-warn={w.id}>
              <Ic n="alert" s={14} />
              <span>{w.text}</span>
            </p>
          ))}
        </div>
        <div className="card an-glance" data-anam-glance>
          <h2>
            <Ic n="trend" s={16} /> Quadro d’insieme
          </h2>
          <div className="gl-k">
            <div>
              <small>Peso</small>
              <b data-gl="kg">{kgNow ? String(Math.round(kgNow * 10) / 10).replace('.', ',') : '—'}</b>
              <em>kg</em>
            </div>
            <div>
              <small>BMI</small>
              <b data-gl="bmi">{an.bmi != null ? String(Math.round(an.bmi * 10) / 10).replace('.', ',') : '—'}</b>
              <em>{an.bmiClass}</em>
            </div>
            <div>
              <small>Grasso</small>
              <b data-gl="fat">{an.fm ? String(Math.round(an.fm.pct * 10) / 10).replace('.', ',') + '%' : '—'}</b>
              <em>{an.fm ? an.fm.source : ''}</em>
            </div>
            <div>
              <small>Obiettivo</small>
              <b data-gl="kcal">{en.ok ? Math.round(en.target).toLocaleString('it-IT') : '—'}</b>
              <em>kcal</em>
            </div>
          </div>
          <div className="gl-tab" data-gl-table>
            <table>
              <tbody>
                <tr className="gt-h"><th colSpan="2">Dati</th></tr>
                <tr><td>Altezza (cm)</td><td>{hNow ? fmt0(hNow) : '—'}</td></tr>
                <tr><td>Peso (kg)</td><td>{kgNow ? fmt1(kgNow) : '—'}</td></tr>
                <tr><td>Età (anni)</td><td>{ageNow != null ? Math.floor(ageNow) : '—'}</td></tr>
                <tr><td>Sesso (M o F)</td><td>{sexNow || '—'}</td></tr>
                {hNow > 0 && kgNow > 0 && ageNow > 0 && (
                  <>
                    <tr className="gt-h"><th colSpan="2">Metabolismo basale</th></tr>
                    {[['Harris-Benedict', harrisBenedict], ['Mifflin-St Jeor', mifflin]].map(([nm, fn]) => (
                      <tr key={nm} data-gl-bmr={nm}><td>{nm}</td><td>{(sexNow ? [sexNow] : ['F', 'M']).map((sx, k) => (<span key={sx}>{k > 0 ? ' · ' : ''}{!sexNow && sx + ' '}<b>{fmt0(fn(sx, kgNow, hNow, ageNow))}</b></span>))}</td></tr>
                    ))}
                  </>
                )}
                {en.ok && (
                  <>
                    <tr className="gt-h"><th colSpan="2">Risultati</th></tr>
                    <tr><td>BMR</td><td><b>{fmt0(en.bmr.avg)}</b></td></tr>
                    <tr><td>Quota TEF/NEAT</td><td><b>{fmt0(en.tef)}</b></td></tr>
                    <tr><td>Consumo passi</td><td><b>{fmt0(en.walk.total)}</b></td></tr>
                    <tr><td>Sport</td><td><b>{fmt0(en.sportDay)}</b></td></tr>
                    <tr><td>Obiettivo</td><td><b>{en.goal > 0 ? '+' : ''}{fmt0(en.goal)}</b></td></tr>
                    <tr className="gt-t"><td>TDEE (fabbisogno)</td><td><b>{fmt0(en.target)}</b> kcal</td></tr>
                    {en.prot && en.prot.g != null && (
                      <>
                        <tr><td>Proteine</td><td><b>{fmt0(en.prot.g)}</b> g · {fmt0(en.prot.kcal)} kcal</td></tr>
                        <tr><td>Carboidrati</td><td><b>{fmt0(Math.max(0, en.carb.g))}</b> g · {fmt0(Math.max(0, en.carb.kcal))} kcal</td></tr>
                        <tr><td>Grassi</td><td><b>{fmt0(en.fat.g)}</b> g · {fmt0(en.fat.kcal)} kcal</td></tr>
                      </>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
          {an.band && kgNow && (
            <RangeBar
              label="Peso nell’intervallo BMI"
              value={kgNow}
              unit="kg"
              min={Math.max(0, an.band.min * 0.7)}
              max={an.band.bmi40}
              zones={[
                { from: Math.max(0, an.band.min * 0.7), to: an.band.min, color: '#f3c46b', label: 'sotto' },
                { from: an.band.min, to: an.band.max, color: '#86cf9f', label: 'normale' },
                { from: an.band.max, to: an.band.bmi40, color: '#e58b8b', label: 'sopra' },
              ]}
              text={`intervallo ${Math.round(an.band.min * 10) / 10}–${Math.round(an.band.max * 10) / 10} kg`}
            />
          )}
          {an.fm && an.fatBand && (
            <RangeBar
              label="Massa grassa"
              value={an.fm.pct}
              unit="%"
              min={3}
              max={an.fatBand.top}
              zones={[
                { from: 3, to: an.fatBand.lo, color: '#f3c46b', label: 'bassa' },
                { from: an.fatBand.lo, to: an.fatBand.hi, color: '#86cf9f', label: 'zona di riferimento' },
                { from: an.fatBand.hi, to: an.fatBand.top, color: '#e58b8b', label: 'alta' },
              ]}
              text={`${an.fatClass} · riferimento ${an.fatBand.lo}–${an.fatBand.hi}%`}
            />
          )}
          {an.fm && kgNow && <Donut parts={[{ label: 'Massa grassa', value: an.fm.pct, color: COL.fat, note: `${Math.round(an.fmKg * 10) / 10} kg` }, { label: 'Massa magra', value: 100 - an.fm.pct, color: COL.lean, note: `${Math.round(an.ffmKg * 10) / 10} kg` }]} center={`${Math.round(an.fm.pct)}%`} />}
          {an.volumes.length > 0 && (
            <div>
              <small className="gl-t">Volumi rispetto all’atleta</small>
              <DevBars rows={an.volumes.map((v) => ({ label: v.label, value: v.dev }))} />
            </div>
          )}
          {en.ok && (
            <div>
              <small className="gl-t">Da dove vengono le kcal</small>
              <Stack parts={en.parts.map((x, i) => ({ label: x.label, value: x.kcal, color: ['#0f766e', '#6d28d9', '#b45309', '#2563eb'][i] }))} />
            </div>
          )}
          {en.ok && en.prot && en.prot.g != null && (
            <div>
              <small className="gl-t">Macronutrienti (proposta)</small>
              <Donut
                parts={[
                  { label: 'Proteine', value: en.prot.kcal, color: COL.p, note: `${Math.round(en.prot.g)} g` },
                  { label: 'Carboidrati', value: Math.max(0, en.carb.kcal), color: COL.c, note: `${Math.round(Math.max(0, en.carb.g))} g` },
                  { label: 'Grassi', value: en.fat.kcal, color: COL.f, note: `${Math.round(en.fat.g)} g` },
                ]}
                center={`${Math.round(en.target)}`}
              />
              {en.fatDefault && <p className="hint">Grassi al 30 % delle kcal (valore di partenza).</p>}
            </div>
          )}
          {!an.fm && !en.ok && !an.bmi && <p className="hint">Inserisci sesso e data di nascita (Anagrafica) e peso e altezza (Misurazioni): compaiono indici e grafici.</p>}
          {onExport && (
            <button type="button" className="btn primary" onClick={doExport} disabled={xbusy} data-anam-xlsx>
              <Ic n="download" s={14} /> {xbusy ? 'Preparo il foglio…' : 'Scarica il foglio Excel'}
            </button>
          )}
          <small className="hint">Il foglio contiene tutti i dati, le percentuali, le formule e i grafici. Sono dati sanitari: consegnalo solo al paziente.</small>
        </div>
        <div className="card an-sum" data-anam-sum>
          <h2>
            <Ic n="clipboard" s={16} /> Cosa cambia nei piani
          </h2>
          {!cons.checked && <p className="hint">Finché l’anamnesi non è compilata, dieta e schede non possono segnalare intolleranze, allergie e infortuni di {first}.</p>}
          <div className="sum-blk" data-sum="diet">
            <h3>
              <Ic n="leaf" s={14} /> Dieta
            </h3>
            {cons.diet ? (
              <>
                <p>
                  Ogni nuova dieta parte già come <b>{describeDiet(cons)}</b>.
                </p>
                <p className="hint">Gli alimenti in conflitto sono segnati in rosso (o «da verificare in etichetta» per i prodotti confezionati) ed esclusi dalla settimana generata.</p>
              </>
            ) : (
              <p className="hint">Nessun vincolo alimentare: i piani non cambiano.</p>
            )}
          </div>
          <div className="sum-blk" data-sum="train">
            <h3>
              <Ic n="dumbbell" s={14} /> Allenamento
            </h3>
            {cons.train ? (
              <>
                {zonesNow.length > 0 && (
                  <p>
                    Sconsigliati gli esercizi a rischio per: <b>{zonesNow.map((z) => z.label.toLowerCase()).join(', ')}</b>.
                  </p>
                )}
                {zonesPast.length > 0 && (
                  <p>
                    Da valutare (pregresso): <b>{zonesPast.map((z) => z.label.toLowerCase()).join(', ')}</b>.
                  </p>
                )}
                {cons.conds.some((c) => ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza'].includes(c)) && (
                  <p>
                    Da tenere presente: <b>{cons.conds.filter((c) => ['ipertensione', 'cardiopatia', 'osteoporosi', 'gravidanza'].includes(c)).map((c) => labelOf('cond', c).toLowerCase()).join(', ')}</b>.
                  </p>
                )}
                {cons.level === 'principiante' && (
                  <p data-sum-level>
                    Livello <b>principiante</b>: gli esercizi avanzati sono segnalati e, nella scelta dell'esercizio, compaiono prima le varianti più facili.
                  </p>
                )}
                <p className="hint">Le schede segnalano gli esercizi del paziente e propongono alternative per lo stesso lavoro muscolare.</p>
              </>
            ) : (
              <p className="hint">Nessuna limitazione: le schede non cambiano.</p>
            )}
          </div>
          {condLabels.length > 0 && (
            <div className="sum-blk">
              <h3>
                <Ic n="heart" s={14} /> Condizioni segnalate
              </h3>
              <p>{condLabels.join(' · ')}</p>
            </div>
          )}
          {stale.length > 0 && (
            <div className="callout warn" data-anam-stale>
              <Ic n="alert" s={14} />
              <div>
                {stale.length === 1 ? '1 piano alimentare già salvato non segue' : `${stale.length} piani alimentari già salvati non seguono`} ancora questa anamnesi. Aprilo e premi «Applica al piano».
                <div className="stale-l">
                  {stale.slice(0, 4).map((pl) => (
                    <button type="button" key={pl.id} className="link small" onClick={() => onOpenPlan('diet', pl.id)}>
                      {fmtDay(pl.date || pl.savedAt)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <div className="sum-act">
            <button type="button" className="btn primary" onClick={() => onNew('diet')} data-anam-new-diet>
              <Ic n="leaf" s={14} /> Nuova dieta
            </button>
            <button type="button" className="btn primary" onClick={() => onNew('train')} data-anam-new-train>
              <Ic n="dumbbell" s={14} /> Nuova scheda
            </button>
          </div>
          <p className="hint">Sono segnalazioni di supporto basate sui nomi di alimenti ed esercizi: l’ultima parola è sempre tua.</p>
        </div>
      </aside>
    </div>
    </FoldCtx.Provider>
  );
}
