// Libreria dei blocchi (LibraryModal): sfoglia i protocolli e inserisce nel piano un blocco o un pasto già pronto.
import { React, useState, useContext, Fragment } from '../react-shim.js';
import { Ctx, Modal } from './common.jsx';
import { cloneWithNewIds } from '../engine.js';
import { ops } from '../store.js';
import { REG } from '../registry.js';

function blockLabel(b) {
  if (b.type === 'text') return (b.text || (b.items || []).join(' · ')).slice(0, 70) || 'Testo';
  if (b.type === 'table') return `Tabella ${b.rows.length}×${(b.rows[0] || []).length}`;
  return b.title || (b.type === 'foods' ? 'Elenco alimenti' : 'Blocco');
}
const TL = {
  meal: 'Pasto',
  alts: 'Alternative',
  foods: 'Alimenti',
  exchange: 'Scambio',
  text: 'Testo',
  table: 'Tabella',
};
export function LibraryModal({ target, onClose }) {
  const { dispatch } = useContext(Ctx);
  const [pid, setPid] = useState(REG.protocols[0].id);
  const p = REG.protocols.find((x) => x.id === pid);
  const sections = [
    ['Parte generale', p.general],
    ['Piano alimentare', p.plan],
    ['Note', p.notes],
  ];
  const insert = (b) => {
    dispatch({ type: 'edit', fn: ops.insertBlock(target.containerId, target.index, cloneWithNewIds(b)) });
    onClose();
  };
  return (
    <Modal title="Inserisci un blocco da un protocollo" onClose={onClose} wide>
      <div className="lib">
        <ul className="lib-p">
          {REG.protocols.map((x) => (
            <li key={x.id}>
              <button className={x.id === pid ? 'on' : ''} onClick={() => setPid(x.id)}>
                {x.name}
                <small>{x.group}</small>
              </button>
            </li>
          ))}
        </ul>
        <div className="lib-b">
          {sections.map(([name, list]) =>
            list.length ? (
              <Fragment key={name}>
                <h4>{name}</h4>
                {list.map((b) => (
                  <button key={b.id} className="lib-item" onClick={() => insert(b)}>
                    <span className="tag">{TL[b.type]}</span>
                    <span>{blockLabel(b)}</span>
                    <span className="lib-ins">Inserisci</span>
                  </button>
                ))}
              </Fragment>
            ) : null,
          )}
        </div>
      </div>
    </Modal>
  );
}
