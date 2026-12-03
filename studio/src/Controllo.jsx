// Scheda «Controllo»: il colloquio di ogni visita. Aprire un controllo scrive la data di oggi e aggiunge la stessa colonna nelle Misurazioni.
// DATI SANITARI: le risposte restano nella riga del controllo, solo nella cartella del paziente.
import React, { useState, useMemo, useRef, useLayoutEffect, useEffect } from 'react';
import { Ic, cx, toast } from './ui.jsx';
import { CHECKUP, YN, cleanQ, answered } from '../../src/checkup.js';
import { normMeas, upsertRow, removeRow } from '../../src/track.js';
import { fmtDay, todayStamp } from './util.js';

// campo che si allunga con quello che scrivi; Invio passa al campo successivo (Maiusc+Invio va a capo)
const fields = (root) =>
  [...root.querySelectorAll('[data-ck-f]')].filter((x) => x.offsetParent !== null && !x.disabled);
const goNext = (el) => {
  const root = el.closest('[data-ck-form]');
  if (!root) return;
  const all = fields(root);
  const k = all.indexOf(el);
  const nx = all[k + 1];
  if (nx) {
    nx.focus();
    if (nx.scrollIntoView) nx.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
};
function Auto({ value, onChange, ...r }) {
  const ref = useRef(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  };
  useLayoutEffect(fit, [value]);
  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return (
    <textarea
      ref={ref}
      rows={1}
      className="inp grow"
      value={value}
      onChange={onChange}
      data-ck-f
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          goNext(e.currentTarget);
        }
      }}
      {...r}
    />
  );
}

export function Controllo({ p, onSave }) {
  const m = useMemo(() => normMeas(p.meas), [p.meas]);
  const visits = useMemo(
    () =>
      [...m.rows]
        .filter((r) => r.k || Object.keys(r.q || {}).length)
        .sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)),
    [m],
  );
  const [sel, setSel] = useState('');
  const cur = (sel && m.rows.find((r) => r.id === sel)) || visits[0] || null;
  const [q, setQ] = useState(() => cleanQ(cur ? cur.q : {}));
  const [note, setNote] = useState(cur ? cur.n : '');
  const curId = cur ? cur.id : '';
  const formRef = useRef(null);
  useEffect(() => {
    setQ(cleanQ(cur ? cur.q : {}));
    setNote(cur ? cur.n : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curId]);

  const persist = (nq, nn) => {
    if (!cur) return;
    onSave(upsertRow(m, { id: cur.id, d: cur.d, v: cur.v, n: nn, q: nq, k: 1 }));
  };
  const setAns = (id, v, then) => {
    const n = { ...q };
    if (v === '' || v == null) delete n[id];
    else n[id] = v;
    setQ(n);
    persist(n, note);
    if (then) then();
  };
  const open = () => {
    const d = todayStamp();
    const have = m.rows.find((r) => r.d === d);
    if (have) {
      onSave(upsertRow(m, { id: have.id, d, v: have.v, n: have.n, q: have.q, k: 1 }));
      setSel(have.id);
      toast(`Il controllo di oggi (${fmtDay(d)}) era già aperto`);
      return;
    }
    const next = upsertRow(m, { d, v: {}, n: '', q: {}, k: 1 });
    onSave(next);
    const r = next.rows.find((x) => x.d === d);
    setSel(r ? r.id : '');
    toast(`Controllo del ${fmtDay(d)} aperto: la colonna è già nelle Misurazioni`);
  };
  const drop = () => {
    if (!cur) return;
    const hasVals = Object.keys(cur.v).length > 0;
    if (hasVals) {
      // ci sono misure in quella data: si tolgono solo le risposte del colloquio e il segno di «controllo aperto»
      const n = upsertRow(m, { id: cur.id, d: cur.d, v: cur.v, n: cur.n, q: {} });
      const r = n.rows.find((x) => x.id === cur.id);
      if (r) delete r.k;
      onSave(n);
      toast('Risposte del colloquio cancellate (le misure restano)');
    } else {
      onSave(removeRow(m, cur.id));
      toast(`Controllo del ${fmtDay(cur.d)} eliminato`);
    }
    setSel('');
  };
  // sposta il controllo a un altro giorno (per aggiungerne uno fatto nei giorni scorsi): la colonna nelle Misurazioni segue
  const moveTo = (d) => {
    if (!cur || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '2000-01-01' || d === cur.d) return;
    if (m.rows.some((r) => r.d === d && r.id !== cur.id)) {
      toast(`C’è già un controllo del ${fmtDay(d)}: aprilo dalle date qui sopra`, { tone: 'bad' });
      return;
    }
    onSave(upsertRow(m, { id: cur.id, d, v: cur.v, n: note, q, k: 1 }));
    toast(`Controllo spostato al ${fmtDay(d)}`);
  };
  const nAns = answered(q);

  return (
    <div className="ck" data-ck>
      <p className="hint an-priv">
        <Ic n="shield" s={13} /> Sono dati sanitari: restano solo nella cartella del paziente. Le risposte si salvano da
        sole mentre scrivi.
      </p>
      <div className="ck-bar">
        <button type="button" className="btn primary" onClick={open} data-ck-new>
          <Ic n="plus" s={14} /> Nuovo controllo
        </button>
        <span className="hint">
          {visits.length
            ? 'La data di oggi viene scritta da sola e la colonna compare nelle Misurazioni.'
            : 'Apri il primo controllo: la data di oggi viene scritta da sola e la colonna compare nelle Misurazioni.'}
        </span>
      </div>

      {!cur ? (
        <div className="card ck-empty" data-ck-empty>
          <h2>
            <Ic n="edit" s={17} /> Il colloquio di ogni visita
          </h2>
          <p className="para">
            Qui rispondi alle domande di controllo (come è andata, benessere, alimentazione, emozioni, allenamento).
            Ogni controllo ha la sua data e le sue risposte, che puoi rileggere quando vuoi.
          </p>
        </div>
      ) : (
        <>
          <div className="ck-dates" role="tablist" aria-label="Controlli" data-ck-dates>
            {visits.map((r) => (
              <button
                type="button"
                key={r.id}
                role="tab"
                aria-selected={r.id === cur.id}
                className={cx('pill', r.id === cur.id && 'on')}
                onClick={() => setSel(r.id)}
                data-ck-d={r.d}
              >
                {fmtDay(r.d)}
                {Object.keys(r.q || {}).length ? <b className="seg-n">{Object.keys(r.q).length}</b> : null}
              </button>
            ))}
          </div>
          <div className="ck-head">
            <h2>Controllo del {fmtDay(cur.d)}</h2>
            <label
              className="ck-date small"
              title="Cambia il giorno del controllo, ad esempio se lo hai fatto nei giorni scorsi"
            >
              Data{' '}
              <input
                type="date"
                className="inp"
                value={cur.d}
                max={todayStamp()}
                onChange={(e) => moveTo(e.target.value)}
                data-ck-date
              />
            </label>
            <span className="hint">
              {nAns ? `${nAns} ${nAns === 1 ? 'risposta' : 'risposte'}` : 'Rispondi solo a quello che hai chiesto.'} ·
              Invio passa alla domanda dopo, Maiusc+Invio va a capo.
            </span>
            <button type="button" className="link small ck-drop" onClick={drop} data-ck-drop>
              {Object.keys(cur.v).length ? 'Cancella le risposte' : 'Elimina il controllo'}
            </button>
          </div>
          <div className="ck-cols" ref={formRef} data-ck-form>
            {CHECKUP.map((sec) => (
              <section key={sec.id} className="card ck-s" data-ck-sec={sec.id}>
                <h3>{sec.title}</h3>
                {sec.q.map((x) => (
                  <div className={cx('ck-q', x.t !== 'text' && 'short')} key={x.id}>
                    <label className="ck-l" htmlFor={`ck-${x.id}`}>
                      {x.l}
                    </label>
                    {x.t === 'text' && (
                      <Auto
                        id={`ck-${x.id}`}
                        value={q[x.id] || ''}
                        onChange={(e) => setAns(x.id, e.target.value)}
                        data-q={x.id}
                      />
                    )}
                    {x.t === 'num' && (
                      <div className="ck-num">
                        <input
                          id={`ck-${x.id}`}
                          className="inp"
                          inputMode="decimal"
                          maxLength={6}
                          autoComplete="off"
                          value={q[x.id] || ''}
                          onChange={(e) => setAns(x.id, e.target.value)}
                          data-q={x.id}
                          data-ck-f
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              goNext(e.currentTarget);
                            }
                          }}
                        />
                        {x.unit && <small>{x.unit}</small>}
                      </div>
                    )}
                    {x.t === 'scale' && (
                      <div className="pills sc ck-pills" role="group" aria-label={x.l}>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n, i) => (
                          <button
                            type="button"
                            key={n}
                            aria-pressed={q[x.id] === String(n)}
                            className={cx('pill', q[x.id] === String(n) && 'on')}
                            data-ck-f={i === 0 ? '' : undefined}
                            onClick={(e) => {
                              const el = e.currentTarget;
                              const grp = el.parentElement.querySelector('[data-ck-f]');
                              setAns(x.id, q[x.id] === String(n) ? '' : String(n), () => {
                                if (q[x.id] !== String(n) && grp) setTimeout(() => goNext(grp), 0);
                              });
                            }}
                            data-q={x.id}
                            data-qv={n}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    )}
                    {x.t === 'yn' && (
                      <div className="pills ck-pills" role="group" aria-label={x.l}>
                        {YN.map(([k, l], i) => (
                          <button
                            type="button"
                            key={k}
                            aria-pressed={q[x.id] === k}
                            className={cx('pill', q[x.id] === k && 'on')}
                            data-ck-f={i === 0 ? '' : undefined}
                            onClick={(e) => {
                              const el = e.currentTarget;
                              const grp = el.parentElement.querySelector('[data-ck-f]');
                              setAns(x.id, q[x.id] === k ? '' : k, () => {
                                if (q[x.id] !== k && grp) setTimeout(() => goNext(grp), 0);
                              });
                            }}
                            data-q={x.id}
                            data-qv={k}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {sec.id === 'fin' && (
                  <div className="ck-q">
                    <label className="ck-l" htmlFor="ck-note">
                      Nota sul controllo <small>(solo per te, es. a digiuno, dopo le vacanze)</small>
                    </label>
                    <Auto
                      id="ck-note"
                      value={note}
                      onChange={(e) => {
                        setNote(e.target.value);
                        persist(q, e.target.value);
                      }}
                      data-ck-note
                    />
                  </div>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
