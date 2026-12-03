// Pagina «Profilo»: i dati del professionista (intestazione dei PDF, iscrizione all'albo, dati fiscali) e gli studi in cui lavora.
// Gli studi si scelgono nell'anamnesi di ogni paziente e servono al Marketing. Si salva da sola mentre scrivi.
// Il profilo sta nei dati personali e, come impostazione, anche nello spazio privato del programma insieme alla libreria.
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Ic, Switch, cx, toast } from './ui.jsx';
import { ProfileForm, PdfPreview } from './Setup.jsx';
import { studiosOf } from './marketing.js';
import { ONLINE } from '../../src/constraints.js';
import { clean, normName, uid, fmtTime } from './util.js';
import { DEFAULT_TPL, TPL_KINDS, healthWords } from './mail.js';

const sameName = (a, b) => normName(a) === normName(b);

export function Profilo({ prac, list, custom, onSave, onRenameStudio, onDropFound, onOpenMkt, onAsk }) {
  const [v, setV] = useState(prac);
  const [savedAt, setSavedAt] = useState(0);
  const [focusId, setFocusId] = useState(null); // studio appena aggiunto: il cursore va sul suo nome, subito dopo averlo disegnato
  const timer = useRef(null);
  const pending = useRef(null);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  // nome di ogni studio com'era all'ultimo salvataggio: se lo cambi, le anamnesi che lo usavano si aggiornano
  const committed = useRef(Object.fromEntries((prac.studios || []).map((s) => [s.id, s.name])));
  const flush = () => {
    clearTimeout(timer.current);
    if (pending.current) {
      saveRef.current(pending.current);
      pending.current = null;
      setSavedAt(Date.now());
    }
  };
  useEffect(() => () => flush(), []); // uscendo dalla pagina si salva subito
  const change = (next) => {
    setV(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 450);
  };
  const S = (k) => (e) => change({ ...v, [k]: e.target.value });
  // bozze dell'email per tipo (diete, schede, altri documenti); la vecchia bozza unica vale per «altri documenti»
  const [tplTab, setTplTab] = useState('diet');
  const tplAll = v.mailTpl || {};
  const tplCur = {
    subj: (tplAll[tplTab] && tplAll[tplTab].subj) || (tplTab === 'altro' ? v.mailSubj || '' : ''),
    body: (tplAll[tplTab] && tplAll[tplTab].body) || (tplTab === 'altro' ? v.mailBody || '' : ''),
  };
  const setTpl = (patch) => change({ ...v, mailTpl: { ...tplAll, [tplTab]: { ...tplCur, ...patch } } });
  const studios = v.studios || [];
  const setStudio = (id, patch) =>
    change({ ...v, studios: studios.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const addStudio = (name = '') => {
    const id = uid('st');
    change({ ...v, studios: [...studios, { id, name, addr: '', city: '', note: '' }] });
    if (name) committed.current[id] = name;
    else setFocusId(id);
  };
  useEffect(() => {
    if (!focusId) return;
    const el = document.querySelector(`[data-studio="${focusId}"] [data-f="st-name"]`);
    if (el) el.focus();
    setFocusId(null);
  }, [focusId]);
  const addAll = (names) => {
    const add = names.map((name) => ({ id: uid('st'), name, addr: '', city: '', note: '' }));
    add.forEach((x) => {
      committed.current[x.id] = x.name;
    });
    change({ ...v, studios: [...studios, ...add] });
  };
  // voce trovata nelle anamnesi che non è uno studio: si toglie dalle anamnesi che la usano, dopo aver detto quali
  const dropFound = (name) => {
    const who = (list || []).filter((p) => p.anam && sameName(p.anam.studio, name)).map((p) => p.full);
    const body = who.length
      ? `Compare come studio nell’anamnesi di: ${who.slice(0, 8).join(', ')}${who.length > 8 ? ` e altri ${who.length - 8}` : ''}. Il campo «Studio» di queste anamnesi resta vuoto: se serve, scegli lo studio giusto nell’anamnesi.`
      : 'È fra le voci scritte a mano nell’anamnesi: la tolgo dall’elenco.';
    if (!onAsk) {
      onDropFound(name);
      return;
    }
    onAsk({
      title: `Togliere «${name}» dagli studi?`,
      body,
      yes: 'Togli',
      danger: true,
      onYes: () => onDropFound(name),
    });
  };
  const dropStudio = (s) => {
    const n = (list || []).filter((p) => p.anam && sameName(p.anam.studio, s.name)).length;
    const drop = () => {
      setV((cur) => {
        const next = { ...cur, studios: (cur.studios || []).filter((x) => x.id !== s.id) };
        pending.current = next;
        return next;
      });
      delete committed.current[s.id];
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 50);
    };
    if (!n || !onAsk) {
      drop();
      return;
    }
    onAsk({
      title: `Togliere «${s.name}»?`,
      yes: 'Togli lo studio',
      danger: true,
      body: `${n} ${n === 1 ? 'paziente ha' : 'pazienti hanno'} questo studio nell’anamnesi: ${n === 1 ? 'resta' : 'restano'} con il nome scritto, ma lo studio non sarà più nell’elenco da scegliere.`,
      onYes: drop,
    });
  };
  // finito di scrivere il nome: se è cambiato si aggiorna nelle anamnesi
  const nameDone = (s) => {
    const old = committed.current[s.id];
    const now = clean(s.name);
    if (!now) return;
    if (old && !sameName(old, now)) {
      flush();
      const n = onRenameStudio(old, now);
      if (n) toast(`Studio rinominato anche in ${n} ${n === 1 ? 'cartella' : 'cartelle'}`);
    }
    committed.current[s.id] = now;
  };
  // studi trovati nelle anamnesi (scritti prima del Profilo) ma non ancora qui
  const usage = useMemo(() => {
    const m = new Map();
    for (const p of list || []) {
      const st = clean(p.anam && p.anam.studio);
      if (st) m.set(normName(st), (m.get(normName(st)) || 0) + 1);
    }
    return m;
  }, [list]);
  const found = useMemo(
    () =>
      studiosOf(
        { studios, online: true },
        (list || []).map((p) => ({ studio: clean(p.anam && p.anam.studio) })),
        (custom && custom.studios) || [],
      ).filter((s) => !s.profile && !sameName(s.name, ONLINE)),
    [list, custom, studios],
  );
  return (
    <main className="page prof" data-page="profile">
      <header className="ph">
        <div>
          <h1>Profilo</h1>
          <p>
            I tuoi dati e gli studi in cui lavori. Nome, qualifica e contatti compaiono nei PDF; gli studi li scegli
            nell’anamnesi di ogni paziente.
          </p>
        </div>
        <span className="saved-at" aria-live="polite">
          {savedAt ? (
            <>
              <Ic n="check" s={13} /> Salvato alle {fmtTime(savedAt)}
            </>
          ) : (
            'Si salva da solo'
          )}
        </span>
      </header>
      <div className="prof-grid">
        <div className="prof-main">
          <section className="card" data-prof="pdf">
            <h2>
              <Ic n="edit" s={16} /> I tuoi dati nei PDF
            </h2>
            <ProfileForm value={v} onChange={change} />
            <label className="fld" style={{ marginTop: 12 }}>
              <span>
                Iscrizione all’albo <small>(ordine, sezione e numero)</small>
              </span>
              <input
                className="inp"
                value={v.albo || ''}
                onChange={S('albo')}
                placeholder="es. Ordine dei Biologi · Albo n. AA_000000"
                data-f="albo"
              />
            </label>
            <div className="sw-row">
              <Switch
                on={v.pdfAlbo !== false}
                onChange={(on) => change({ ...v, pdfAlbo: on })}
                label="Mostra l’iscrizione all’albo nei PDF"
                id="pdf-albo"
              />
              <label htmlFor="pdf-albo">Mostra l’iscrizione all’albo nell’intestazione dei PDF</label>
            </div>
          </section>

          <section className="card" data-prof="fisco">
            <h2>
              <Ic n="shield" s={16} /> Dati fiscali <small>solo per te</small>
            </h2>
            <div className="grid2">
              <label className="fld">
                <span>Partita IVA</span>
                <input
                  className="inp"
                  inputMode="numeric"
                  value={v.piva || ''}
                  onChange={S('piva')}
                  placeholder="11 cifre"
                  maxLength={20}
                  autoComplete="off"
                  data-f="piva"
                />
              </label>
              <label className="fld">
                <span>PEC</span>
                <input
                  className="inp"
                  type="email"
                  value={v.pec || ''}
                  onChange={S('pec')}
                  placeholder="es. nome@pec.it"
                  autoComplete="off"
                  data-f="pec"
                />
              </label>
            </div>
            <p className="hint">
              Non compaiono nei PDF. Regime, aliquote e cassa di previdenza si impostano nel <b>Fatturato</b>.
            </p>
          </section>

          <section className="card" data-prof="mail">
            <h2>
              <Ic n="external" s={16} /> Email ai pazienti
            </h2>
            <label className="fld">
              <span>
                La tua email <small>(mittente dei PDF che mandi ai pazienti)</small>
              </span>
              <input
                className="inp"
                type="email"
                inputMode="email"
                value={v.mailFrom || ''}
                onChange={S('mailFrom')}
                placeholder="es. tuonome@gmail.com"
                maxLength={120}
                autoComplete="email"
                data-f="mailFrom"
              />
            </label>
            <div className="sw-row">
              <Switch
                on={v.mailCopy !== false}
                onChange={(on) => change({ ...v, mailCopy: on })}
                label="Copia nascosta a te"
                id="mail-copy"
              />
              <label htmlFor="mail-copy">Mandami una copia nascosta (Ccn) di ogni invio</label>
            </div>
            <p className="para muted">
              Bozze dell’email, una per tipo di documento: si sceglie da sola in base ai PDF che mandi.{' '}
              <b>{'{nome}'}</b> diventa il nome del paziente, <b>{'{professionista}'}</b> il tuo nome. Lascia vuoto per
              usare la bozza di serie.
            </p>
            <div className="seg" role="group" aria-label="Bozza">
              {TPL_KINDS.map(([k, l]) => (
                <button
                  type="button"
                  key={k}
                  className={cx('seg-b', tplTab === k && 'on')}
                  onClick={() => setTplTab(k)}
                  data-tpl-tab={k}
                >
                  {l}
                </button>
              ))}
            </div>
            <label className="fld">
              <span>Oggetto</span>
              <input
                className="inp"
                value={tplCur.subj}
                onChange={(e) => setTpl({ subj: e.target.value })}
                placeholder={DEFAULT_TPL[tplTab].subj}
                maxLength={160}
                data-f="tpl-subj"
              />
            </label>
            <label className="fld">
              <span>Testo</span>
              <textarea
                className="inp"
                rows={7}
                value={tplCur.body}
                onChange={(e) => setTpl({ body: e.target.value })}
                placeholder={DEFAULT_TPL[tplTab].body}
                maxLength={2000}
                data-f="tpl-body"
              />
            </label>
            {healthWords(tplCur.subj + ' ' + tplCur.body).length > 0 ? (
              <div className="callout warn">
                <Ic n="alert" s={14} />
                <span>
                  Togli le parole che riguardano la salute ({healthWords(tplCur.subj + ' ' + tplCur.body).join(', ')}):
                  oggetto e testo dell’email non sono protetti.
                </span>
              </div>
            ) : (
              <p className="hint">
                Niente dati sulla salute: oggetto e testo non sono protetti, solo i PDF allegati lo sono.
              </p>
            )}
          </section>

          <section className="card" data-prof="studi" id="prof-studi">
            <h2>
              <Ic n="pin" s={16} /> I tuoi studi {studios.length ? <small>{studios.length}</small> : null}
            </h2>
            <p className="para muted">
              Li scegli nell’anamnesi di ogni paziente («Studio») e nel Marketing vedi quanti pazienti segui in ognuno e
              da dove arrivano.
            </p>
            {!studios.length && <p className="empty">Nessuno studio ancora: aggiungi il primo.</p>}
            <div className="st-list">
              {studios.map((s) => {
                const n = usage.get(normName(s.name)) || 0;
                return (
                  <div className="st-row" key={s.id} data-studio={s.id}>
                    <label className="fld st-name">
                      <span>
                        Nome <small>(come lo scegli nell’anamnesi)</small>
                      </span>
                      <input
                        className="inp"
                        value={s.name}
                        onChange={(e) => setStudio(s.id, { name: e.target.value })}
                        onBlur={() => nameDone(s)}
                        placeholder="es. Studio centro"
                        maxLength={60}
                        data-f="st-name"
                      />
                    </label>
                    <label className="fld">
                      <span>Indirizzo</span>
                      <input
                        className="inp"
                        value={s.addr}
                        onChange={(e) => setStudio(s.id, { addr: e.target.value })}
                        placeholder="es. Via Roma 1"
                        data-f="st-addr"
                      />
                    </label>
                    <label className="fld">
                      <span>Città</span>
                      <input
                        className="inp"
                        value={s.city}
                        onChange={(e) => setStudio(s.id, { city: e.target.value })}
                        placeholder="es. Milano"
                        data-f="st-city"
                      />
                    </label>
                    <label className="fld st-note">
                      <span>
                        Giorni e orari <small>(promemoria)</small>
                      </span>
                      <input
                        className="inp"
                        value={s.note}
                        onChange={(e) => setStudio(s.id, { note: e.target.value })}
                        placeholder="es. lunedì e giovedì pomeriggio"
                        data-f="st-note"
                      />
                    </label>
                    <div className="st-side">
                      <span className={cx('st-n', !n && 'off')} title="Pazienti con questo studio nell’anamnesi">
                        {n} {n === 1 ? 'paziente' : 'pazienti'}
                      </span>
                      <button
                        type="button"
                        className="iconbtn"
                        onClick={() => dropStudio(s)}
                        aria-label={`Togli lo studio ${s.name || ''}`}
                      >
                        <Ic n="trash" s={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button type="button" className="btn" onClick={() => addStudio()} data-add-studio>
              <Ic n="plus" s={14} /> Aggiungi studio
            </button>
            {found.length > 0 && (
              <div className="callout info" data-found-studios>
                <Ic n="info" s={14} />
                <span>
                  Nelle anamnesi ci sono anche:{' '}
                  {found.map((s, i) => (
                    <React.Fragment key={s.name}>
                      {i ? ', ' : ''}
                      <button type="button" className="link" onClick={() => addStudio(s.name)} data-add-found={s.name}>
                        {s.name}
                      </button>
                      {usage.get(normName(s.name)) ? ` (${usage.get(normName(s.name))})` : ''}
                      {onDropFound && (
                        <button
                          type="button"
                          className="found-x"
                          onClick={() => dropFound(s.name)}
                          aria-label={`Non è uno studio: togli «${s.name}»`}
                          title="Non è uno studio: toglilo"
                          data-drop-found={s.name}
                        >
                          <Ic n="x" s={11} />
                        </button>
                      )}
                    </React.Fragment>
                  ))}
                  . Clicca un nome per aggiungerlo ai tuoi studi, la × se non è uno studio (es. un testo finito lì per
                  errore)
                  {found.length > 1 ? (
                    <>
                      , oppure{' '}
                      <button
                        type="button"
                        className="link"
                        onClick={() => addAll(found.map((s) => s.name))}
                        data-add-all-found
                      >
                        aggiungili tutti
                      </button>
                    </>
                  ) : null}
                  .
                </span>
              </div>
            )}
            <div className="sw-row">
              <Switch
                on={v.online !== false}
                onChange={(on) => change({ ...v, online: on })}
                label="Visite anche online"
                id="prof-online"
              />
              <label htmlFor="prof-online">Visite anche online: «{ONLINE}» si può scegliere come studio</label>
            </div>
            {onOpenMkt && (
              <p className="hint">
                Quanti pazienti per studio e da dove arrivano:{' '}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    flush();
                    onOpenMkt();
                  }}
                >
                  apri il Marketing
                </button>
                .
              </p>
            )}
          </section>
        </div>
        <aside className="prof-side">
          <PdfPreview prac={v} />
        </aside>
      </div>
    </main>
  );
}
