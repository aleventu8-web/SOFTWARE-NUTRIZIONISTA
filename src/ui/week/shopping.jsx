// Piano settimanale · lista della spesa: somma gli alimenti dei giorni scelti, per reparto; si spunta, si copia, si scarica in PDF.
import { React, useState, useMemo, useContext } from '../../react-shim.js';
import { Ic, Modal, Ctx } from '../common.jsx';
import { DAYS, DAYS_S } from '../../week/index.js';
import { shoppingList, shoppingText, daysLabel } from '../../week/shopping.js';

// copia negli appunti; se l'API non c'è o è bloccata (pagine incorporate) prova il vecchio metodo
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    /* si prova l'altro metodo */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch (e) {
    return false;
  }
}

export function ShoppingDialog({ doc, db, week, onPdf, busy, onClose }) {
  const { toast } = useContext(Ctx);
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]);
  const [done, setDone] = useState({});
  const [manual, setManual] = useState(null);
  const list = useMemo(() => shoppingList(week, db, { days }), [week, db, days]);
  const all = days.length === 7;
  const toggleDay = (d) =>
    setDays((cur) =>
      cur.includes(d) ? (cur.length > 1 ? cur.filter((x) => x !== d) : cur) : [...cur, d].sort((a, b) => a - b),
    );
  const ticked = list.sections.reduce((n, s) => n + s.items.filter((i) => done[i.key]).length, 0);
  const copy = async () => {
    const text = shoppingText(list, { patient: doc.patient.name || '' });
    if (await copyText(text)) {
      setManual(null);
      toast('Elenco copiato: incollalo dove ti serve');
    } else setManual(text);
  };
  return (
    <Modal
      title="Lista della spesa"
      onClose={onClose}
      foot={
        <>
          <button className="btn" data-shop-copy onClick={copy} disabled={!list.count}>
            <Ic n="copy" s={14} /> Copia l’elenco
          </button>
          <button className="btn primary" data-shop-pdf onClick={() => onPdf(list)} disabled={busy || !list.count}>
            <Ic n="download" s={14} /> {busy ? 'Creo il PDF…' : 'Scarica il PDF'}
          </button>
        </>
      }
    >
      <div className="shop" data-shop>
        <p className="muted shop-lead">
          Somma gli alimenti del piano settimanale per la spesa. Scegli i giorni che vuoi coprire: i pasti tolti dalla
          settimana non sono inclusi.
        </p>
        <div className="shop-days" role="group" aria-label="Giorni da includere">
          {DAYS.map((d, i) => (
            <button
              key={d}
              type="button"
              className={'shop-day' + (days.includes(i) ? ' on' : '')}
              aria-pressed={days.includes(i)}
              title={d}
              data-shop-day={i}
              onClick={() => toggleDay(i)}
            >
              {DAYS_S[i]}
            </button>
          ))}
          <button
            type="button"
            className="btn tiny"
            data-shop-all
            disabled={all}
            onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}
          >
            Tutta la settimana
          </button>
        </div>
        <p className="shop-sum" data-shop-sum>
          <b>{list.count}</b> {list.count === 1 ? 'voce' : 'voci'} · {daysLabel(list.days)}
          {ticked > 0 && <span className="muted"> · {ticked} già nel carrello</span>}
        </p>
        {!list.count && <p className="muted">Nessun alimento nei giorni scelti.</p>}
        <div className="shop-cols">
          {list.sections.map((s) => (
            <section key={s.id} className="shop-sec" data-shop-sec={s.id}>
              <h3>{s.label}</h3>
              <ul>
                {s.items.map((i) => (
                  <li key={i.key} className={done[i.key] ? 'done' : ''}>
                    <label
                      title={
                        i.times > 1
                          ? `Compare ${i.times} volte: ${i.days.map((d) => DAYS_S[d]).join(', ')}`
                          : DAYS[i.days[0]]
                      }
                    >
                      <input
                        type="checkbox"
                        data-shop-item={i.key}
                        checked={!!done[i.key]}
                        onChange={(e) => setDone({ ...done, [i.key]: e.target.checked })}
                      />
                      <span className="shop-n">{i.name}</span>
                      {i.qty && <b className="shop-q num">{i.qty}</b>}
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {manual && (
          <div className="shop-manual" data-shop-manual>
            <p className="muted">Il browser non permette di copiare da qui: seleziona il testo e copialo.</p>
            <textarea className="io" readOnly value={manual} onFocus={(e) => e.target.select()} />
          </div>
        )}
        <p className="muted shop-note">
          Pesi come nel piano: a crudo e al netto degli scarti (per frutta con buccia, pesce o carne con l’osso conviene
          prenderne un po’ di più). Latte e bevande sono in ml (1 g ≈ 1 ml). Le voci «a piacere» non hanno una quantità
          fissa.
        </p>
      </div>
    </Modal>
  );
}
