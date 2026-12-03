// Copia della tabella delle Misurazioni negli appunti, con la finestra di riserva per copiare a mano.
import React, { useEffect, useRef } from 'react';
import { Modal } from '../ui.jsx';

// copia negli appunti: prima il modo moderno, poi quello classico; se nessuno è permesso (riquadro protetto) restituisce false
export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    /* si prova l'altro modo */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch (e) {
    return false;
  }
}

// ---------------------------------------------------------------- finestra di riserva per copiare a mano
export function CopyDialog({ text, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.focus();
      ref.current.select();
    }
  }, []);
  return (
    <Modal
      title="Copia la tabella"
      onClose={onClose}
      foot={
        <button type="button" className="btn primary" onClick={onClose}>
          Chiudi
        </button>
      }
    >
      <p className="para">
        Il programma non può scrivere negli appunti da qui. Il testo è già selezionato: premi <kbd>Ctrl</kbd>+
        <kbd>C</kbd> (su Mac <kbd>⌘</kbd>+<kbd>C</kbd>) e incollalo in Excel.
      </p>
      <textarea ref={ref} className="inp ms-pt" rows={10} readOnly value={text} spellCheck={false} data-ms-copy-text />
    </Modal>
  );
}
