// Anamnesi del paziente. Si compila nella cartella, si salva da sola e comanda dieta e schede di allenamento:
// intolleranze, allergie e scelte alimentari diventano vincoli dei piani; le zone con dolore segnalano gli esercizi.
// DATI SANITARI: restano nella cartella del paziente (solo sul dispositivo e nei file di copia che salva l'utente).
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Ic, cx } from './ui.jsx';
import { normAnam, constraintsOf } from '../../src/constraints.js';
import { fmtDay, daysAgo } from './util.js';
import { normMeas, refText, labAlerts, fmtVal } from '../../src/track.js';
import { snapshot } from '../../src/anamSheet.js';
import { FoldCtx, Grow, focusNext } from './anamnesi/fields.jsx';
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

const REVIEW_DAYS = 365; // oltre un anno: da riverificare con il paziente

export function Anamnesi({ p, onSave, onNew, onOpenPlan, onAnamPdf, onMeas, onExport, onOpenMeas }) {
  const [a, setA] = useState(() => normAnam(p.anam));
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const [openS, setOpenS] = useState(() => { try { return JSON.parse(localStorage.getItem('anam.open') || '{}') || {}; } catch (e) { return {}; } });
  const saveOpen = (o) => { setOpenS(o); try { localStorage.setItem('anam.open', JSON.stringify(o)); } catch (e) { /* nessuna memoria: resta in pagina */ } };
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

  // lo stato del modulo e le sue funzioni, passati a ogni sezione (le sezioni stanno in anamnesi/)
  const f = { a, aRef, set, tog, togLink, addX, dropX, one, text, setZone, flush, alive };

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

        {onAnamPdf && (
          <div className="an-print" data-anam-pdf>
            <button type="button" className="btn sm" onClick={() => { setBusy(true); Promise.resolve(onAnamPdf({ name: `${p.surname || ''} ${p.first || ''}`.trim(), anam: aRef.current, meas: p.meas })).finally(() => alive.current && setBusy(false)); }} disabled={busy} data-anam-pdf-btn>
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

        <SezAnagrafica f={f} p={p} snap={snap} onOpenMeas={onOpenMeas} />
        <SezObiettivi f={f} />
        <SezAlimentazione f={f} />
        <SezSalute f={f} />
        <SezStileDiVita f={f} />
        <SezEsami f={f} p={p} onMeas={onMeas} />
        <SezConsensi f={f} />
        {showTrain && <SezAllenamento f={f} />}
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
        <DispendioEnergetico f={f} snap={snap} onOpenMeas={onOpenMeas} />
        <QuadroInsieme f={f} p={p} snap={snap} onExport={onExport} />
        <CosaCambia a={a} cons={cons} p={p} onNew={onNew} onOpenPlan={onOpenPlan} />
      </aside>
    </div>
    </FoldCtx.Provider>
  );
}
