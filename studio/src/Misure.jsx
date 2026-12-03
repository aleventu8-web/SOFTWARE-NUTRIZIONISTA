// Misurazioni del paziente: tabella come nel foglio (righe = misure, colonne = date), calcoli di composizione corporea,
// confronto da una visita all'altra, grafici e relazione da inviare al paziente.
// DATI SANITARI: restano nel record del paziente (solo sul dispositivo). Grafici e PDF contengono solo misure e peso.
import React, { useState, useEffect, useMemo, useRef, useCallback, Fragment } from 'react';
import { Ic, cx, toast } from './ui.jsx';
import { normMeas, upsertRow, setGoal, numText, heightFrom } from '../../src/track.js';
import { normAnam } from '../../src/constraints.js';
import { SKIN, ageAt } from '../../src/body.js';
import {
  layoutOf,
  CALC_LAYOUT,
  JP3_SITES,
  metaOf,
  valueAt,
  planPaste,
  parseDatesOnly,
  refOf,
  levelOf,
  tableTSV,
  pasteSummary,
  checkCell,
  fmt,
  fmtSigned,
  itDate,
  daysBetween,
} from '../../src/misure.js';
import { Cell, CalcCell } from './misure/celle.jsx';
import { PasteDialog } from './misure/incolla.jsx';
import { copyText, CopyDialog } from './misure/copia.jsx';
import { Confronto } from './misure/Confronto.jsx';

const todayIso = () => new Date().toISOString().slice(0, 10);
const SKIN_IDS = SKIN.map(([id]) => id);

// ---------------------------------------------------------------- la pagina
export function Misure({ p, onSave, onBack, onCharts }) {
  const a = useMemo(() => normAnam(p.anam), [p.anam]);
  const sex = a.sex === 'F' || a.sex === 'M' ? a.sex : '';
  const m = useMemo(() => normMeas(p.meas), [p.meas]);
  const ctx = useMemo(() => ({ height: heightFrom(m, a.height), sex, born: a.born }), [m, a.height, sex, a.born]);
  // ultimo stato scritto da questa pagina: serve se due modifiche arrivano prima che il paziente sia stato riletto
  const latest = useRef(m);
  const seen = useRef(p.meas);
  if (seen.current !== p.meas) {
    seen.current = p.meas;
    latest.current = m;
  }
  const hist = useRef([]);
  const [hn, setHn] = useState(0);
  const commit = useCallback(
    (next, track = true) => {
      if (track) {
        hist.current.push(latest.current);
        if (hist.current.length > 40) hist.current.shift();
      }
      latest.current = next;
      onSave(next);
      setHn(hist.current.length);
    },
    [onSave],
  );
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
    setTip({
      id,
      title: metaOf(id).label,
      lines: ref.lines,
      x: Math.max(8, Math.min(b.right + 10, window.innerWidth - 360)),
      y: Math.max(8, Math.min(b.top - 8, window.innerHeight - 300)),
    });
  };
  const headSel = useRef(null); // colonna scelta dall'intestazione (serve per cambiare la data incollandone una)

  // ---- selezione
  const [sel, setSel] = useState(null); // { a: {r,c}, f: {r,c} }
  const rect = sel
    ? {
        r1: Math.min(sel.a.r, sel.f.r),
        r2: Math.max(sel.a.r, sel.f.r),
        c1: Math.min(sel.a.c, sel.f.c),
        c2: Math.max(sel.a.c, sel.f.c),
      }
    : null;
  const multi = !!rect && (rect.r1 !== rect.r2 || rect.c1 !== rect.c2);
  const wrap = useRef(null);
  const scroller = useRef(null);
  const dragging = useRef(false);
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    const up = () => {
      dragging.current = false;
      setDrag(false);
    };
    document.addEventListener('mouseup', up);
    return () => document.removeEventListener('mouseup', up);
  }, []);
  // all'apertura si vedono le date più recenti
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const inputAt = (r, c) =>
    wrap.current ? wrap.current.querySelector(`[data-mt-cell][data-mr="${r}"][data-mc="${c}"]`) : null;
  const focusInput = (r, c) => {
    const el = inputAt(r, c);
    if (el) {
      el.focus({ preventScroll: false });
      if (el.select) el.select();
    }
    return el;
  };
  const clampR = (r) => Math.max(0, Math.min(rowIds.length - 1, r));
  const clampC = (c) => Math.max(0, Math.min(lastC, c));
  const focusWrap = () => {
    const ae = document.activeElement;
    if (ae && ae.tagName === 'INPUT' && wrap.current && wrap.current.contains(ae)) ae.blur();
    if (wrap.current) wrap.current.focus({ preventScroll: true });
    try {
      window.getSelection().removeAllRanges();
    } catch (e) {
      /* nessuna selezione */
    }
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
    const ws = cellsOf(rect)
      .filter((x) => valText(x.d, x.id) !== '')
      .map((x) => ({ d: x.d, id: x.id, text: '' }));
    if (!ws.length) return;
    applyWrites(ws);
    undoToast(`Cancellati ${ws.length} ${ws.length === 1 ? 'valore' : 'valori'}`);
  };

  const api = useRef({});
  api.current = {
    commitCell,
    focusCell: (r, c) => {
      headSel.current = null;
      setSel((s) =>
        s && multi && rect && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2
          ? s
          : { a: { r, c }, f: { r, c } },
      );
    },
    typing: (r, c) => {
      headSel.current = null;
      setSel({ a: { r, c }, f: { r, c } });
    },
    collapse: () => setSel((s) => (s ? { a: s.a, f: s.a } : s)),
    move: (r, c) => {
      let rr = r;
      let cc = c;
      if (rr > nEdit - 1) {
        if (cc < lastC && r === nEdit) {
          rr = 0;
          cc = c + 1;
        } else rr = nEdit - 1;
      }
      rr = Math.max(0, rr);
      cc = clampC(cc);
      focusInput(rr, cc);
    },
    extend: (r, c) => {
      const s = sel || { a: { r: 0, c: 0 }, f: { r: 0, c: 0 } };
      const f = { r: clampR(r), c: clampC(c) };
      setSel({ a: s.a, f });
      if (f.r !== s.a.r || f.c !== s.a.c) {
        /* resta il focus nella cella di partenza: così la tastiera continua a funzionare */
      }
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
      if (r >= nEdit) {
        e.preventDefault();
        focusWrap();
      }
    },
    enter: (r, c) => {
      if (!dragging.current || !sel) return;
      if (sel.f.r === r && sel.f.c === c) return;
      setSel({ a: sel.a, f: { r, c } });
      if (r !== sel.a.r || c !== sel.a.c) focusWrap();
    },
  };

  const selectRow = (r) => {
    headSel.current = null;
    setSel({ a: { r, c: 0 }, f: { r, c: Math.max(0, lastC) } });
    focusWrap();
  };
  const selectCol = (c) => {
    headSel.current = c;
    setSel({ a: { r: 0, c }, f: { r: rowIds.length - 1, c } });
    focusWrap();
  };
  const selectAll = () => {
    headSel.current = null;
    setSel({ a: { r: 0, c: 0 }, f: { r: rowIds.length - 1, c: Math.max(0, lastC) } });
    focusWrap();
  };

  const selText = (rc) => {
    const lines = [];
    for (let r = rc.r1; r <= rc.r2; r++) {
      const cells = [];
      for (let c = rc.c1; c <= rc.c2; c++) cells.push(cellAt(r, c));
      lines.push(cells.join('\t'));
    }
    return lines.join('\n');
  };
  const scrollEnd = () =>
    requestAnimationFrame(() => {
      if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
    });
  const doPaste = (text, anchor) => {
    const groupId = (groups.find((g) => g.ids.includes(editIds[anchor.row])) || {}).id || '';
    const plan = planPaste({ text, anchor, rows: editIds, cols: dates, sex, anchorGroup: groupId });
    if (!plan) {
      toast('Gli appunti sono vuoti');
      return;
    }
    if (!plan.count) {
      toast(pasteSummary(plan), { tone: 'bad' });
      return;
    }
    applyWrites(plan.writes);
    if (plan.newDates.length) scrollEnd();
    undoToast(pasteSummary(plan));
  };
  const onCopy = (e) => {
    if (!rect) return;
    if (!multi) {
      const t = e.target;
      if (
        t &&
        t.tagName === 'INPUT' &&
        t.selectionStart !== t.selectionEnd &&
        !(t.selectionStart === 0 && t.selectionEnd === t.value.length)
      )
        return; // testo scelto dentro la cella
      if (t && t.tagName === 'INPUT' && t.dataset.dirty === '1') return; // sta scrivendo: copia normale
    }
    e.clipboardData.setData('text/plain', selText(rect));
    e.preventDefault();
  };
  const onCut = (e) => {
    if (!rect) return;
    const t = e.target;
    if (
      !multi &&
      t &&
      t.tagName === 'INPUT' &&
      (t.dataset.dirty === '1' ||
        (t.selectionStart !== t.selectionEnd && !(t.selectionStart === 0 && t.selectionEnd === t.value.length)))
    )
      return;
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
      if (to === oldD) {
        toast('È già la data di questa colonna');
        return;
      }
      if (dates.includes(to)) {
        toast('Quella data c’è già nella tabella', { tone: 'bad' });
        return;
      }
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
    if (!fresh.length) {
      toast(ds.length === 1 ? 'Quella data c’è già nella tabella' : 'Le date ci sono già nella tabella');
      return;
    }
    setExtra((x) => [...new Set([...x, ...fresh])]);
    scrollEnd();
    toast(
      `${fresh.length === 1 ? 'Aggiunta 1 colonna' : `Aggiunte ${fresh.length} colonne`}: ora incolla o scrivi i valori`,
    );
  };
  const onPaste = (e) => {
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    if (!text) return;
    const onlyDates = parseDatesOnly(text);
    if (onlyDates) {
      e.preventDefault();
      pasteDates(onlyDates);
      return;
    }
    if (!rect) return;
    const single = !/[\t\r\n]/.test(text.trim());
    if (single && !multi) return; // un solo valore in una sola cella: incolla normale
    e.preventDefault();
    if (rect.r1 >= nEdit) {
      toast('Seleziona una cella delle misure: i risultati si calcolano da soli', { tone: 'bad' });
      return;
    }
    if (single) {
      // un solo valore su più celle: riempie tutta la selezione
      const ws = [];
      let bad = 0;
      for (const x of cellsOf(rect)) {
        const chk = checkCell(x.id, text);
        if (chk.n != null) ws.push({ d: x.d, id: x.id, text: numText(chk.n) });
        else if (chk.bad) bad++;
      }
      if (!ws.length) {
        toast(bad ? 'Il valore non è valido per queste misure' : 'Gli appunti sono vuoti', { tone: 'bad' });
        return;
      }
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
      if (hist.current.length) {
        e.preventDefault();
        undo();
        toast('Annullato');
      }
      return;
    }
    if (inInput && !multi) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!rect) return;
      e.preventDefault();
      clearSel();
      return;
    }
    if (!inInput && rect) {
      // il focus è sulla tabella (dopo aver trascinato): la tastiera lavora sulla cella di partenza
      const k = e.key;
      const aa = sel.a;
      if (mod && (k === 'a' || k === 'A')) {
        e.preventDefault();
        selectAll();
        return;
      }
      if (k === 'Escape') {
        e.preventDefault();
        setSel({ a: aa, f: aa });
        focusInput(Math.min(aa.r, nEdit - 1), aa.c);
        return;
      }
      if (k === 'Enter') {
        e.preventDefault();
        if (aa.r < nEdit) {
          setSel({ a: aa, f: aa });
          focusInput(aa.r, aa.c);
        }
        return;
      }
      const dir = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[k];
      if (dir) {
        e.preventDefault();
        if (e.shiftKey) setSel({ a: aa, f: { r: clampR(sel.f.r + dir[0]), c: clampC(sel.f.c + dir[1]) } });
        else {
          const nr = Math.min(clampR(aa.r + dir[0]), nEdit - 1);
          const nc = clampC(aa.c + dir[1]);
          setSel({ a: { r: nr, c: nc }, f: { r: nr, c: nc } });
          focusInput(nr, nc);
        }
        return;
      }
      if (!mod && k.length === 1 && aa.r < nEdit) {
        // si comincia a scrivere: si passa alla cella di partenza
        setSel({ a: aa, f: aa });
        const el = focusInput(aa.r, aa.c);
        if (el) el.value = '';
      }
    }
  };

  // ---- colonne, copia, incolla
  const addCol = () => {
    if (!nd || !/^\d{4}-\d{2}-\d{2}$/.test(nd)) {
      toast('Scegli una data valida', { tone: 'bad' });
      return;
    }
    if (dates.includes(nd)) {
      toast('Quella data c’è già');
      return;
    }
    setExtra((x) => [...x, nd]);
    scrollEnd();
    setTimeout(() => {
      const c = [...dates, nd].sort().indexOf(nd);
      focusInput(0, c);
    }, 60);
  };
  const [pasteOpen, setPasteOpen] = useState(false);
  const [copyBox, setCopyBox] = useState(null);
  const copyAll = async () => {
    const text = tableTSV({
      dates,
      ids: rowIds,
      cellText: (d, id) => (rowIds.indexOf(id) < nEdit ? valText(d, id) : calcText(d, id)),
    });
    if (await copyText(text)) toast('Tabella copiata: incollala in Excel');
    else setCopyBox(text);
  };
  const startCell =
    rect && rect.r1 < nEdit
      ? { row: editIds[rect.r1], date: dates[rect.c1] }
      : { row: editIds[0], date: dates[lastC] || todayIso() };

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
    for (let j = i - 1; j >= 0 && kgPrev == null; j--)
      if (byD[dates[j]] && byD[dates[j]].v.peso != null) kgPrev = { d: dates[j], v: byD[dates[j]].v.peso };
    const dKg = kgNow != null && kgPrev ? kgNow - kgPrev.v : null;
    const age = a.born && /^\d{4}-\d{2}-\d{2}$/.test(a.born) ? Math.floor(daysBetween(a.born, d) / 365.25) : null;
    return (
      <th
        key={d}
        className={cx('mt-d', byD[d] ? '' : 'mt-new', rect && multi === false && rect.c1 === i && 'cur')}
        data-mt-head={d}
      >
        <button
          type="button"
          className="mt-hd"
          onClick={() => selectCol(i)}
          title="Seleziona tutta la colonna (poi Canc la svuota, Ctrl+C la copia)"
        >
          <b>{itDate(d)}</b>
          {gap != null && (
            <small title={`${gap} giorni dopo la visita precedente`} data-mt-gap>
              +{gap} g
            </small>
          )}
          {dKg != null && (
            <small
              className={cx('mt-dkg', dKg < 0 && 'mt-dkg-lo', dKg > 0 && 'mt-dkg-hi')}
              title={`Peso rispetto al ${itDate(kgPrev.d)} (${fmt(kgPrev.v, 1)} kg)`}
              data-mt-dkg
            >
              {fmtSigned(dKg, 1)} kg
            </small>
          )}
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
          <button
            type="button"
            className="mt-rh"
            onClick={() => selectRow(r)}
            title={mt.hint || 'Seleziona tutta la riga'}
          >
            <span>{mt.label}</span>
            {mt.unit && <small>{mt.unit}</small>}
            {tags.map((t) => (
              <i key={t} className={cx('mt-tag', t === '3 pt' && 'k3')}>
                {t}
              </i>
            ))}
          </button>
          {info && (
            <span
              className="mt-i"
              tabIndex={0}
              role="img"
              aria-label={`Valori di riferimento: ${mt.label}`}
              data-mt-info={id}
              onMouseEnter={(e) => showTip(e, id)}
              onMouseLeave={() => setTip(null)}
              onFocus={(e) => showTip(e, id)}
              onBlur={() => setTip(null)}
            >
              i
            </span>
          )}
        </div>
      </th>
    );
  };

  let ri = -1;
  return (
    <div className="msp" data-ms>
      <div className="ms-top">
        <button type="button" className="back" onClick={onBack} data-ms-back>
          <Ic n="left" s={15} /> Anamnesi
        </button>
        <div className="ms-title">
          <h2>
            <Ic n="ruler" s={18} /> Misurazioni{first ? ` di ${first}` : ''}
          </h2>
          <p className="hint">
            Una colonna per ogni data, una riga per ogni misura. I valori si salvano da soli e vanno nei grafici
            dell’Andamento e nel foglio Excel.
          </p>
        </div>
        <nav className="ms-nav" aria-label="Sezioni della pagina">
          <a
            href="#ms-tab"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById('ms-tab').scrollIntoView({ behavior: 'smooth' });
            }}
          >
            Tabella
          </a>
          <a
            href="#ms-cmp"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById('ms-cmp').scrollIntoView({ behavior: 'smooth' });
            }}
          >
            Da una visita all’altra
          </a>
          {onCharts && (
            <a
              href="#trk-ch"
              onClick={(e) => {
                e.preventDefault();
                onCharts();
              }}
              data-ms-to-charts
            >
              Grafici per il paziente (in Andamento)
            </a>
          )}
        </nav>
      </div>

      {missing.length > 0 && (
        <div className="callout warn" data-ms-missing>
          <Ic n="alert" s={14} />
          <div>
            Nell’anamnesi mancano {missing.join(', ')}: senza, alcuni calcoli restano vuoti (formule delle pliche, BMI,
            rapporti).{' '}
            <button type="button" className="link" onClick={onBack}>
              Vai all’anamnesi
            </button>
          </div>
        </div>
      )}

      <section className="card" id="ms-tab" data-ms-table>
        <div className="mt-top">
          <label className="fld">
            <span>Nuova data</span>
            <input
              className="inp"
              type="date"
              value={nd}
              max={todayIso()}
              onChange={(e) => setNd(e.target.value)}
              data-f="mt-date"
            />
          </label>
          <button type="button" className="btn sm" onClick={addCol} data-mt-add>
            <Ic n="plus" s={13} /> Aggiungi colonna
          </button>
          <span className="sp" />
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              undo();
              toast('Annullato');
            }}
            disabled={!hn}
            data-ms-undo
            title="Annulla l’ultima modifica (Ctrl+Z)"
          >
            <Ic n="reset" s={13} /> Annulla
          </button>
          <button type="button" className="btn sm" onClick={() => setPasteOpen(true)} data-ms-paste>
            <Ic n="upload" s={13} /> Incolla da Excel…
          </button>
          <button type="button" className="btn sm" onClick={copyAll} disabled={!dates.length} data-ms-copy>
            <Ic n="copy" s={13} /> Copia tabella
          </button>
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
                  <th className="mt-l mt-corner">
                    <button
                      type="button"
                      className="mt-rh"
                      onClick={selectAll}
                      title="Seleziona tutta la tabella"
                      data-ms-all
                    >
                      Misura
                    </button>
                  </th>
                  {dates.map(colHead)}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.id}>
                    <tr className="mt-g">
                      <th colSpan={dates.length + 1}>{g.title}</th>
                    </tr>
                    {g.ids.map((id) => {
                      ri += 1;
                      const r = ri;
                      return (
                        <tr key={id} data-mt-row={id}>
                          {rowHead(r, id)}
                          {dates.map((d, c) => (
                            <Cell
                              key={d + id}
                              r={r}
                              c={c}
                              id={id}
                              d={d}
                              label={metaOf(id).label}
                              value={valText(d, id)}
                              lv={lvAt(d, id)}
                              sel={
                                !!rect &&
                                r >= rect.r1 &&
                                r <= rect.r2 &&
                                c >= rect.c1 &&
                                c <= rect.c2 &&
                                (multi || false)
                              }
                              active={!!sel && sel.a.r === r && sel.a.c === c}
                              api={api}
                            />
                          ))}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
                {CALC_LAYOUT.map((g) => (
                  <Fragment key={g.id}>
                    <tr className="mt-g">
                      <th colSpan={dates.length + 1}>{g.title}</th>
                    </tr>
                    {g.ids.map((id) => {
                      ri += 1;
                      const r = ri;
                      const mt = metaOf(id);
                      return (
                        <tr key={id} className="mt-c" data-mt-calc={id}>
                          <th className="mt-l" scope="row">
                            <div className="mt-rw">
                              <button
                                type="button"
                                className="mt-rh"
                                onClick={() => selectRow(r)}
                                title={mt.needs ? `Serve: ${mt.needs}` : ''}
                              >
                                <span>{mt.label}</span>
                                {mt.unit && <small>{mt.unit}</small>}
                              </button>
                              {refOf(id, { sex }) && (
                                <span
                                  className="mt-i"
                                  tabIndex={0}
                                  role="img"
                                  aria-label={`Valori di riferimento: ${mt.label}`}
                                  data-mt-info={id}
                                  onMouseEnter={(e) => showTip(e, id)}
                                  onMouseLeave={() => setTip(null)}
                                  onFocus={(e) => showTip(e, id)}
                                  onBlur={() => setTip(null)}
                                >
                                  i
                                </span>
                              )}
                            </div>
                          </th>
                          {dates.map((d, c) => (
                            <CalcCell
                              key={d + id}
                              r={r}
                              c={c}
                              text={calcText(d, id)}
                              lv={lvAt(d, id)}
                              title={mt.needs ? `Serve: ${mt.needs}` : ''}
                              sel={!!rect && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2 && multi}
                              api={api}
                            />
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
        {m.rows.some((r) => SKIN_IDS.some((k) => r.v[k] != null)) && (!sex || !a.born) && (
          <p className="hint warn" data-mt-skin-missing>
            «% di grasso dalle pliche» non si calcola: manca{' '}
            {!sex && !a.born ? 'il sesso e la data di nascita' : !sex ? 'il sesso' : 'la data di nascita'} (si
            inseriscono in Anamnesi → Anagrafica).
          </p>
        )}
        <p className="hint mt-leg" data-mt-legend>
          <i className="lg lv1" /> da tenere d’occhio <i className="lg lv2" /> dove intervenire · passa il cursore su{' '}
          <b className="mt-i st">i</b> per i valori di riferimento
        </p>
        <details className="ms-how" data-ms-how>
          <summary>
            Come si calcolano le percentuali di grasso{' '}
            <em>(stima del grasso totale, non solo di quello sottocutaneo)</em>
          </summary>
          <p>
            Le pliche misurano il <b>grasso sottocutaneo</b>. Le equazioni di Jackson &amp; Pollock (a 7 o 3 siti)
            trasformano la somma delle pliche in <b>densità corporea</b>; da questa, con la formula di Siri (495/D −
            450) o di Brozek (457/D − 414,2), si ottiene la <b>% di grasso corporeo totale</b>. Il risultato non è
            quindi «grasso sottocutaneo» ma una stima dell’<b>intero comparto adiposo</b>, con un margine d’errore di
            alcuni punti percentuali: conta soprattutto il confronto nel tempo, con lo stesso operatore e lo stesso
            strumento.
          </p>
          <ul>
            <li>
              <b>3 pliche (JP)</b>: uomo pettorale, addominale, coscia · donna coscia, tricipite, soprailiaca.
            </li>
            <li>
              <b>7 pliche (JP)</b>: pettorale, ascellare, tricipite, sottoscapolare, addominale, soprailiaca, coscia.
            </li>
            <li>
              L’età è quella alla data di ogni controllo (dalla data di nascita nell’anamnesi). Una{' '}
              <b>massa grassa misurata</b> (bioimpedenza, adipometro) ha la precedenza sulle stime nelle righe «% di
              grasso usata nei calcoli», massa grassa e massa magra.
            </li>
          </ul>
          {!hasPl && <p className="hint">Inserisci le pliche per vedere le percentuali di grasso.</p>}
        </details>
      </section>

      <Confronto m={m} ctx={ctx} a={a} byD={byD} onGoal={(t) => commit(setGoal(latest.current, 'peso', t))} />

      {tip && (
        <div className="mt-tip" role="tooltip" style={{ left: tip.x, top: tip.y }} data-mt-tip={tip.id}>
          <b>{tip.title}</b>
          {tip.lines.map((x, i) =>
            x.h ? (
              <em key={i}>{x.h}</em>
            ) : x.n ? (
              <small key={i}>{x.n}</small>
            ) : (
              <span key={i} className={'tl' + x.l}>
                <i />
                {x.t}
              </span>
            ),
          )}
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
          onDates={(ds) => {
            setPasteOpen(false);
            pasteDates(ds);
          }}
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
