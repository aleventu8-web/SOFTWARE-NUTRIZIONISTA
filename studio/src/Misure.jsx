// Misurazioni del paziente: tabella come nel foglio (righe = misure, colonne = date), calcoli di composizione corporea,
// confronto da una visita all'altra, grafici e relazione da inviare al paziente.
// DATI SANITARI: restano nel record del paziente (solo sul dispositivo). Grafici e PDF contengono solo misure e peso.
import React, { useState, useEffect, useMemo, useRef, useCallback, Fragment, memo } from 'react';
import { Ic, Modal, cx, toast } from './ui.jsx';
import { normMeas, upsertRow, setGoal, parseNum, numText } from '../../src/track.js';
import { normAnam } from '../../src/constraints.js';
import { SKIN, ageAt } from '../../src/body.js';
import {
  layoutOf, CALC_LAYOUT, JP3_SITES, metaOf, rowLabel, valueAt, seriesAt, compareRows, weightSteps, trendOf, etaToGoal, goalRateMonth, reportModel,
  planPaste, parseDatesOnly, refOf, levelOf, tableTSV, pasteSummary, checkCell, fmt, fmtSigned, itDate, itLong, spanText, daysBetween, addDays,
} from '../../src/misure.js';
import { patientCharts, plabel } from '../../src/measCharts.js';
import { svgToPng, blobBytes, blobDataUrl } from './measImg.js';
import { saveFile, saveMessage } from './host.js';
import { zip } from '../../src/zip.js';

const todayIso = () => new Date().toISOString().slice(0, 10);
const SKIN_IDS = SKIN.map(([id]) => id);
const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const cap = (s, n) => (s.length > n ? s.slice(0, n) : s);

// copia negli appunti: prima il modo moderno, poi quello classico; se nessuno è permesso (riquadro protetto) restituisce false
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* si prova l'altro modo */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- cella della tabella
const Cell = memo(function Cell({ r, c, id, d, value, label, sel, active, lv, api }) {
  const [txt, setTxt] = useState(value);
  const [bad, setBad] = useState(null);
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    // il valore è cambiato (conferma di questa cella, incolla, Canc, Annulla): ciò che è scritto si allinea subito, anche se la cella ha il cursore.
    // Altrimenti, uscendo dalla cella, il testo vecchio verrebbe riscritto sopra il valore incollato o annullato.
    setTxt(value);
    setBad(null);
  }, [value]);
  const dirty = txt !== value;
  const finish = () => {
    if (txt === value) { setBad(null); return; }
    const res = api.current.commitCell(d, id, txt);
    if (res && res.bad) setBad(res);
    else setBad(null);
  };
  const hintBad = bad ? (bad.bad === 'scala' ? `Fuori scala (${fmt(bad.min, 0)}–${fmt(bad.max, 0)} ${bad.unit})` : 'Non è un numero') : '';
  return (
    <td className={cx(sel && 'in-sel', active && 'active', lv === 1 && 'lv1', lv === 2 && 'lv2')} data-lv={lv || undefined}>
      <input
        className={cx('inp', bad && 'bad')}
        inputMode="decimal"
        maxLength={9}
        value={txt}
        title={hintBad}
        aria-label={`${label}, ${itDate(d)}`}
        aria-invalid={bad ? 'true' : undefined}
        data-mt-cell
        data-mr={r}
        data-mc={c}
        data-mid={id}
        data-md={d}
        data-dirty={dirty ? '1' : '0'}
        onFocus={() => api.current.focusCell(r, c)}
        onBlur={finish}
        onChange={(e) => { setTxt(e.target.value); setBad(null); api.current.typing(r, c); }}
        onMouseDown={(e) => api.current.down(e, r, c)}
        onMouseEnter={() => api.current.enter(r, c)}
        onKeyDown={(e) => {
          const k = e.key;
          const el = e.currentTarget;
          if (k === 'Escape') { setTxt(value); setBad(null); api.current.collapse(); return; }
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (k === 'Enter') { e.preventDefault(); api.current.move(r + (e.shiftKey ? -1 : 1), c); return; }
          if (k === 'ArrowDown' || k === 'ArrowUp') {
            e.preventDefault();
            if (e.shiftKey) api.current.extend(r + (k === 'ArrowDown' ? 1 : -1), c, 0);
            else api.current.move(r + (k === 'ArrowDown' ? 1 : -1), c);
            return;
          }
          if (k === 'ArrowRight' || k === 'ArrowLeft') {
            const edge = k === 'ArrowRight' ? el.selectionStart === el.value.length && el.selectionEnd === el.value.length : el.selectionStart === 0 && el.selectionEnd === 0;
            if (!edge && !e.shiftKey) return;
            if (e.shiftKey && !edge) return;
            e.preventDefault();
            if (e.shiftKey) api.current.extend(r, c + (k === 'ArrowRight' ? 1 : -1), 0);
            else api.current.move(r, c + (k === 'ArrowRight' ? 1 : -1));
          }
        }}
      />
    </td>
  );
});

// risultato calcolato (sola lettura, ma selezionabile e copiabile)
const CalcCell = memo(function CalcCell({ r, c, text, sel, api, title, lv }) {
  return (
    <td className={cx('mt-cv', sel && 'in-sel', lv === 1 && 'lv1', lv === 2 && 'lv2')} data-lv={lv || undefined} title={title} data-mr={r} data-mc={c} onMouseDown={(e) => api.current.down(e, r, c)} onMouseEnter={() => api.current.enter(r, c)}>
      {text || '—'}
    </td>
  );
});

// ---------------------------------------------------------------- finestra «Incolla da Excel»
function PasteDialog({ onClose, onApply, onDates, dates, editIds, sex, groups, start }) {
  const [text, setText] = useState('');
  const [row, setRow] = useState(start.row);
  const [date, setDate] = useState(start.date);
  const cols = useMemo(() => (date && !dates.includes(date) ? [...dates, date].sort() : dates), [dates, date]);
  const groupOf = (id) => (groups.find((g) => g.ids.includes(id)) || {}).id || '';
  const plan = useMemo(
    () => (text.trim() ? planPaste({ text, anchor: { row: Math.max(0, editIds.indexOf(row)), col: Math.max(0, cols.indexOf(date)) }, rows: editIds, cols, sex, anchorGroup: groupOf(row) }) : null),
    [text, row, date, cols, editIds, sex], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const MODE = {
    dated: 'Righe con le date: le date diventano colonne (anche nuove) e i nomi delle righe dicono dove vanno i valori.',
    visits: 'Una visita per riga: la prima colonna contiene le date, le colonne seguenti le misure.',
    labelled: 'Nomi delle misure nella prima colonna: i valori vanno nella data scelta qui sotto.',
    positional: 'Solo numeri: partono dalla misura e dalla data scelte qui sotto e proseguono verso il basso e verso destra.',
  };
  const onlyDates = useMemo(() => (text.trim() ? parseDatesOnly(text) : null), [text]);
  const freshDates = onlyDates ? onlyDates.filter((d) => !dates.includes(d)) : [];
  const ids = plan ? editIds.filter((id) => plan.ids.includes(id)) : [];
  const pd = plan ? plan.dates.slice(0, 8) : [];
  const at = {};
  if (plan) for (const w of plan.writes) at[`${w.d}|${w.id}`] = w.text;
  return (
    <Modal
      title="Incolla da Excel"
      wide
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
          <button type="button" className="btn primary" disabled={onlyDates ? !freshDates.length : !plan || !plan.count} onClick={() => (onlyDates ? onDates(freshDates) : onApply(plan))} data-ms-paste-ok>
            {onlyDates ? `Aggiungi ${freshDates.length} ${freshDates.length === 1 ? 'colonna' : 'colonne'}` : plan && plan.count ? `Inserisci ${plan.count} ${plan.count === 1 ? 'valore' : 'valori'}` : 'Inserisci'}
          </button>
        </>
      }
    >
      <p className="para">Copia le celle in Excel (anche un’intera colonna o tabella) e incollale qui con <kbd>Ctrl</kbd>+<kbd>V</kbd>. Le virgole, i punti e le unità («89,5 kg») vengono capiti; le celle vuote non cancellano nulla.</p>
      <textarea className="inp ms-pt" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Incolla qui" data-ms-paste-text spellCheck={false} />
      {onlyDates && (
        <div className="ms-plan" data-ms-plan="dates">
          <p className="hint">Hai incollato solo date: diventano colonne vuote della tabella, dove poi scrivere o incollare i valori.</p>
          <p className={cx('ms-res', !freshDates.length && 'bad')} data-ms-summary>
            {freshDates.length ? `Nuove date: ${freshDates.map(itDate).join(', ')}` : 'Queste date ci sono già nella tabella'}
          </p>
        </div>
      )}
      {plan && !onlyDates && (
        <div className="ms-plan" data-ms-plan={plan.mode}>
          <p className="hint">{MODE[plan.mode]}</p>
          {(plan.mode === 'positional' || plan.mode === 'labelled') && (
            <div className="ms-start">
              {plan.mode === 'positional' && (
                <label className="fld">
                  <span>Parte dalla misura</span>
                  <select className="sel" value={row} onChange={(e) => setRow(e.target.value)} data-ms-start-row>
                    {editIds.map((id) => (<option key={id} value={id}>{rowLabel(id)}</option>))}
                  </select>
                </label>
              )}
              <label className="fld">
                <span>Della data</span>
                <input className="inp" type="date" value={date} max="2100-12-31" onChange={(e) => setDate(e.target.value)} data-ms-start-date />
              </label>
            </div>
          )}
          <p className={cx('ms-res', !plan.count && 'bad')} data-ms-summary>{pasteSummary(plan)}</p>
          {plan.newDates.length > 0 && <p className="hint">Nuove date: {plan.newDates.map(itDate).join(', ')}</p>}
          {plan.count > 0 && (
            <div className="mt-sc ms-prev">
              <table>
                <thead>
                  <tr>
                    <th className="mt-l">Anteprima</th>
                    {pd.map((d) => (<th key={d}>{itDate(d)}</th>))}
                  </tr>
                </thead>
                <tbody>
                  {ids.slice(0, 14).map((id) => (
                    <tr key={id}>
                      <th className="mt-l">{rowLabel(id)}</th>
                      {pd.map((d) => (<td key={d} className="mt-cv">{at[`${d}|${id}`] || ''}</td>))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {(ids.length > 14 || plan.dates.length > 8) && <p className="hint">Anteprima parziale: verranno inseriti tutti i valori.</p>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- finestra di riserva per copiare a mano
function CopyDialog({ text, onClose }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) { ref.current.focus(); ref.current.select(); } }, []);
  return (
    <Modal title="Copia la tabella" onClose={onClose} foot={<button type="button" className="btn primary" onClick={onClose}>Chiudi</button>}>
      <p className="para">Il programma non può scrivere negli appunti da qui. Il testo è già selezionato: premi <kbd>Ctrl</kbd>+<kbd>C</kbd> (su Mac <kbd>⌘</kbd>+<kbd>C</kbd>) e incollalo in Excel.</p>
      <textarea ref={ref} className="inp ms-pt" rows={10} readOnly value={text} spellCheck={false} data-ms-copy-text />
    </Modal>
  );
}

// ---------------------------------------------------------------- la pagina
export function Misure({ p, prac, onSave, onBack, onReport }) {
  const a = useMemo(() => normAnam(p.anam), [p.anam]);
  const sex = a.sex === 'F' || a.sex === 'M' ? a.sex : '';
  const ctx = useMemo(() => ({ height: parseNum(a.height), sex, born: a.born }), [a.height, sex, a.born]);
  const m = useMemo(() => normMeas(p.meas), [p.meas]);
  // ultimo stato scritto da questa pagina: serve se due modifiche arrivano prima che il paziente sia stato riletto
  const latest = useRef(m);
  const seen = useRef(p.meas);
  if (seen.current !== p.meas) { seen.current = p.meas; latest.current = m; }
  const hist = useRef([]);
  const [hn, setHn] = useState(0);
  const commit = useCallback((next, track = true) => {
    if (track) {
      hist.current.push(latest.current);
      if (hist.current.length > 40) hist.current.shift();
    }
    latest.current = next;
    onSave(next);
    setHn(hist.current.length);
  }, [onSave]);
  const undo = useCallback(() => {
    const prev = hist.current.pop();
    if (!prev) return false;
    latest.current = prev;
    onSave(prev);
    setHn(hist.current.length);
    return true;
  }, [onSave]);

  // ---- date e righe
  const [extra, setExtra] = useState(() => (normMeas(p.meas).rows.length ? [] : [todayIso()]));
  const [nd, setNd] = useState(todayIso);
  const dates = useMemo(() => [...new Set([...m.rows.map((r) => r.d), ...extra])].sort(), [m, extra]);
  const byD = useMemo(() => Object.fromEntries(m.rows.map((r) => [r.d, r])), [m]);
  const groups = useMemo(() => layoutOf(sex), [sex]);
  const editIds = useMemo(() => groups.flatMap((g) => g.ids), [groups]);
  const calcIds = useMemo(() => CALC_LAYOUT.flatMap((g) => g.ids), []);
  const rowIds = useMemo(() => [...editIds, ...calcIds], [editIds, calcIds]);
  const nEdit = editIds.length;
  const lastC = dates.length - 1;
  const jp3 = new Set(JP3_SITES[sex] || []);

  const valText = (d, id) => (byD[d] && byD[d].v[id] != null ? numText(byD[d].v[id]) : '');
  const calcText = (d, id) => {
    const v = valueAt(byD[d], id, ctx);
    return v == null ? '' : fmt(v, metaOf(id).dec);
  };
  const cellAt = (r, c) => (r < nEdit ? valText(dates[c], rowIds[r]) : calcText(dates[c], rowIds[r]));
  // intervalli di riferimento: colore della cella (1 = arancione, 2 = rosso) e fumetto «i»
  const ageOn = (d) => (a.born ? ageAt(a.born, d) : null);
  const lvAt = (d, id) => {
    const row = byD[d];
    if (!row) return 0;
    const v = rowIds.indexOf(id) < nEdit ? row.v[id] : valueAt(row, id, ctx);
    return v == null ? 0 : levelOf(id, v, { sex, age: ageOn(d), height: ctx.height });
  };
  const [tip, setTip] = useState(null);
  const showTip = (e, id) => {
    const ref = refOf(id, { sex, age: ageOn(dates[lastC]), height: ctx.height });
    if (!ref) return;
    const b = e.currentTarget.getBoundingClientRect();
    setTip({ id, title: metaOf(id).label, lines: ref.lines, x: Math.max(8, Math.min(b.right + 10, window.innerWidth - 360)), y: Math.max(8, Math.min(b.top - 8, window.innerHeight - 300)) });
  };
  const headSel = useRef(null); // colonna scelta dall'intestazione (serve per cambiare la data incollandone una)

  // ---- selezione
  const [sel, setSel] = useState(null); // { a: {r,c}, f: {r,c} }
  const rect = sel ? { r1: Math.min(sel.a.r, sel.f.r), r2: Math.max(sel.a.r, sel.f.r), c1: Math.min(sel.a.c, sel.f.c), c2: Math.max(sel.a.c, sel.f.c) } : null;
  const multi = !!rect && (rect.r1 !== rect.r2 || rect.c1 !== rect.c2);
  const wrap = useRef(null);
  const scroller = useRef(null);
  const dragging = useRef(false);
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    const up = () => { dragging.current = false; setDrag(false); };
    document.addEventListener('mouseup', up);
    return () => document.removeEventListener('mouseup', up);
  }, []);
  // all'apertura si vedono le date più recenti
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const inputAt = (r, c) => (wrap.current ? wrap.current.querySelector(`[data-mt-cell][data-mr="${r}"][data-mc="${c}"]`) : null);
  const focusInput = (r, c) => {
    const el = inputAt(r, c);
    if (el) { el.focus({ preventScroll: false }); if (el.select) el.select(); }
    return el;
  };
  const clampR = (r) => Math.max(0, Math.min(rowIds.length - 1, r));
  const clampC = (c) => Math.max(0, Math.min(lastC, c));
  const focusWrap = () => {
    const ae = document.activeElement;
    if (ae && ae.tagName === 'INPUT' && wrap.current && wrap.current.contains(ae)) ae.blur();
    if (wrap.current) wrap.current.focus({ preventScroll: true });
    try { window.getSelection().removeAllRanges(); } catch (e) { /* nessuna selezione */ }
  };

  // ---- scrittura
  const cellsOf = (rc, onlyEdit = true) => {
    const out = [];
    for (let r = rc.r1; r <= rc.r2; r++) {
      if (onlyEdit && r >= nEdit) continue;
      for (let c = rc.c1; c <= rc.c2; c++) out.push({ r, c, d: dates[c], id: rowIds[r] });
    }
    return out;
  };
  // applica molti valori insieme: un solo salvataggio e un solo passo di «Annulla»
  const applyWrites = (writes) => {
    const byDate = new Map();
    for (const w of writes) {
      if (!byDate.has(w.d)) byDate.set(w.d, {});
      byDate.get(w.d)[w.id] = w.text;
    }
    let next = latest.current;
    for (const [d, v] of byDate) next = upsertRow(next, { d, v });
    commit(next);
  };
  const commitCell = (d, id, text) => {
    const chk = checkCell(id, text);
    if (chk.bad) return chk;
    const cur = valText(d, id);
    const nxt = chk.empty ? '' : numText(chk.n);
    if (nxt === cur) return {};
    commit(upsertRow(latest.current, { d, v: { [id]: nxt } }));
    return {};
  };
  const undoToast = (msg) => toast(msg, { action: { label: 'Annulla', run: () => undo() } });
  const clearSel = () => {
    if (!rect) return;
    const ws = cellsOf(rect).filter((x) => valText(x.d, x.id) !== '').map((x) => ({ d: x.d, id: x.id, text: '' }));
    if (!ws.length) return;
    applyWrites(ws);
    undoToast(`Cancellati ${ws.length} ${ws.length === 1 ? 'valore' : 'valori'}`);
  };

  const api = useRef({});
  api.current = {
    commitCell,
    focusCell: (r, c) => { headSel.current = null; setSel((s) => (s && multi && rect && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2 ? s : { a: { r, c }, f: { r, c } })); },
    typing: (r, c) => { headSel.current = null; setSel({ a: { r, c }, f: { r, c } }); },
    collapse: () => setSel((s) => (s ? { a: s.a, f: s.a } : s)),
    move: (r, c) => {
      let rr = r;
      let cc = c;
      if (rr > nEdit - 1) { if (cc < lastC && r === nEdit) { rr = 0; cc = c + 1; } else rr = nEdit - 1; }
      rr = Math.max(0, rr);
      cc = clampC(cc);
      focusInput(rr, cc);
    },
    extend: (r, c) => {
      const s = sel || { a: { r: 0, c: 0 }, f: { r: 0, c: 0 } };
      const f = { r: clampR(r), c: clampC(c) };
      setSel({ a: s.a, f });
      if (f.r !== s.a.r || f.c !== s.a.c) { /* resta il focus nella cella di partenza: così la tastiera continua a funzionare */ }
    },
    down: (e, r, c) => {
      if (e.button !== 0) return;
      if (e.shiftKey && sel) {
        e.preventDefault();
        setSel({ a: sel.a, f: { r, c } });
        focusWrap();
        return;
      }
      headSel.current = null;
      setSel({ a: { r, c }, f: { r, c } });
      dragging.current = true;
      setDrag(true);
      if (r >= nEdit) { e.preventDefault(); focusWrap(); }
    },
    enter: (r, c) => {
      if (!dragging.current || !sel) return;
      if (sel.f.r === r && sel.f.c === c) return;
      setSel({ a: sel.a, f: { r, c } });
      if (r !== sel.a.r || c !== sel.a.c) focusWrap();
    },
  };

  const selectRow = (r) => { headSel.current = null; setSel({ a: { r, c: 0 }, f: { r, c: Math.max(0, lastC) } }); focusWrap(); };
  const selectCol = (c) => { headSel.current = c; setSel({ a: { r: 0, c }, f: { r: rowIds.length - 1, c } }); focusWrap(); };
  const selectAll = () => { headSel.current = null; setSel({ a: { r: 0, c: 0 }, f: { r: rowIds.length - 1, c: Math.max(0, lastC) } }); focusWrap(); };

  const selText = (rc) => {
    const lines = [];
    for (let r = rc.r1; r <= rc.r2; r++) {
      const cells = [];
      for (let c = rc.c1; c <= rc.c2; c++) cells.push(cellAt(r, c));
      lines.push(cells.join('\t'));
    }
    return lines.join('\n');
  };
  const scrollEnd = () => requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; });
  const doPaste = (text, anchor) => {
    const groupId = (groups.find((g) => g.ids.includes(editIds[anchor.row])) || {}).id || '';
    const plan = planPaste({ text, anchor, rows: editIds, cols: dates, sex, anchorGroup: groupId });
    if (!plan) { toast('Gli appunti sono vuoti'); return; }
    if (!plan.count) { toast(pasteSummary(plan), { tone: 'bad' }); return; }
    applyWrites(plan.writes);
    if (plan.newDates.length) scrollEnd();
    undoToast(pasteSummary(plan));
  };
  const onCopy = (e) => {
    if (!rect) return;
    if (!multi) {
      const t = e.target;
      if (t && t.tagName === 'INPUT' && t.selectionStart !== t.selectionEnd && !(t.selectionStart === 0 && t.selectionEnd === t.value.length)) return; // testo scelto dentro la cella
      if (t && t.tagName === 'INPUT' && t.dataset.dirty === '1') return; // sta scrivendo: copia normale
    }
    e.clipboardData.setData('text/plain', selText(rect));
    e.preventDefault();
  };
  const onCut = (e) => {
    if (!rect) return;
    const t = e.target;
    if (!multi && t && t.tagName === 'INPUT' && (t.dataset.dirty === '1' || (t.selectionStart !== t.selectionEnd && !(t.selectionStart === 0 && t.selectionEnd === t.value.length)))) return;
    e.clipboardData.setData('text/plain', selText(rect));
    e.preventDefault();
    clearSel();
  };
  // date incollate (anche con «Misura» davanti, come nella riga d'intestazione della tabella): una sola data su una colonna scelta dall'intestazione
  // ne cambia la data, altrimenti le date diventano nuove colonne
  const pasteDates = (ds) => {
    const col = headSel.current;
    if (ds.length === 1 && col != null && dates[col] != null) {
      const oldD = dates[col];
      const to = ds[0];
      if (to === oldD) { toast('È già la data di questa colonna'); return; }
      if (dates.includes(to)) { toast('Quella data c’è già nella tabella', { tone: 'bad' }); return; }
      const row = byD[oldD];
      setSel(null);
      headSel.current = null;
      if (row) {
        commit(upsertRow(latest.current, { id: row.id, d: to, v: row.v, n: row.n }));
        undoToast(`Visita spostata dal ${itDate(oldD)} al ${itDate(to)}`);
      } else {
        setExtra((x) => x.map((e) => (e === oldD ? to : e)));
        toast(`Colonna spostata al ${itDate(to)}`);
      }
      return;
    }
    const fresh = ds.filter((d) => !dates.includes(d));
    if (!fresh.length) { toast(ds.length === 1 ? 'Quella data c’è già nella tabella' : 'Le date ci sono già nella tabella'); return; }
    setExtra((x) => [...new Set([...x, ...fresh])]);
    scrollEnd();
    toast(`${fresh.length === 1 ? 'Aggiunta 1 colonna' : `Aggiunte ${fresh.length} colonne`}: ora incolla o scrivi i valori`);
  };
  const onPaste = (e) => {
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    if (!text) return;
    const onlyDates = parseDatesOnly(text);
    if (onlyDates) { e.preventDefault(); pasteDates(onlyDates); return; }
    if (!rect) return;
    const single = !/[\t\r\n]/.test(text.trim());
    if (single && !multi) return; // un solo valore in una sola cella: incolla normale
    e.preventDefault();
    if (rect.r1 >= nEdit) { toast('Seleziona una cella delle misure: i risultati si calcolano da soli', { tone: 'bad' }); return; }
    if (single) { // un solo valore su più celle: riempie tutta la selezione
      const ws = [];
      let bad = 0;
      for (const x of cellsOf(rect)) {
        const chk = checkCell(x.id, text);
        if (chk.n != null) ws.push({ d: x.d, id: x.id, text: numText(chk.n) });
        else if (chk.bad) bad++;
      }
      if (!ws.length) { toast(bad ? 'Il valore non è valido per queste misure' : 'Gli appunti sono vuoti', { tone: 'bad' }); return; }
      applyWrites(ws);
      undoToast(`Inserito il valore in ${ws.length} celle`);
      return;
    }
    doPaste(text, { row: rect.r1, col: rect.c1 });
  };
  const onKey = (e) => {
    const t = e.target;
    const inInput = t && t.tagName === 'INPUT';
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
      if (inInput && t.dataset.dirty === '1') return; // annulla la digitazione
      if (hist.current.length) { e.preventDefault(); undo(); toast('Annullato'); }
      return;
    }
    if (inInput && !multi) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!rect) return;
      e.preventDefault();
      clearSel();
      return;
    }
    if (!inInput && rect) { // il focus è sulla tabella (dopo aver trascinato): la tastiera lavora sulla cella di partenza
      const k = e.key;
      const aa = sel.a;
      if (mod && (k === 'a' || k === 'A')) { e.preventDefault(); selectAll(); return; }
      if (k === 'Escape') { e.preventDefault(); setSel({ a: aa, f: aa }); focusInput(Math.min(aa.r, nEdit - 1), aa.c); return; }
      if (k === 'Enter') { e.preventDefault(); if (aa.r < nEdit) { setSel({ a: aa, f: aa }); focusInput(aa.r, aa.c); } return; }
      const dir = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[k];
      if (dir) {
        e.preventDefault();
        if (e.shiftKey) setSel({ a: aa, f: { r: clampR(sel.f.r + dir[0]), c: clampC(sel.f.c + dir[1]) } });
        else { const nr = Math.min(clampR(aa.r + dir[0]), nEdit - 1); const nc = clampC(aa.c + dir[1]); setSel({ a: { r: nr, c: nc }, f: { r: nr, c: nc } }); focusInput(nr, nc); }
        return;
      }
      if (!mod && k.length === 1 && aa.r < nEdit) { // si comincia a scrivere: si passa alla cella di partenza
        setSel({ a: aa, f: aa });
        const el = focusInput(aa.r, aa.c);
        if (el) el.value = '';
      }
    }
  };

  // ---- colonne, copia, incolla
  const addCol = () => {
    if (!nd || !/^\d{4}-\d{2}-\d{2}$/.test(nd)) { toast('Scegli una data valida', { tone: 'bad' }); return; }
    if (dates.includes(nd)) { toast('Quella data c’è già'); return; }
    setExtra((x) => [...x, nd]);
    scrollEnd();
    setTimeout(() => { const c = [...dates, nd].sort().indexOf(nd); focusInput(0, c); }, 60);
  };
  const [pasteOpen, setPasteOpen] = useState(false);
  const [copyBox, setCopyBox] = useState(null);
  const copyAll = async () => {
    const text = tableTSV({ dates, ids: rowIds, cellText: (d, id) => (rowIds.indexOf(id) < nEdit ? valText(d, id) : calcText(d, id)) });
    if (await copyText(text)) toast('Tabella copiata: incollala in Excel');
    else setCopyBox(text);
  };
  const startCell = rect && rect.r1 < nEdit ? { row: editIds[rect.r1], date: dates[rect.c1] } : { row: editIds[0], date: dates[lastC] || todayIso() };

  const missing = [];
  if (!sex) missing.push('il sesso');
  if (!a.born) missing.push('la data di nascita');
  if (!ctx.height) missing.push('l’altezza');
  const hasPl = dates.some((d) => SKIN_IDS.some((id) => valText(d, id) !== ''));
  const first = p.first || p.surname || '';

  const colHead = (d, i) => {
    const prev = dates[i - 1];
    const gap = prev ? daysBetween(prev, d) : null;
    // kg di differenza dall'ultima visita con il peso (non per forza quella accanto)
    const kgNow = byD[d] ? byD[d].v.peso : null;
    let kgPrev = null;
    for (let j = i - 1; j >= 0 && kgPrev == null; j--) if (byD[dates[j]] && byD[dates[j]].v.peso != null) kgPrev = { d: dates[j], v: byD[dates[j]].v.peso };
    const dKg = kgNow != null && kgPrev ? kgNow - kgPrev.v : null;
    const age = a.born && /^\d{4}-\d{2}-\d{2}$/.test(a.born) ? Math.floor(daysBetween(a.born, d) / 365.25) : null;
    return (
      <th key={d} className={cx('mt-d', byD[d] ? '' : 'mt-new', rect && multi === false && rect.c1 === i && 'cur')} data-mt-head={d}>
        <button type="button" className="mt-hd" onClick={() => selectCol(i)} title="Seleziona tutta la colonna (poi Canc la svuota, Ctrl+C la copia)">
          <b>{itDate(d)}</b>
          {gap != null && <small title={`${gap} giorni dopo la visita precedente`} data-mt-gap>+{gap} g</small>}
          {dKg != null && <small className={cx('mt-dkg', dKg < 0 && 'mt-dkg-lo', dKg > 0 && 'mt-dkg-hi')} title={`Peso rispetto al ${itDate(kgPrev.d)} (${fmt(kgPrev.v, 1)} kg)`} data-mt-dkg>{fmtSigned(dKg, 1)} kg</small>}
          {age != null && age >= 0 && age < 120 && <small>{age} anni</small>}
        </button>
      </th>
    );
  };

  const rowHead = (r, id) => {
    const mt = metaOf(id);
    const info = !!refOf(id, { sex });
    const tags = [];
    if (SKIN_IDS.includes(id)) tags.push('7 pt');
    if (jp3.has(id)) tags.push('3 pt');
    return (
      <th className="mt-l" scope="row">
        <div className="mt-rw">
        <button type="button" className="mt-rh" onClick={() => selectRow(r)} title={mt.hint || 'Seleziona tutta la riga'}>
          <span>{mt.label}</span>
          {mt.unit && <small>{mt.unit}</small>}
          {tags.map((t) => (<i key={t} className={cx('mt-tag', t === '3 pt' && 'k3')}>{t}</i>))}
        </button>
        {info && <span className="mt-i" tabIndex={0} role="img" aria-label={`Valori di riferimento: ${mt.label}`} data-mt-info={id} onMouseEnter={(e) => showTip(e, id)} onMouseLeave={() => setTip(null)} onFocus={(e) => showTip(e, id)} onBlur={() => setTip(null)}>i</span>}
        </div>
      </th>
    );
  };

  let ri = -1;
  return (
    <div className="msp" data-ms>
      <div className="ms-top">
        <button type="button" className="back" onClick={onBack} data-ms-back><Ic n="left" s={15} /> Anamnesi</button>
        <div className="ms-title">
          <h2><Ic n="ruler" s={18} /> Misurazioni{first ? ` di ${first}` : ''}</h2>
          <p className="hint">Una colonna per ogni data, una riga per ogni misura. I valori si salvano da soli e vanno nei grafici dell’Andamento e nel foglio Excel.</p>
        </div>
        <nav className="ms-nav" aria-label="Sezioni della pagina">
          <a href="#ms-tab" onClick={(e) => { e.preventDefault(); document.getElementById('ms-tab').scrollIntoView({ behavior: 'smooth' }); }}>Tabella</a>
          <a href="#ms-cmp" onClick={(e) => { e.preventDefault(); document.getElementById('ms-cmp').scrollIntoView({ behavior: 'smooth' }); }}>Da una visita all’altra</a>
          <a href="#ms-ch" onClick={(e) => { e.preventDefault(); document.getElementById('ms-ch').scrollIntoView({ behavior: 'smooth' }); }}>Grafici per il paziente</a>
        </nav>
      </div>

      {missing.length > 0 && (
        <div className="callout warn" data-ms-missing>
          <Ic n="alert" s={14} />
          <div>
            Nell’anamnesi mancano {missing.join(', ')}: senza, alcuni calcoli restano vuoti (formule delle pliche, BMI, rapporti).{' '}
            <button type="button" className="link" onClick={onBack}>Vai all’anamnesi</button>
          </div>
        </div>
      )}

      <section className="card" id="ms-tab" data-ms-table>
        <div className="mt-top">
          <label className="fld">
            <span>Nuova data</span>
            <input className="inp" type="date" value={nd} max={todayIso()} onChange={(e) => setNd(e.target.value)} data-f="mt-date" />
          </label>
          <button type="button" className="btn sm" onClick={addCol} data-mt-add><Ic n="plus" s={13} /> Aggiungi colonna</button>
          <span className="sp" />
          <button type="button" className="btn sm" onClick={() => { undo(); toast('Annullato'); }} disabled={!hn} data-ms-undo title="Annulla l’ultima modifica (Ctrl+Z)"><Ic n="reset" s={13} /> Annulla</button>
          <button type="button" className="btn sm" onClick={() => setPasteOpen(true)} data-ms-paste><Ic n="upload" s={13} /> Incolla da Excel…</button>
          <button type="button" className="btn sm" onClick={copyAll} disabled={!dates.length} data-ms-copy><Ic n="copy" s={13} /> Copia tabella</button>
        </div>
        <div
          className={cx('mt', drag && 'dragging')}
          data-meas-table
          ref={wrap}
          tabIndex={-1}
          onCopy={onCopy}
          onCut={onCut}
          onPaste={onPaste}
          onKeyDown={onKey}
        >
          <div className="mt-sc" ref={scroller}>
            <table>
              <thead>
                <tr>
                  <th className="mt-l mt-corner"><button type="button" className="mt-rh" onClick={selectAll} title="Seleziona tutta la tabella" data-ms-all>Misura</button></th>
                  {dates.map(colHead)}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.id}>
                    <tr className="mt-g"><th colSpan={dates.length + 1}>{g.title}</th></tr>
                    {g.ids.map((id) => {
                      ri += 1;
                      const r = ri;
                      return (
                        <tr key={id} data-mt-row={id}>
                          {rowHead(r, id)}
                          {dates.map((d, c) => (
                            <Cell key={d + id} r={r} c={c} id={id} d={d} label={metaOf(id).label} value={valText(d, id)} lv={lvAt(d, id)}
                              sel={!!rect && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2 && (multi || false)}
                              active={!!sel && sel.a.r === r && sel.a.c === c}
                              api={api} />
                          ))}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
                {CALC_LAYOUT.map((g) => (
                  <Fragment key={g.id}>
                    <tr className="mt-g"><th colSpan={dates.length + 1}>{g.title}</th></tr>
                    {g.ids.map((id) => {
                      ri += 1;
                      const r = ri;
                      const mt = metaOf(id);
                      return (
                        <tr key={id} className="mt-c" data-mt-calc={id}>
                          <th className="mt-l" scope="row">
                            <div className="mt-rw">
                            <button type="button" className="mt-rh" onClick={() => selectRow(r)} title={mt.needs ? `Serve: ${mt.needs}` : ''}>
                              <span>{mt.label}</span>{mt.unit && <small>{mt.unit}</small>}
                            </button>
                            {refOf(id, { sex }) && <span className="mt-i" tabIndex={0} role="img" aria-label={`Valori di riferimento: ${mt.label}`} data-mt-info={id} onMouseEnter={(e) => showTip(e, id)} onMouseLeave={() => setTip(null)} onFocus={(e) => showTip(e, id)} onBlur={() => setTip(null)}>i</span>}
                            </div>
                          </th>
                          {dates.map((d, c) => (
                            <CalcCell key={d + id} r={r} c={c} text={calcText(d, id)} lv={lvAt(d, id)} title={mt.needs ? `Serve: ${mt.needs}` : ''}
                              sel={!!rect && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2 && multi} api={api} />
                          ))}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="hint mt-leg" data-mt-legend>
          <i className="lg lv1" /> da tenere d’occhio <i className="lg lv2" /> dove intervenire · passa il cursore su <b className="mt-i st">i</b> per i valori di riferimento
        </p>
        <details className="ms-how" data-ms-how>
          <summary>Come si calcolano le percentuali di grasso <em>(stima del grasso totale, non solo di quello sottocutaneo)</em></summary>
          <p>
            Le pliche misurano il <b>grasso sottocutaneo</b>. Le equazioni di Jackson &amp; Pollock (a 7 o 3 siti) trasformano la somma delle pliche in <b>densità corporea</b>; da questa, con la formula di Siri (495/D − 450) o di Brozek (457/D − 414,2), si ottiene la <b>% di grasso corporeo totale</b>.
            Il risultato non è quindi «grasso sottocutaneo» ma una stima dell’<b>intero comparto adiposo</b>, con un margine d’errore di alcuni punti percentuali: conta soprattutto il confronto nel tempo, con lo stesso operatore e lo stesso strumento.
          </p>
          <ul>
            <li><b>3 pliche (JP)</b>: uomo pettorale, addominale, coscia · donna coscia, tricipite, soprailiaca.</li>
            <li><b>7 pliche (JP)</b>: pettorale, ascellare, tricipite, sottoscapolare, addominale, soprailiaca, coscia.</li>
            <li>L’età è quella alla data di ogni controllo (dalla data di nascita nell’anamnesi). Una <b>massa grassa misurata</b> (bioimpedenza, adipometro) ha la precedenza sulle stime nelle righe «% di grasso usata nei calcoli», massa grassa e massa magra.</li>
          </ul>
          {!hasPl && <p className="hint">Inserisci le pliche per vedere le percentuali di grasso.</p>}
        </details>
      </section>

      <Confronto m={m} ctx={ctx} a={a} byD={byD} onGoal={(t) => commit(setGoal(latest.current, 'peso', t))} />
      <Grafici m={m} ctx={ctx} p={p} prac={prac} onReport={onReport} />

      {tip && (
        <div className="mt-tip" role="tooltip" style={{ left: tip.x, top: tip.y }} data-mt-tip={tip.id}>
          <b>{tip.title}</b>
          {tip.lines.map((x, i) => (x.h ? <em key={i}>{x.h}</em> : x.n ? <small key={i}>{x.n}</small> : <span key={i} className={'tl' + x.l}><i />{x.t}</span>))}
        </div>
      )}

      {pasteOpen && (
        <PasteDialog
          onClose={() => setPasteOpen(false)}
          dates={dates}
          editIds={editIds}
          sex={sex}
          groups={groups}
          start={startCell}
          onDates={(ds) => { setPasteOpen(false); pasteDates(ds); }}
          onApply={(plan) => {
            setPasteOpen(false);
            applyWrites(plan.writes);
            if (plan.newDates.length) scrollEnd();
            undoToast(pasteSummary(plan));
          }}
        />
      )}
      {copyBox && <CopyDialog text={copyBox} onClose={() => setCopyBox(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------- da una visita all'altra
function Confronto({ m, ctx, a, byD, onGoal }) {
  const rows = m.rows;
  const [pair, setPair] = useState(null);
  const n = rows.length;
  const dflt = n >= 2 ? { from: rows[n - 2].d, to: rows[n - 1].d } : null;
  const ok = pair && byD[pair.from] && byD[pair.to];
  const cur = ok ? pair : dflt;
  const [f, t] = cur ? (cur.from <= cur.to ? [cur.from, cur.to] : [cur.to, cur.from]) : [null, null];
  const cmp = cur && f !== t ? compareRows(byD[f], byD[t], ctx) : null;
  const w = cmp && cmp.items.find((i) => i.id === 'peso');
  const opt = (r) => `${itDate(r.d)}${r.v.peso != null ? ` · ${fmt(r.v.peso, 1)} kg` : ''}`;
  const gm = goalRateMonth(a.en);
  const steps = useMemo(() => weightSteps(m), [m]);
  const series = useMemo(() => seriesAt(m, 'peso', ctx), [m, ctx]);
  const tr = useMemo(() => trendOf(series), [series]);
  const goal = m.goals && m.goals.peso != null ? m.goals.peso : null;
  const eta = tr && goal != null && series.length ? etaToGoal(tr, goal, series[series.length - 1].d) : null;
  const coh = tr ? (tr.r2 >= 0.8 ? 'alta' : tr.r2 >= 0.5 ? 'media' : 'bassa') : '';
  const arrow = (d) => (d > 0 ? '↑' : d < 0 ? '↓' : '=');
  let ratio = null;
  if (w && cmp.rate && gm != null) ratio = cmp.rate.perMonth / gm;

  return (
    <section className="card" id="ms-cmp" data-ms-cmp>
      <h2><Ic n="trend" s={16} /> Da una visita all’altra</h2>
      {n < 2 ? (
        <p className="hint">Servono almeno due controlli con date diverse per vedere quanto è cambiato: aggiungi una colonna nella tabella.</p>
      ) : (
        <>
          <div className="cmp-pick">
            <label className="fld">
              <span>Da</span>
              <select className="sel" value={f} onChange={(e) => setPair({ from: e.target.value, to: t })} data-cmp-from>
                {rows.map((r) => (<option key={r.d} value={r.d}>{opt(r)}</option>))}
              </select>
            </label>
            <label className="fld">
              <span>A</span>
              <select className="sel" value={t} onChange={(e) => setPair({ from: f, to: e.target.value })} data-cmp-to>
                {rows.map((r) => (<option key={r.d} value={r.d}>{opt(r)}</option>))}
              </select>
            </label>
            <div className="cmp-q">
              <button type="button" className="btn sm" onClick={() => setPair({ from: rows[n - 2].d, to: rows[n - 1].d })} data-cmp-last>Ultime due visite</button>
              <button type="button" className="btn sm" onClick={() => setPair({ from: rows[0].d, to: rows[n - 1].d })} data-cmp-all>Dall’inizio a oggi</button>
            </div>
          </div>
          {!cmp ? (
            <p className="hint">Scegli due date diverse.</p>
          ) : (
            <>
              <p className="cmp-lead" data-cmp-lead>
                Dal <b>{itDate(f)}</b> al <b>{itDate(t)}</b>: <b>{cmp.days} {cmp.days === 1 ? 'giorno' : 'giorni'}</b> ({spanText(cmp.days)}).
              </p>
              {w ? (
                <div className="cmp-w" data-cmp-weight>
                  <div className="cmp-big">
                    <small>Peso</small>
                    <b>{fmt(w.a, 1)} → {fmt(w.b, 1)} kg</b>
                    <em className={cx(w.delta < 0 ? 'cmp-dn' : w.delta > 0 ? 'cmp-up' : '')}>{fmtSigned(w.delta, 1)} kg{w.pct != null ? ` (${fmtSigned(w.pct, 1)} %)` : ''}</em>
                  </div>
                  {cmp.rate && (
                    <div className="cmp-big">
                      <small>Ritmo</small>
                      <b data-cmp-rate>{fmtSigned(cmp.rate.perWeek, 2)} kg a settimana</b>
                      <em>{fmtSigned(cmp.rate.perMonth, 1)} kg al mese{cmp.rate.pctWeek != null ? ` · ${fmtSigned(cmp.rate.pctWeek, 2)} % del peso a settimana` : ''}</em>
                    </div>
                  )}
                  {gm != null && cmp.rate && (
                    <div className="cmp-big" data-cmp-goal>
                      <small>Obiettivo dell’anamnesi</small>
                      <b>{fmtSigned(gm, 1)} kg al mese</b>
                      <em>{ratio != null && ratio > 0 ? `ritmo reale al ${Math.round(ratio * 100)} % dell’obiettivo` : 'il peso va nella direzione opposta'}</em>
                    </div>
                  )}
                </div>
              ) : (
                <p className="hint">In una delle due date manca il peso: non si può calcolare la variazione di peso.</p>
              )}
              {cmp.days < 14 && w && <p className="hint">Su meno di due settimane il ritmo è poco affidabile: il peso oscilla anche di 1–2 kg da un giorno all’altro per liquidi e sale.</p>}
              <div className="mt-sc cmp-t">
                <table>
                  <thead>
                    <tr><th className="mt-l">Misura</th><th>{itDate(f)}</th><th>{itDate(t)}</th><th>Differenza</th><th>%</th></tr>
                  </thead>
                  <tbody>
                    {cmp.items.map((i) => (
                      <tr key={i.id} data-cmp-row={i.id}>
                        <th className="mt-l" scope="row">{i.label}{i.unit ? <small> {i.unit}</small> : null}</th>
                        <td>{fmt(i.a, i.dec)}</td>
                        <td>{fmt(i.b, i.dec)}</td>
                        <td className={cx('cmp-d', i.delta < 0 ? 'cmp-dn' : i.delta > 0 ? 'cmp-up' : '')}><b>{arrow(i.delta)} {fmtSigned(i.delta, i.dec)}</b></td>
                        <td className="cmp-p">{i.pct != null ? fmtSigned(i.pct, 1) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {cmp.items.some((i) => ['fatBest', 'fatKg', 'leanKg'].includes(i.id)) && <p className="hint">Percentuale di grasso, massa grassa e massa magra sono stime (con margine d’errore): conta il confronto nel tempo con lo stesso metodo.</p>}
            </>
          )}
        </>
      )}

      {steps.length > 0 && (
        <div className="cmp-steps" data-cmp-steps>
          <h3>Peso visita per visita</h3>
          <div className="mt-sc cmp-t">
            <table>
              <thead>
                <tr><th className="mt-l">Data</th><th>Peso (kg)</th><th>Dalla visita prima</th><th>Giorni</th><th>kg a settimana</th><th>Dalla prima visita</th></tr>
              </thead>
              <tbody>
                {steps.map((s) => (
                  <tr key={s.d}>
                    <th className="mt-l" scope="row">{itDate(s.d)}</th>
                    <td><b>{fmt(s.v, 1)}</b></td>
                    <td className={cx('cmp-d', s.delta < 0 ? 'cmp-dn' : s.delta > 0 ? 'cmp-up' : '')}>{s.delta != null ? fmtSigned(s.delta, 1) : '—'}</td>
                    <td>{s.days != null ? s.days : '—'}</td>
                    <td>{s.perWeek != null ? fmtSigned(s.perWeek, 2) : '—'}</td>
                    <td className={cx('cmp-d', s.fromFirst < 0 ? 'cmp-dn' : s.fromFirst > 0 ? 'cmp-up' : '')}>{s.fromFirst != null ? `${fmtSigned(s.fromFirst, 1)}${s.pctFirst != null ? ` (${fmtSigned(s.pctFirst, 1)} %)` : ''}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cmp-trend" data-cmp-trend>
            {tr ? (
              <p>
                <b>Tendenza di tutte le pesate</b> ({tr.n} pesate): <b>{fmtSigned(tr.perWeek, 2)} kg a settimana</b> ({fmtSigned(tr.perMonth, 1)} kg al mese) · coerenza {coh}.
                {eta && <> Mantenendo questo ritmo si arriva a <b>{fmt(goal, 1)} kg</b> verso il <b>{itLong(eta.date)}</b> (circa {spanText(eta.days)}): previsione solo indicativa.</>}
              </p>
            ) : (
              <p className="hint">La tendenza compare con almeno tre pesate distribuite su una settimana o più.</p>
            )}
            <label className="fld cmp-goal">
              <span>Peso obiettivo (kg)</span>
              <input key={String(goal)} className="inp" inputMode="decimal" maxLength={6} defaultValue={goal != null ? numText(goal) : ''} onBlur={(e) => onGoal(e.target.value)} data-cmp-goalw placeholder="facoltativo" />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- grafici e relazione per il paziente
function Grafici({ m, ctx, p, prac, onReport }) {
  const rows = m.rows;
  const [from, setFrom] = useState('');
  const [useName, setUseName] = useState(true);
  const [showGoal, setShowGoal] = useState(true);
  const [showTrend, setShowTrend] = useState(true);
  const [off, setOff] = useState(() => new Set());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const fromOk = from && rows.some((r) => r.d === from) ? from : '';
  const last = rows.length ? rows[rows.length - 1].d : '';
  const model = useMemo(() => {
    const md = reportModel(m, ctx, { from: fromOk });
    if (md && !showTrend) md.trend = null;
    return md;
  }, [m, ctx, fromOk, showTrend]);
  const studio = [prac && prac.name, prac && prac.title].filter(Boolean).join(' · ');
  const name = useName ? p.first || '' : '';
  const fullName = useName ? p.full || '' : '';
  const charts = useMemo(() => patientCharts(model, { studio, name, goalWeight: showGoal ? undefined : false }), [model, studio, name, showGoal]);
  const quick = (months) => {
    if (!rows.length) return;
    const lim = addDays(last, -Math.round(months * 30.4375));
    const r = rows.find((x) => x.d >= lim);
    setFrom(r && r.d !== rows[0].d ? r.d : '');
  };
  const fname = (c, ext) => `${useName && p.surname ? slug(p.surname) + (p.first ? '-' + slug(p.first) : '') + '-' : ''}${c}-${last}.${ext}`;
  const chosen = charts.filter((c) => !off.has(c.id));
  const tog = (id) => setOff((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const guard = async (key, fn) => {
    if (busy) return;
    setBusy(key);
    try { await fn(); } catch (e) { toast(e && e.code ? saveMessage(e) : (e && e.message) || 'Operazione non riuscita', { tone: 'bad' }); } finally { setBusy(''); }
  };
  const png = (c) => guard('png:' + c.id, async () => {
    const blob = await svgToPng(c.svg, 2);
    await saveFile(fname(c.id, 'png'), blob);
    toast('Immagine salvata');
  });
  const zipAll = () => guard('zip', async () => {
    const files = [];
    for (const c of chosen) files.push({ name: fname(c.id, 'png'), data: await blobBytes(await svgToPng(c.svg, 2)) });
    await saveFile(cap(`Grafici-${useName && p.surname ? slug(p.surname) + '-' : ''}${last}`, 80) + '.zip', zip(files));
    toast(`${files.length} ${files.length === 1 ? 'immagine salvata' : 'immagini salvate'} (ZIP)`);
  });
  const pdf = () => guard('pdf', async () => {
    const list = chosen.filter((c) => c.id !== 'riepilogo');
    const imgs = [];
    for (const c of list) imgs.push({ id: c.id, title: c.title, png: await blobDataUrl(await svgToPng(c.svg, 2)) });
    const slim = { from: model.from, to: model.to, days: model.days, visits: model.visits, usesSkin: model.usesSkin, tiles: model.tiles.map((t) => ({ ...t, label: plabel(t) })), steps: model.steps, trend: model.trend ? { perWeek: model.trend.perWeek, perMonth: model.trend.perMonth, n: model.trend.n } : null };
    await onReport({ name, fullName, model: slim, charts: imgs, note, file: fname('percorso', 'pdf') });
  });

  return (
    <section className="card" id="ms-ch" data-ms-charts>
      <h2><Ic n="image" s={16} /> Grafici da inviare al paziente</h2>
      {!model ? (
        <p className="hint">Inserisci almeno un controllo nella tabella: i grafici compaiono da soli.</p>
      ) : (
        <>
          <p className="hint">Immagini e relazione contengono solo misure e peso, con l’intestazione del tuo studio: niente anamnesi né patologie. Sono comunque dati sanitari: consegnali solo al paziente.</p>
          <div className="ch-opts">
            <div className="ch-per">
              <span className="ch-l">Periodo</span>
              <div className="pills">
                <button type="button" className={cx('pill', !fromOk && 'on')} onClick={() => setFrom('')} data-ch-per="all">Tutto</button>
                {[12, 6, 3].map((mo) => (<button type="button" key={mo} className="pill" onClick={() => quick(mo)} data-ch-per={mo}>Ultimi {mo} mesi</button>))}
              </div>
              {rows.length > 2 && (
                <select className="sel ch-from" value={fromOk} onChange={(e) => setFrom(e.target.value)} aria-label="Parti dal controllo" data-ch-from>
                  <option value="">Dal primo controllo ({itDate(rows[0].d)})</option>
                  {rows.slice(1, -1).map((r) => (<option key={r.d} value={r.d}>Dal {itDate(r.d)}</option>))}
                </select>
              )}
            </div>
            <div className="ch-chk">
              <label className="chk"><input type="checkbox" checked={useName} onChange={(e) => setUseName(e.target.checked)} data-ch-name /> Scrivi il nome del paziente</label>
              {m.goals && m.goals.peso != null && <label className="chk"><input type="checkbox" checked={showGoal} onChange={(e) => setShowGoal(e.target.checked)} data-ch-goal /> Mostra il peso obiettivo</label>}
              <label className="chk"><input type="checkbox" checked={showTrend} onChange={(e) => setShowTrend(e.target.checked)} data-ch-trend /> Mostra la tendenza del peso</label>
            </div>
          </div>
          <div className="ch-grid">
            {charts.map((c) => (
              <figure key={c.id} className={cx('ch-fig', off.has(c.id) && 'off')} data-ch={c.id}>
                <div className="ch-svg" dangerouslySetInnerHTML={{ __html: c.svg }} />
                <figcaption>
                  <label className="chk"><input type="checkbox" checked={!off.has(c.id)} onChange={() => tog(c.id)} data-ch-pick={c.id} /> {c.title}</label>
                  <button type="button" className="btn sm" onClick={() => png(c)} disabled={!!busy} data-ch-png={c.id}>
                    <Ic n="download" s={13} /> {busy === 'png:' + c.id ? 'Preparo…' : 'PNG'}
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
          {model.tiles.some((t) => t.id === 'peso') === false && <p className="hint">Per il grafico del peso serve almeno una pesata.</p>}
          <label className="fld ch-note">
            <span>Commento per il paziente nel PDF (facoltativo)</span>
            <textarea className="inp" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ad esempio: ottimo lavoro, la vita è scesa di 5 cm. Il peso oscilla: guardiamo la tendenza." data-ch-note />
          </label>
          <div className="ch-act">
            <button type="button" className="btn primary" onClick={pdf} disabled={!!busy || !chosen.length} data-ch-pdf>
              <Ic n="download" s={14} /> {busy === 'pdf' ? 'Preparo il PDF…' : 'Relazione per il paziente (PDF)'}
            </button>
            <button type="button" className="btn" onClick={zipAll} disabled={!!busy || !chosen.length} data-ch-zip>
              <Ic n="download" s={14} /> {busy === 'zip' ? 'Preparo le immagini…' : `Scarica ${chosen.length} ${chosen.length === 1 ? 'immagine' : 'immagini'} (ZIP)`}
            </button>
          </div>
          <p className="hint">Il PDF contiene tabella riassuntiva, i grafici spuntati (senza «Riepilogo», già presente come tabella), il peso visita per visita e una nota su come leggere le stime.</p>
        </>
      )}
    </section>
  );
}
