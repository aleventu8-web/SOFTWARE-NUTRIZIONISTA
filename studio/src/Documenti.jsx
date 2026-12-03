// Scheda «PDF» della cartella: tutti i PDF esportati per questo paziente (dieta, scheda di allenamento, anamnesi, relazione),
// salvati da soli quando si esportano (App.jsx → keepPdf). Cliccando un PDF: la vista Paziente del piano da cui è nato (è come il
// PDF, pagina per pagina), lo si salva di nuovo sul computer, lo si manda per email protetto da password (Invio.jsx) o lo si toglie
// dall'archivio. In fondo il registro degli invii per email.
// DATI PERSONALI: i PDF restano solo su questo dispositivo (studio/src/media.js).
import React, { useEffect, useState } from 'react';
import { Ic, Modal, Confirm, cx, toast } from './ui.jsx';
import { fmtDay } from './util.js';
import { listFiles, deleteFile, MEDIA_EVENT, notifyMedia } from './media.js';
import { saveFile, saveMessage } from './host.js';
import { readMail } from './data.js';
import { InvioEmail, MailLog } from './Invio.jsx';

const KIND = {
  diet: ['leaf', 'Dieta'],
  train: ['dumbbell', 'Allenamento'],
  anam: ['clipboard', 'Anamnesi'],
  report: ['trend', 'Relazione'],
  altro: ['folder', 'Altro'],
};
const kb = (n) =>
  n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export function usePdfCount(pid) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () =>
      listFiles(pid)
        .then((l) => setN(l.length))
        .catch(() => setN(0));
    load();
    const f = (e) => {
      if (!e.detail || e.detail.pid === pid) load();
    };
    window.addEventListener(MEDIA_EVENT, f);
    return () => window.removeEventListener(MEDIA_EVENT, f);
  }, [pid]);
  return n;
}

export function Documenti({ p, onOpenPlan, onMail }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [ask, setAsk] = useState(null);
  const [filter, setFilter] = useState('');
  const [send, setSend] = useState(null); // null oppure elenco degli id già scelti
  const load = () =>
    listFiles(p.id)
      .then(setList)
      .catch(() => setList([]));
  useEffect(() => {
    load();
    const f = (e) => {
      if (!e.detail || e.detail.pid === p.id) load();
    };
    window.addEventListener(MEDIA_EVENT, f);
    return () => window.removeEventListener(MEDIA_EVENT, f);
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list) return null;
  const kinds = [...new Set(list.map((x) => x.kind || 'altro'))];
  const shown = filter ? list.filter((x) => (x.kind || 'altro') === filter) : list;
  const planOf = (f) =>
    f.planId && f.kind === 'diet'
      ? p.dPlans.some((x) => x.id === f.planId)
      : f.planId && f.kind === 'train'
        ? p.tPlans.some((x) => x.id === f.planId)
        : false;
  const log = readMail(p).log;
  const sentOf = (id) =>
    log
      .filter(
        (x) =>
          (x.files || []).some((f) => f.id === id) && (x.how === 'gmail' || x.how === 'gmail-bozza' || x.how === 'eml'),
      )
      .slice(-1)[0];
  const again = async (f) => {
    try {
      await saveFile(f.name, f.blob);
      toast('PDF salvato');
    } catch (e) {
      toast(saveMessage(e), { tone: 'bad' });
    }
  };
  return (
    <section className="card docs" data-docs>
      <div className="tc-h">
        <h2>
          <Ic n="folder" s={17} /> PDF esportati {list.length > 0 && <small>{list.length}</small>}
        </h2>
        {list.length > 0 && onMail && (
          <button type="button" className="btn" onClick={() => setSend([])} data-mail-open>
            <Ic n="external" s={14} /> Invia per email
          </button>
        )}
        {kinds.length > 1 && (
          <div className="seg" role="group" aria-label="Tipo">
            <button type="button" className={cx('seg-b', !filter && 'on')} onClick={() => setFilter('')}>
              Tutti
            </button>
            {kinds.map((k) => (
              <button
                type="button"
                key={k}
                className={cx('seg-b', filter === k && 'on')}
                onClick={() => setFilter(k)}
                data-docs-kind={k}
              >
                {(KIND[k] || KIND.altro)[1]}
              </button>
            ))}
          </div>
        )}
      </div>
      {!list.length ? (
        <p className="hint" data-docs-empty>
          Qui si salvano da soli tutti i PDF che esporti per questo paziente: dieta, scheda di allenamento, anamnesi e
          relazione. Restano solo su questo dispositivo.
        </p>
      ) : (
        <ul className="docs-l">
          {shown.map((f) => {
            const [ic, lab] = KIND[f.kind] || KIND.altro;
            return (
              <li key={f.id}>
                <button type="button" className="docs-it" onClick={() => setOpen(f)} data-doc={f.kind || 'altro'}>
                  <span className={cx('docs-ic', f.kind)}>
                    <Ic n={ic} s={16} />
                  </span>
                  <span className="docs-n">
                    <b>{f.name}</b>
                    <small>
                      {lab} · {fmtDay(f.d)} · {kb(f.size)}
                      {sentOf(f.id) ? (
                        <span className="docs-sent" data-doc-sent>
                          {' '}
                          · per email il {fmtDay(sentOf(f.id).at)}
                        </span>
                      ) : null}
                    </small>
                  </span>
                  <Ic n="chevron" s={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {open && (
        <Modal
          title={open.name}
          onClose={() => setOpen(null)}
          foot={
            <>
              <button
                type="button"
                className="btn ghost docs-del"
                onClick={() =>
                  setAsk({
                    title: 'Togliere questo PDF dalla cartella?',
                    danger: true,
                    yes: 'Togli',
                    body: 'Il PDF sparisce dall’archivio della cartella su questo dispositivo. Le copie che hai già salvato sul computer restano.',
                    onYes: async () => {
                      await deleteFile(open.id);
                      setOpen(null);
                      notifyMedia(p.id);
                      toast('PDF tolto dalla cartella');
                    },
                  })
                }
                data-doc-del
              >
                <Ic n="trash" s={14} /> Togli
              </button>
              <span style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => again(open)} data-doc-save>
                <Ic n="download" s={14} /> Salva sul computer
              </button>
              {onMail && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    const id = open.id;
                    setOpen(null);
                    setSend([id]);
                  }}
                  data-doc-mail
                >
                  <Ic n="external" s={14} /> Invia per email
                </button>
              )}
              {planOf(open) && (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    const f = open;
                    setOpen(null);
                    onOpenPlan(f.kind, f.planId, 'patient');
                  }}
                  data-doc-view
                >
                  <Ic n="external" s={14} /> Anteprima (vista Paziente)
                </button>
              )}
            </>
          }
        >
          <div className="docs-det" data-doc-det>
            <p>
              <b>{(KIND[open.kind] || KIND.altro)[1]}</b> · esportato il {fmtDay(open.d)} · {kb(open.size)}
            </p>
            {planOf(open) ? (
              <p className="hint">
                «Anteprima» apre il piano da cui è nato questo PDF nella vista Paziente, impaginata come il PDF. Se dopo
                l’esportazione hai cambiato il piano, vedi la versione attuale; il PDF salvato qui resta quello di
                allora.
              </p>
            ) : open.kind === 'diet' || open.kind === 'train' ? (
              <p className="hint">
                Il piano da cui è nato questo PDF non c’è più: puoi solo salvarlo di nuovo sul computer.
              </p>
            ) : (
              <p className="hint">
                Dentro Claude il browser non mostra i PDF nella pagina: salvalo sul computer per aprirlo.
              </p>
            )}
          </div>
        </Modal>
      )}
      <MailLog log={log} />
      {send && <InvioEmail p={p} files={list} pre={send} onClose={() => setSend(null)} onSave={onMail} />}
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </section>
  );
}
