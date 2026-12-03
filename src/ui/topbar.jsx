// Barra superiore: home, variante alimentare, alimenti, annulla/ripeti, vista (professionista / paziente / settimana), PDF e menu «File».
// Dal contesto legge il piano (`doc`), `edit` e `dispatch`; tutto il resto arriva dalle props.
import { React, useContext, useRef } from '../react-shim.js';
import { Ctx, Ic, Menu } from './common.jsx';
import { ops } from '../store.js';
import { REG } from '../registry.js';
import { EMBED } from '../embed.js';
import { variantKeys, joinVariants } from '../constraints.js';

export function TopBar({
  screen,
  view,
  setView,
  editProto,
  savedAt,
  draft,
  onSettle,
  canUndo,
  canRedo,
  busy,
  goHome,
  setShowFoods,
  onGuide,
  exportPdf,
  exportWeekPdf,
  saveJson,
  importText,
  setShowIO,
  setShowPrac,
  saveAsProto,
  resetLocal,
}) {
  const { doc, edit, dispatch } = useContext(Ctx);
  const fileRef = useRef(null);
  const vk = variantKeys(doc.variant);
  // le varianti si possono combinare (es. senza lattosio + senza glutine): ogni voce si accende e si spegne
  const varName = vk
    .map((k) => (REG.variants.find((v) => v.key === k) || {}).name)
    .filter(Boolean)
    .join(' + ');
  return (
    <header className="topbar">
      <div
        className="brand"
        role="button"
        tabIndex={0}
        onClick={goHome}
        onKeyDown={(e) => {
          if (e.key === 'Enter') goHome();
        }}
        title="Torna ai protocolli"
      >
        <span className="logo" aria-hidden="true">
          D
        </span>
        <b>Software Dieta</b>
      </div>
      <button className="tb-btn" data-home onClick={goHome} title="Torna alla pagina iniziale">
        <Ic n="file" s={15} /> Home
      </button>
      {screen === 'work' && (
        <span className="tb-wrap" data-tour="tb-var">
          <Menu
            align="left"
            title="Variante alimentare"
            btn="tb-btn"
            trigger={
              <>
                {varName || 'Nessuna variante'} <Ic n="down" s={13} />
              </>
            }
            items={[
              { head: 'Variante (cambia i nomi degli alimenti): se ne possono unire più di una' },
              {
                label: 'Nessuna variante',
                checked: !doc.variant,
                onClick: () => edit(ops.setField(['variant'], null)),
              },
              ...REG.variants.map((v) => ({
                label: v.name,
                checked: vk.includes(v.key),
                onClick: () =>
                  edit(
                    ops.setField(
                      ['variant'],
                      joinVariants(vk.includes(v.key) ? vk.filter((k) => k !== v.key) : [...vk, v.key]),
                    ),
                  ),
              })),
            ]}
          />
        </span>
      )}
      <button className="tb-btn" data-tour="tb-foods" onClick={() => setShowFoods(true)}>
        <Ic n="db" s={15} /> Alimenti
      </button>
      <span className="grow" />
      <button className="tb-btn" data-guide onClick={onGuide} title="Rivedi la guida di questa schermata">
        <Ic n="info" s={15} /> Guida
      </button>
      {screen === 'work' && !editProto && doc.patient.name.trim() && draft && (
        <>
          <span
            className="saved-note draft"
            data-draft
            title="Il piano resta in lavorazione nella cartella del paziente finché non lo salvi"
          >
            In sospeso{doc.copyOfLast ? " · nuovo piano dall'ultimo" : ''}
          </span>
          <button className="tb-btn" onClick={onSettle} data-settle>
            <Ic n="check" s={15} /> Salva piano
          </button>
        </>
      )}
      {screen === 'work' && !editProto && savedAt > 0 && !draft && doc.patient.name.trim() && (
        <span className="saved-note" data-saved title={`Salvato nella cartella di ${doc.patient.name.trim()}`}>
          Salvato<span className="sn-more"> nella cartella di {doc.patient.name.trim()}</span>
        </span>
      )}
      {screen === 'work' && (
        <>
          <button
            className="icon-btn"
            title="Annulla (Ctrl+Z)"
            disabled={!canUndo}
            onClick={() => dispatch({ type: 'undo' })}
          >
            <Ic n="undo" />
          </button>
          <button
            className="icon-btn"
            title="Ripeti (Ctrl+Shift+Z)"
            disabled={!canRedo}
            onClick={() => dispatch({ type: 'redo' })}
          >
            <Ic n="redo" />
          </button>
          <div className="seg view-sw" role="tablist" aria-label="Vista" data-tour="tb-view">
            <button
              role="tab"
              aria-selected={view === 'pro'}
              className={view === 'pro' ? 'on' : ''}
              onClick={() => setView('pro')}
            >
              Professionista
            </button>
            <button
              role="tab"
              aria-selected={view === 'patient'}
              className={view === 'patient' ? 'on' : ''}
              onClick={() => setView('patient')}
            >
              Paziente
            </button>
            <button
              role="tab"
              data-tab-week
              aria-selected={view === 'week'}
              className={view === 'week' ? 'on' : ''}
              onClick={() => setView('week')}
            >
              Settimana
            </button>
          </div>
          <button
            className="btn primary"
            data-topbar-pdf
            onClick={view === 'week' ? exportWeekPdf : exportPdf}
            disabled={busy || (view === 'week' && !doc.week)}
            title={
              view === 'week'
                ? doc.week
                  ? 'PDF del piano settimanale: una pagina, senza note'
                  : 'Crea prima il piano settimanale'
                : undefined
            }
          >
            <Ic n="download" s={15} /> {busy ? 'Creo il PDF…' : view === 'week' ? 'PDF settimanale' : 'PDF paziente'}
          </button>
          <Menu
            title="File"
            trigger={<Ic n="dots" />}
            items={[
              { icon: 'download', label: 'Salva piano (.json)', onClick: saveJson },
              {
                icon: 'upload',
                label: 'Apri piano (.json)…',
                onClick: () => fileRef.current && fileRef.current.click(),
              },
              { icon: 'copy', label: 'Copia / incolla JSON…', onClick: () => setShowIO(true) },
              { icon: 'plus', label: 'Salva come protocollo…', onClick: saveAsProto },
              { sep: true },
              {
                icon: 'file',
                label: EMBED ? 'Profilo (intestazione dei PDF)…' : 'Intestazione del documento…',
                onClick: () => setShowPrac(true),
              },
              ...(resetLocal
                ? [
                    { sep: true },
                    {
                      icon: 'trash',
                      label: 'Annulla tutte le modifiche locali',
                      onClick: resetLocal,
                    },
                  ]
                : []),
            ]}
          />
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files && e.target.files[0];
              if (f) {
                const r = new FileReader();
                r.onload = () => importText(String(r.result));
                r.readAsText(f);
              }
              e.target.value = '';
            }}
          />
        </>
      )}
    </header>
  );
}
