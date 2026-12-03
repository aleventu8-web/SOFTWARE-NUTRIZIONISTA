// Pagina «Cestino»: diete e programmi di allenamento eliminati negli ultimi 15 giorni (src/trash.js). Si ripristinano nella cartella
// del paziente o si cancellano subito; dopo 15 giorni spariscono da soli. Sono dati personali: solo sul dispositivo e nelle copie.
import React, { useState } from 'react';
import { Ic, cx } from './ui.jsx';
import { readTrash, restoreFromTrash, dropFromTrash, emptyTrash, daysLeft, TRASH_DAYS } from '../../src/trash.js';
import { fmtDay } from './util.js';

export default function Cestino({ onAfter, onAsk, onOpenWho }) {
  const [, setN] = useState(0);
  const list = readTrash();
  const refresh = () => {
    setN((n) => n + 1);
    onAfter && onAfter();
  };
  const restore = (e) => {
    const r = restoreFromTrash(e.id);
    refresh();
    if (r && onOpenWho) onOpenWho(r);
  };
  const del = (e) =>
    onAsk({
      title: 'Eliminare definitivamente?',
      danger: true,
      yes: 'Elimina per sempre',
      body: `${e.label} di ${e.who || 'senza nome'} sarà cancellato subito e non si potrà più recuperare.`,
      onYes: () => {
        dropFromTrash(e.id);
        refresh();
      },
    });
  const all = () =>
    onAsk({
      title: 'Svuotare il cestino?',
      danger: true,
      yes: 'Svuota',
      body: `${list.length === 1 ? 'Il piano sarà cancellato' : `I ${list.length} piani saranno cancellati`} subito e non si potranno più recuperare.`,
      onYes: () => {
        emptyTrash();
        refresh();
      },
    });
  return (
    <main className="page trash" data-page="trash">
      <header className="ph">
        <div>
          <h1>Cestino</h1>
          <p>
            Diete e programmi di allenamento eliminati. Restano qui {TRASH_DAYS} giorni: puoi ripristinarli nella
            cartella del paziente, poi si cancellano da soli.
          </p>
        </div>
        {list.length > 0 && (
          <button type="button" className="btn ghost tr-empty" onClick={all} data-trash-empty>
            <Ic n="trash" s={14} /> Svuota il cestino
          </button>
        )}
      </header>
      {!list.length ? (
        <p className="empty" data-trash-none>
          Il cestino è vuoto.
        </p>
      ) : (
        <ul className="tr-list" data-trash-list>
          {list.map((e) => {
            const left = daysLeft(e);
            return (
              <li key={e.id} className="tr-it" data-trash-item={e.app}>
                <span className={cx('tr-ic', e.app)}>
                  <Ic n={e.app === 'diet' ? 'leaf' : 'dumbbell'} s={16} />
                </span>
                <div className="tr-main">
                  <b>{e.who || 'Senza nome'}</b>
                  <span>
                    {e.label}
                    {e.date ? ` · ${fmtDay(e.date)}` : ''}
                  </span>
                </div>
                <span className={cx('tr-left', left <= 2 && 'soon')} title={`Eliminato il ${fmtDay(e.deletedAt)}`}>
                  {left <= 0
                    ? 'si cancella oggi'
                    : left === 1
                      ? 'si cancella domani'
                      : `si cancella tra ${left} giorni`}
                </span>
                <button type="button" className="btn sm" onClick={() => restore(e)} data-trash-restore>
                  <Ic n="reset" s={13} /> Ripristina
                </button>
                <button
                  type="button"
                  className="iconbtn"
                  title="Elimina definitivamente"
                  onClick={() => del(e)}
                  data-trash-del
                >
                  <Ic n="x" s={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
