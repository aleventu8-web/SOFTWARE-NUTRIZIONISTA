// Finestre di dialogo dell'app: nome di un protocollo, intestazione del documento, salva / apri piano (JSON).
import { React, useState, useMemo } from '../react-shim.js';
import { Modal } from './common.jsx';
import { wdbIsDefault } from '../week/db.js';
import { REG } from '../registry.js';
import { foodsRev } from '../foodsync.js';

export function NameModal({ dlg, onOk, onClose }) {
  const [v, setV] = useState(dlg.value);
  const go = () => {
    const n = v.trim();
    if (n) onOk(n);
  };
  return (
    <Modal
      title={dlg.title}
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            Annulla
          </button>
          <button className="btn primary" disabled={!v.trim()} onClick={go}>
            {dlg.ok}
          </button>
        </>
      }
    >
      {dlg.hint && <p className="muted">{dlg.hint}</p>}
      <label className="fld wide">
        <span>Nome del protocollo</span>
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go();
          }}
        />
      </label>
    </Modal>
  );
}

export function PracModal({ prac, onSave, onClose }) {
  const [p, setP] = useState(prac);
  return (
    <Modal
      title="Intestazione del documento"
      onClose={onClose}
      foot={
        <>
          <button className="btn" onClick={onClose}>
            Annulla
          </button>
          <button
            className="btn primary"
            onClick={() => {
              onSave(p);
              onClose();
            }}
          >
            Salva
          </button>
        </>
      }
    >
      <p className="muted">Compare in alto e nel piè di pagina del PDF per il paziente.</p>
      <label className="fld wide">
        <span>Cognome e nome</span>
        <input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
      </label>
      <label className="fld wide">
        <span>Qualifica</span>
        <input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} />
      </label>
      <label className="fld wide">
        <span>Contatti (facoltativo)</span>
        <input
          value={p.contact}
          placeholder="sito, telefono, email…"
          onChange={(e) => setP({ ...p, contact: e.target.value })}
        />
      </label>
    </Modal>
  );
}

export function IOModal({ doc, foodsChanged, foods, wdb, onImport, onClose, toast }) {
  const [text, setText] = useState('');
  const payload = useMemo(
    () =>
      JSON.stringify(
        {
          app: 'software-dieta',
          v: 1,
          doc,
          ...(foodsChanged ? { foods, foodsRev: foodsRev(REG.foods) } : {}),
          ...(wdb && !wdbIsDefault(wdb) ? { wdb } : {}),
        },
        null,
        1,
      ),
    [doc, foodsChanged, foods, wdb],
  );
  const [mode, setMode] = useState('export');
  return (
    <Modal title="Salva / apri piano (JSON)" onClose={onClose} wide>
      <div className="seg" role="tablist">
        <button className={mode === 'export' ? 'on' : ''} onClick={() => setMode('export')}>
          Esporta
        </button>
        <button className={mode === 'import' ? 'on' : ''} onClick={() => setMode('import')}>
          Importa
        </button>
      </div>
      {mode === 'export' ? (
        <>
          <p className="muted">
            Se il salvataggio come file non è disponibile, copia il testo e incollalo in un file .json.
          </p>
          <textarea className="io" readOnly value={payload} onFocus={(e) => e.target.select()} />
          <div className="io-act">
            <button
              className="btn"
              onClick={() => {
                try {
                  navigator.clipboard.writeText(payload).then(
                    () => toast('Copiato negli appunti'),
                    () => toast('Copia non riuscita: seleziona il testo e copialo'),
                  );
                } catch (e) {
                  toast('Copia non riuscita: seleziona il testo e copialo');
                }
              }}
            >
              Copia negli appunti
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">
            Incolla qui il contenuto di un file .json esportato in precedenza (sostituisce il piano corrente; puoi
            annullare con Ctrl+Z).
          </p>
          <textarea
            className="io"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='{ "app": "software-dieta" … }'
          />
          <div className="io-act">
            <button
              className="btn primary"
              disabled={!text.trim()}
              onClick={() => {
                if (onImport(text)) onClose();
              }}
            >
              Importa
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
