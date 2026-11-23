// Anamnesi del paziente. Si compila nella cartella, si salva da sola e comanda dieta e schede di allenamento:
// intolleranze, allergie e scelte alimentari diventano vincoli dei piani; le zone con dolore segnalano gli esercizi.
// DATI SANITARI: restano nella cartella del paziente (solo sul dispositivo e nei file di copia che salva l'utente).
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Ic, cx } from './ui.jsx';
import {
  DIETS, ALLERGENS, CHOICES, CONDITIONS, ZONES, LIMIT_NOW, LIMIT_PAST, normAnam, constraintsOf, describeDiet, docDrift, labelOf,
} from '../../src/constraints.js';
import { fmtDay, daysAgo, tsOf } from './util.js';

const GOALS = [
  ['dimagrimento', 'Dimagrimento'],
  ['massa', 'Aumento di massa muscolare'],
  ['ricomposizione', 'Ricomposizione corporea'],
  ['salute', 'Salute e benessere'],
  ['performance', 'Performance sportiva'],
  ['riabilitazione', 'Post-infortunio / riabilitazione'],
  ['patologia', 'Gestione di una patologia'],
  ['gravidanza', 'Gravidanza / post-partum'],
  ['altro', 'Altro'],
];
const LEVELS = [['principiante', 'Principiante'], ['intermedio', 'Intermedio'], ['avanzato', 'Avanzato']];
const PLACES = [['palestra', 'Palestra'], ['casa', 'Casa'], ['outdoor', 'All’aperto'], ['misto', 'Misto']];
const SEXES = [['F', 'Donna'], ['M', 'Uomo']];
const PARQ = [['', 'Non compilato'], ['neg', 'Tutte le risposte NO'], ['pos', 'Almeno un SÌ']];
const SEC = [
  ['dati', 'Dati e obiettivi'],
  ['alim', 'Alimentazione'],
  ['salute', 'Salute'],
  ['alle', 'Allenamento'],
  ['vita', 'Stile di vita'],
  ['consensi', 'Consensi'],
];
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
const Sec = ({ id, icon, title, sub, children }) => (
  <section className="card an-sec" id={'an-' + id} data-an={id}>
    <h2>
      <Ic n={icon} s={17} /> {title}
    </h2>
    {sub && <p className="hint an-sub">{sub}</p>}
    {children}
  </section>
);
const Fld = ({ label, hint, children }) => (
  <label className="fld">
    <span>
      {label} {hint && <small>{hint}</small>}
    </span>
    {children}
  </label>
);

// «chip» con i vincoli del paziente (intestazione della cartella)
export function ConsChips({ cons, onClick }) {
  if (!cons || !cons.checked || !cons.items.length) return null;
  const order = { allergy: 0, diet: 1, choice: 2, word: 3, zone: 4, cond: 5 };
  const items = [...cons.items].sort((x, y) => order[x.kind] - order[y.kind]);
  const max = 7;
  return (
    <div className="cchips" data-cons-chips>
      {items.slice(0, max).map((i) => (
        <button type="button" key={i.kind + i.id} className={cx('cchip', i.kind)} onClick={onClick} title="Apri l’anamnesi">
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

export function Anamnesi({ p, onSave, onNew, onOpenPlan, onBlankPdf }) {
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
  const one = (k, v) => set({ [k]: aRef.current[k] === v ? '' : v });
  const text = (k) => (e) => set({ [k]: e.target.value });
  const setZone = (z, v) => {
    const lim = { ...aRef.current.limits };
    if (v) lim[z] = v;
    else delete lim[z];
    set({ limits: lim });
  };

  const cons = useMemo(() => constraintsOf(a), [a]);
  const stale = useMemo(() => p.dPlans.filter((pl) => pl.doc && docDrift(pl.doc, cons)), [p.dPlans, cons]);
  const first = p.first || p.surname;
  const age = ageOf(a.born);
  const bmi = bmiOf(a.height, a.weight);
  const old = cons.checked && daysAgo(a.updated) >= REVIEW_DAYS;
  const zonesNow = ZONES.filter((z) => a.limits[z.id] === LIMIT_NOW);
  const zonesPast = ZONES.filter((z) => a.limits[z.id] === LIMIT_PAST);
  const condLabels = a.conds.map((c) => labelOf('cond', c));
  const go = (id) => {
    const el = document.getElementById('an-' + id);
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="anam" data-anam>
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
        <p className="hint an-priv">
          <Ic n="shield" s={13} /> Sono dati sanitari: restano solo su questo dispositivo, nella cartella del paziente e nei file che salvi tu. Non entrano nella libreria,
          non vanno nello spazio del programma e non compaiono mai nei PDF.
        </p>

        {onBlankPdf && (
          <div className="an-print" data-anam-blank>
            <button type="button" className="btn sm" onClick={() => { setBusy(true); Promise.resolve(onBlankPdf()).finally(() => alive.current && setBusy(false)); }} disabled={busy} data-anam-blank-btn>
              <Ic n="download" s={14} /> {busy ? 'Preparo il PDF…' : 'Anamnesi in bianco da stampare (PDF)'}
            </button>
            <small>Stessi campi di questa pagina, da far compilare a mano al paziente. Contiene solo l’intestazione del tuo studio, nessun dato.</small>
          </div>
        )}

        <nav className="an-nav" aria-label="Sezioni dell’anamnesi">
          {SEC.map(([id, l]) => (
            <button type="button" key={id} className="link small" onClick={() => go(id)}>
              {l}
            </button>
          ))}
        </nav>

        <Sec id="dati" icon="user" title="Dati e obiettivi">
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
          <div className="grid3">
            <Fld label="Altezza" hint="cm">
              <input className="inp" inputMode="decimal" maxLength={5} value={a.height} onChange={text('height')} placeholder="es. 172" data-f="height" />
            </Fld>
            <Fld label="Peso" hint="kg">
              <input className="inp" inputMode="decimal" maxLength={6} value={a.weight} onChange={text('weight')} placeholder="es. 68,5" data-f="weight" />
            </Fld>
            <Fld label="Lavoro / attività quotidiana">
              <input className="inp" value={a.job} onChange={text('job')} placeholder="es. impiegata, sedentario" data-f="job" />
            </Fld>
          </div>
          {bmi != null && <p className="hint">BMI {String(bmi).replace('.', ',')} (solo indicativo).</p>}
          <Fld label="Obiettivi">
            <div className="pills">
              {GOALS.map(([id, l]) => (
                <Pill key={id} on={a.goals.includes(id)} onClick={() => tog('goals', id)} dk={'goal:' + id}>
                  {l}
                </Pill>
              ))}
            </div>
          </Fld>
          <Fld label="L’obiettivo con le sue parole" hint="(facoltativo)">
            <textarea className="inp" rows={2} value={a.goalNote} onChange={text('goalNote')} placeholder="es. perdere 6 kg entro l’estate e stare meglio con la schiena" data-f="goalNote" />
          </Fld>
        </Sec>

        <Sec
          id="alim"
          icon="leaf"
          title="Alimentazione"
          sub="Queste scelte cambiano i piani alimentari di questo paziente: il programma imposta la variante giusta, segna gli alimenti in conflitto e li esclude dalla settimana generata."
        >
          <Fld label="Diete speciali">
            <div className="picks">
              {DIETS.map((d) => (
                <Pick key={d.id} on={a.diets.includes(d.id)} onClick={() => tog('diets', d.id)} label={d.label} hint={d.hint} dk={'diet:' + d.id} />
              ))}
            </div>
          </Fld>
          <Fld label="Allergie" hint="(i 14 allergeni del Regolamento UE 1169/2011)">
            <div className="picks">
              {ALLERGENS.map((d) => (
                <Pick key={d.id} on={a.allergies.includes(d.id)} onClick={() => tog('allergies', d.id)} label={d.label} hint={d.hint} dk={'allergy:' + d.id} />
              ))}
            </div>
          </Fld>
          <Fld label="Scelte alimentari">
            <div className="picks">
              {CHOICES.map((d) => (
                <Pick key={d.id} on={a.choices.includes(d.id)} onClick={() => tog('choices', d.id)} label={d.label} hint={d.hint} dk={'choice:' + d.id} />
              ))}
            </div>
          </Fld>
          <Fld label="Alimenti da evitare o non graditi" hint="(separati da virgola: il programma segna ogni alimento che li contiene)">
            <input className="inp" value={a.avoid} onChange={text('avoid')} placeholder="es. funghi, cipolla, coriandolo" data-f="avoid" />
          </Fld>
          <Fld label="Abitudini alimentari">
            <textarea
              className="inp"
              rows={3}
              value={a.habits}
              onChange={text('habits')}
              placeholder="Pasti al giorno e orari, dove mangia, chi cucina, appetito e fame nervosa, spuntini, bevande, integratori…"
              data-f="habits"
            />
          </Fld>
        </Sec>

        <Sec id="salute" icon="heart" title="Salute" sub="Il programma non dà indicazioni cliniche: ricorda queste condizioni nei piani, la valutazione resta tua.">
          <Fld label="Condizioni">
            <div className="picks">
              {CONDITIONS.map((d) => (
                <Pick key={d.id} on={a.conds.includes(d.id)} onClick={() => tog('conds', d.id)} label={d.label} dk={'cond:' + d.id} />
              ))}
            </div>
          </Fld>
          {a.conds.includes('dca') && (
            <p className="callout warn">
              <Ic n="alert" s={14} />
              <span>Disturbi alimentari: valuta con cautela restrizioni, conteggi e pesate, e coinvolgi lo specialista. Lo ricordo in cima ai piani.</span>
            </p>
          )}
          <div className="grid2">
            <Fld label="Farmaci e integratori in corso">
              <textarea className="inp" rows={2} value={a.meds} onChange={text('meds')} data-f="meds" />
            </Fld>
            <Fld label="Esami recenti" hint="(data e valori utili)">
              <textarea className="inp" rows={2} value={a.labs} onChange={text('labs')} data-f="labs" />
            </Fld>
          </div>
          <Fld label="Altre note sanitarie" hint="(interventi, familiarità, apparato digerente, ciclo…)">
            <textarea className="inp" rows={2} value={a.health} onChange={text('health')} data-f="health" />
          </Fld>
        </Sec>

        <Sec
          id="alle"
          icon="dumbbell"
          title="Allenamento"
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
            <textarea className="inp" rows={2} value={a.limitsNote} onChange={text('limitsNote')} data-f="limitsNote" />
          </Fld>
          <div className="grid2">
            <Fld label="Livello">
              <div className="pills">
                {LEVELS.map(([v, l]) => (
                  <Pill key={v} on={a.level === v} onClick={() => one('level', v)} dk={'level:' + v}>
                    {l}
                  </Pill>
                ))}
              </div>
            </Fld>
            <Fld label="Dove si allena">
              <div className="pills">
                {PLACES.map(([v, l]) => (
                  <Pill key={v} on={a.place === v} onClick={() => one('place', v)} dk={'place:' + v}>
                    {l}
                  </Pill>
                ))}
              </div>
            </Fld>
          </div>
          <Fld label="Giorni a settimana in cui può allenarsi">
            <div className="pills">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <Pill key={n} on={a.days === n} onClick={() => set({ days: aRef.current.days === n ? 0 : n })} dk={'days:' + n}>
                  {n}
                </Pill>
              ))}
            </div>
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
            <input className="inp" value={a.cert} onChange={text('cert')} placeholder="es. non agonistico, scade 03/2027" data-f="cert" />
          </Fld>
        </Sec>

        <Sec id="vita" icon="sun" title="Stile di vita">
          <textarea
            className="inp"
            rows={3}
            value={a.life}
            onChange={text('life')}
            placeholder="Sonno (ore e qualità), stress, fumo, alcol, acqua, passi al giorno, lavoro sedentario…"
            aria-label="Stile di vita"
            data-f="life"
          />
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
            <textarea className="inp" rows={2} value={a.note} onChange={text('note')} data-f="note" />
          </Fld>
        </Sec>
        {saved > 0 && <p className="hint an-saved" aria-live="polite" data-anam-saved>Salvata alle {new Date(saved).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.</p>}
      </div>

      <aside className="an-side">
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
  );
}
