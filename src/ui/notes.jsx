// Finestra delle note precompilate: si scelgono e si aggiungono alle note finali del piano.
import { React, useState } from '../react-shim.js';
import { Modal, Ic } from './common.jsx';
import { NOTE_PRESETS, blocksToText, textToBlocks } from '../notes.js';

const preview = (it) =>
  it.blocks
    .map((b) => (b.kind === 'ul' ? (b.items || []).join(' ') : b.text))
    .join(' ')
    .slice(0, 110);

// Elenco di note da inserire nelle note finali. Ogni voce si modifica (testo semplice) e si può ripristinare l'originale;
// "Altro" permette di scriverne una nuova e tenerla in elenco.
export function NotesModal({ custom, protoNotes, onAdd, onSave, onDelete, onClose }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [keep, setKeep] = useState(true);
  const [added, setAdded] = useState({});
  const [ed, setEd] = useState(null); // { id, title, text }
  const byId = (id) => custom.find((x) => x.id === id);
  const items = [
    ...NOTE_PRESETS.map((p) => ({ ...(byId(p.id) || p), preset: true, changed: !!byId(p.id) })),
    ...custom.filter((c) => !NOTE_PRESETS.some((p) => p.id === c.id)).map((c) => ({ ...c, preset: false })),
  ];
  const hasProto = (protoNotes || []).some((b) =>
    b.kind === 'ul' ? (b.items || []).some((x) => x.trim()) : (b.text || '').trim(),
  );
  const add = (it) => {
    onAdd(it.blocks);
    setAdded((a) => ({ ...a, [it.id]: (a[it.id] || 0) + 1 }));
  };
  const addNew = () => {
    const t = title.trim();
    const body = text.trim();
    if (!t && !body) return;
    const blocks = [...(t ? [{ kind: 'h3', text: t }] : []), ...(body ? [{ kind: 'p', text: body }] : [])];
    onAdd(blocks);
    if (keep && t) onSave({ id: 'nc' + Date.now().toString(36), title: t, blocks });
    setTitle('');
    setText('');
  };
  const saveEd = () => {
    const t = ed.title.trim();
    const b = textToBlocks(ed.text);
    if (!t || !b.length) return;
    onSave({ id: ed.id, title: t, blocks: b });
    setEd(null);
  };
  const row = (it) => (
    <li key={it.id} className="np-row" data-note={it.id}>
      {ed && ed.id === it.id ? (
        <div className="np-edit">
          <input
            value={ed.title}
            onChange={(e) => setEd({ ...ed, title: e.target.value })}
            aria-label="Nome della nota"
          />
          <textarea
            rows={Math.min(16, Math.max(5, ed.text.split('\n').length + 1))}
            value={ed.text}
            onChange={(e) => setEd({ ...ed, text: e.target.value })}
            aria-label="Testo della nota"
            data-note-text
          />
          <span className="muted np-help">
            Una riga = un paragrafo. Inizia con "- " per un elenco puntato, con "## " per un sottotitolo, con "# " per
            un titolo.
          </span>
          <div className="pc-act">
            <button className="btn primary tiny" onClick={saveEd} data-note-save>
              Salva nell'elenco
            </button>
            <button className="btn tiny" onClick={() => setEd(null)}>
              Annulla
            </button>
            {it.preset && it.changed && (
              <button
                className="btn tiny ghost"
                onClick={() => {
                  onDelete(it.id);
                  setEd(null);
                }}
              >
                Ripristina originale
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="np-info">
            <b>
              {it.title}
              {it.changed ? ' (modificata)' : ''}
            </b>
            <span className="muted">{preview(it)}…</span>
          </div>
          <div className="pc-act">
            <button className="btn primary tiny" onClick={() => add(it)} data-note-add>
              {added[it.id] ? 'Aggiunta ✓ · di nuovo' : 'Aggiungi'}
            </button>
            <button
              className="btn tiny"
              onClick={() => setEd({ id: it.id, title: it.title, text: blocksToText(it.blocks) })}
              data-note-edit
            >
              Modifica
            </button>
            {!it.preset && (
              <button className="btn tiny ghost" title="Elimina dall'elenco" onClick={() => onDelete(it.id)}>
                <Ic n="trash" s={13} />
              </button>
            )}
          </div>
        </>
      )}
    </li>
  );
  return (
    <Modal
      title="Note precompilate"
      wide
      onClose={onClose}
      foot={
        <button className="btn primary" onClick={onClose}>
          Fatto
        </button>
      }
    >
      <p className="muted">
        Ogni nota si aggiunge in fondo alle note finali e poi si può modificare liberamente nel piano. Con "Modifica"
        cambi invece la nota nell'elenco, per tutti i piani futuri.
      </p>
      <ul className="np-list">
        {hasProto && (
          <li className="np-row" data-note="proto-notes">
            <div className="np-info">
              <b>Note di questo protocollo</b>
              <span className="muted">{preview({ blocks: protoNotes })}…</span>
            </div>
            <div className="pc-act">
              <button
                className="btn primary tiny"
                onClick={() => add({ id: 'proto-notes', blocks: protoNotes })}
                data-note-add
              >
                {added['proto-notes'] ? 'Aggiunta ✓ · di nuovo' : 'Aggiungi'}
              </button>
            </div>
          </li>
        )}
        {items.map(row)}
      </ul>
      <div className="np-other" data-note-other>
        <b>Altro: scrivi una nuova nota</b>
        <input
          placeholder="Titolo (anche il nome nell'elenco)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea rows={4} placeholder="Testo della nota" value={text} onChange={(e) => setText(e.target.value)} />
        <label className="switch">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <span className="sw" />
          <span>Tienila nell'elenco per i prossimi piani</span>
        </label>
        <div>
          <button className="btn" onClick={addNew} disabled={!title.trim() && !text.trim()} data-note-new>
            <Ic n="plus" s={14} /> Aggiungi questa nota
          </button>
        </div>
      </div>
    </Modal>
  );
}
