// Anamnesi del paziente. Si compila nella cartella, si salva da sola e comanda dieta e schede di allenamento:
// intolleranze, allergie e scelte alimentari diventano vincoli dei piani; le zone con dolore segnalano gli esercizi.
// DATI SANITARI: restano nella cartella del paziente (solo sul dispositivo e nei file di copia che salva l'utente).
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Ic, cx } from './ui.jsx';
import { normAnam, constraintsOf } from '../../src/constraints.js';
import { fmtDay, daysAgo } from './util.js';
import { normMeas, refText, labAlerts, fmtVal } from '../../src/track.js';
import { snapshot } from '../../src/anamSheet.js';
import { Grow, focusNext } from './anamnesi/fields.jsx';
import { SEC } from './anamnesi/helpers.js';
import { SezAnagrafica } from './anamnesi/SezAnagrafica.jsx';
import { SezObiettivi } from './anamnesi/SezObiettivi.jsx';
import { SezAlimentazione } from './anamnesi/SezAlimentazione.jsx';
import { SezSalute } from './anamnesi/SezSalute.jsx';
import { SezStileDiVita } from './anamnesi/SezStileDiVita.jsx';
import { SezEsami } from './anamnesi/SezEsami.jsx';
import { SezConsensi } from './anamnesi/SezConsensi.jsx';
import { SezAllenamento } from './anamnesi/SezAllenamento.jsx';
import { DispendioEnergetico } from './anamnesi/DispendioEnergetico.jsx';
import { QuadroInsieme } from './anamnesi/QuadroInsieme.jsx';
import { CosaCambia } from './anamnesi/CosaCambia.jsx';
import { kv } from '../../src/kv.js';

const REVIEW_DAYS = 365; // oltre un anno: da riverificare con il paziente

export function Anamnesi({
  p,
  onSave,
  onNew,
  onOpenPlan,
  onAnamPdf,
  onMeas,
  onExport,
  onOpenMeas,
  studios,
  onAddStudio,
}) {
  const [a, setA] = useState(() => normAnam(p.anam));
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);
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
  const old = cons.checked && daysAgo(a.updated) >= REVIEW_DAYS;
  // indice in alto: porta alla sezione
  const go = (id) => {
    const el = document.getElementById('an-' + id);
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const [showTrain, setShowTrainS] = useState(() => {
    try {
      return kv.getItem('anam.train') !== '0';
    } catch (e) {
      return true;
    }
  });
  const setShowTrain = (v) => {
    setShowTrainS(v);
    try {
      kv.setItem('anam.train', v ? '1' : '0');
    } catch (e) {
      /* resta in pagina */
    }
  };
  const pdf = () => {
    setBusy(true);
    Promise.resolve(
      onAnamPdf({ name: `${p.surname || ''} ${p.first || ''}`.trim(), anam: aRef.current, meas: p.meas }),
    ).finally(() => alive.current && setBusy(false));
  };
  const hhmm = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  // lo stato del modulo e le sue funzioni, passati a ogni sezione (le sezioni stanno in anamnesi/)
  const f = { a, aRef, set, tog, togLink, addX, dropX, one, text, setZone, flush, alive };

  return (
    <div
      className="anam"
      data-anam
      onKeyDown={(e) => {
        if (
          e.key === 'Enter' &&
          e.target.tagName === 'INPUT' &&
          !['checkbox', 'button'].includes(e.target.type) &&
          !e.target.classList.contains('ms-add')
        ) {
          e.preventDefault();
          focusNext(e.target);
        }
      }}
    >
      <div className="an-top">
        {/* una sola barra: stato, indice delle sezioni, allenamento sì/no, PDF; la nota sulla privacy è nello scudo */}
        <div className="an-bar">
          <div
            className={cx('an-status', cons.checked ? 'ok' : 'todo')}
            role="status"
            data-anam-status={cons.checked ? 'ok' : 'todo'}
          >
            <Ic n={cons.checked ? 'check' : 'alert'} s={14} />
            {cons.checked ? (
              <span>
                {saved > 0 ? (
                  <span data-anam-saved>Salvata alle {hhmm(saved)}</span>
                ) : (
                  <>Aggiornata il {fmtDay(a.updated)}</>
                )}
                {old && <b className="warn"> · da riverificare</b>}
              </span>
            ) : (
              <>
                <span>Da compilare</span>
                <button
                  type="button"
                  className="link small"
                  onClick={() => set({})}
                  data-anam-ok
                  title="Nessuna intolleranza, allergia o zona con dolore: dieta e schede non cambiano"
                >
                  Niente da segnalare
                </button>
              </>
            )}
          </div>
          <nav className="an-nav" aria-label="Sezioni dell’anamnesi">
            {SEC.filter(([id]) => id !== 'alle' || showTrain).map(([id, l]) => (
              <button type="button" key={id} onClick={() => go(id)} data-an-go={id}>
                {l}
              </button>
            ))}
          </nav>
          <label
            className="chk small an-trainchk"
            title="Se non fai anche il personal trainer, nascondi la parte di allenamento (zone con limiti, livello, luogo)"
          >
            <input
              type="checkbox"
              checked={showTrain}
              onChange={(e) => setShowTrain(e.target.checked)}
              data-train-toggle
            />{' '}
            Allenamento
          </label>
          {onAnamPdf && (
            <button
              type="button"
              className="btn sm"
              onClick={pdf}
              disabled={busy}
              data-anam-pdf
              data-anam-pdf-btn
              title="PDF con i campi compilati e l’intestazione del tuo studio, senza note riservate né importanti. Contiene dati sanitari: consegnalo solo al paziente."
            >
              <Ic n="download" s={13} /> {busy ? 'Preparo…' : 'PDF'}
            </button>
          )}
          <span
            className="an-priv"
            tabIndex={0}
            title="Sono dati sanitari: restano solo su questo dispositivo, nella cartella del paziente e nei file che salvi tu. Non entrano nella libreria, non vanno nello spazio del programma e non compaiono nei PDF di dieta e schede. Il PDF dell’anamnesi lo scarichi tu, solo per il paziente."
            aria-label="Privacy: dati sanitari solo su questo dispositivo"
          >
            <Ic n="shield" s={15} />
          </span>
        </div>
        {labFlags.length > 0 && (
          <div
            className="an-labs"
            role="status"
            data-anam-labs
            title="Intervalli indicativi per adulti (per sesso dove cambia): il programma non interpreta gli esami, la valutazione resta tua."
          >
            <Ic n="alert" s={14} />
            <b>Esami fuori intervallo</b>
            {labFlags.map((l) => (
              <button
                type="button"
                key={l.id}
                className={cx('cchip', 'lab', l.dir)}
                onClick={() => go('esami')}
                data-lab-alert={l.id}
                title={`Intervallo ${refText(l.ref)} ${l.unit} · referto del ${fmtDay(l.d)}`}
              >
                {l.label} {l.dir === 'alto' ? '↑' : '↓'} {fmtVal(l.v, l.dec)} {l.unit}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="an-main">
        <SezAnagrafica f={f} p={p} snap={snap} onOpenMeas={onOpenMeas} studios={studios} onAddStudio={onAddStudio} />
        <SezObiettivi f={f} />
        <SezAlimentazione f={f} />
        <SezSalute f={f} />
        <SezStileDiVita f={f} />
        <SezEsami f={f} p={p} onMeas={onMeas} />
        <SezConsensi f={f} />
        {showTrain && <SezAllenamento f={f} />}
      </div>

      <aside className="an-side">
        <div className={cx('card', 'an-imp', a.important && 'filled')} data-anam-important>
          <h2>
            <Ic n="alert" s={16} /> Note importanti
          </h2>
          <Grow
            multi
            className="inp"
            rows={2}
            value={a.important}
            onChange={text('important')}
            placeholder="es. allergia grave, da richiamare dopo gli esami, non si pesa…"
            aria-label="Note importanti"
            data-f="important"
            autoComplete="off"
          />
          <small className="hint">Solo per te: restano nella cartella e non compaiono nei PDF.</small>
        </div>
        <DispendioEnergetico f={f} snap={snap} onOpenMeas={onOpenMeas} />
        <QuadroInsieme f={f} p={p} snap={snap} onExport={onExport} />
        <CosaCambia a={a} cons={cons} p={p} onNew={onNew} onOpenPlan={onOpenPlan} />
      </aside>
    </div>
  );
}
