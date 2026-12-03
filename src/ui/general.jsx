// «Parte generale» del piano scritta come un documento, con lo stesso sistema della scheda di allenamento:
// titoli, sottotitoli, paragrafi, elenchi, note, tabelle e interruzioni di pagina, senza riquadri intorno.
// Ogni titolo si comprime con un clic; «Comprimi / Espandi tutto». Gli strumenti di un blocco compaiono al passaggio del mouse.
// I blocchi sono quelli di sempre (`doc.general`: text, table, pagebreak); cambia solo come si scrivono.
import { React, useContext, useEffect, useMemo, useState } from '../react-shim.js';
import { Ctx, Ic, AutoTextarea } from './common.jsx';
import { GridTable } from './gridtable.jsx';
import { ops, newBlock } from '../store.js';
import { findBlock } from '../engine.js';
import { hiddenByFold, countUnder, isHead } from '../docfold.js';

const KINDS = { h2: 'Titolo', h3: 'Sottotitolo', p: 'Paragrafo', ul: 'Elenco', note: 'Nota' };
const ADD = [
  ['h2', 'Titolo'],
  ['h3', 'Sottotitolo'],
  ['p', 'Paragrafo'],
  ['ul', 'Elenco'],
  ['note', 'Nota'],
  ['table', 'Tabella'],
  ['pagebreak', 'Nuova pagina'],
];
const PH = {
  h2: 'Titolo (es. Linee guida generali)',
  h3: 'Sottotitolo',
  p: 'Scrivi qui il testo: indicazioni pratiche, regole di cottura, avvisi…',
  ul: 'Una voce per riga',
  note: 'Nota messa in evidenza',
};

// cambio di tipo: l'elenco tiene le voci in `items`, gli altri il testo in `text`
function kindPatch(b, k) {
  const p = { kind: k };
  if (k === 'ul' && b.kind !== 'ul') {
    p.items = (b.text || '').split('\n').filter((x) => x.trim() !== '');
    if (!p.items.length) p.items = [''];
    p.text = undefined;
  }
  if (k !== 'ul' && b.kind === 'ul') {
    p.text = (b.items || []).join('\n');
    p.items = undefined;
  }
  return p;
}

export function GeneralDoc({
  blocks,
  containerId = 'general',
  head = 'Testi iniziali',
  empty = 'Nessun testo iniziale. Aggiungi un titolo o un paragrafo: comparirà all’inizio del PDF, prima del piano.',
  noLib = false,
}) {
  const { dispatch, textBy, openLib: lib } = useContext(Ctx);
  const openLib = noLib ? null : lib;
  const [folded, setFolded] = useState(() => new Set());
  const [focus, setFocus] = useState(null);
  const hid = useMemo(() => hiddenByFold(blocks, folded), [blocks, folded]);
  const heads = blocks.filter(isHead);
  const edit = (fn, key) => dispatch({ type: 'edit', fn, key });
  useEffect(() => {
    if (!focus) return;
    const el = document.querySelector(`[data-gb="${focus}"] textarea, [data-gb="${focus}"] input`);
    if (el) el.focus();
    setFocus(null);
  }, [focus]);
  const insert = (index, kind) => {
    const b = newBlock(kind);
    if (b.kind === 'h2' || b.kind === 'h3') b.text = ''; // il titolo si scrive da zero: il suggerimento è nel segnaposto
    edit(ops.insertBlock(containerId, index, b));
    setFocus(b.id);
  };
  const fold = (id) =>
    setFolded((f) => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <div className="dgen gen" data-gen data-container={containerId}>
      <div className="gen-top">
        <h5>{head}</h5>
        {heads.length > 0 && (
          <>
            <button
              type="button"
              className="btn tiny ghost"
              onClick={() => setFolded(new Set(heads.map((b) => b.id)))}
              data-gen-foldall
            >
              <Ic n="up" s={12} /> Comprimi tutto
            </button>
            <button type="button" className="btn tiny ghost" onClick={() => setFolded(new Set())} data-gen-openall>
              <Ic n="down" s={12} /> Espandi tutto
            </button>
          </>
        )}
      </div>
      {!blocks.length && <p className="hint-line">{empty}</p>}
      {blocks.map((b, i) => {
        if (hid.has(b.id)) return null;
        const head = isHead(b);
        const isF = head && folded.has(b.id);
        const under = isF ? countUnder(blocks, i) : 0;
        const tf = (b.type === 'text' && textBy && textBy.get(b.id)) || [];
        const kindCls = b.type === 'text' ? 'k-' + b.kind : 'k-' + b.type;
        return (
          <div
            key={b.id}
            className={'gb ' + kindCls + (b.hidden ? ' is-hidden' : '') + (isF ? ' folded' : '')}
            data-gb={b.id}
            data-kind={b.type === 'text' ? b.kind : b.type}
            id={'blk-' + b.id}
          >
            {head ? (
              <button
                type="button"
                className="gb-fold"
                onClick={() => fold(b.id)}
                aria-expanded={!isF}
                title={isF ? 'Espandi' : 'Comprimi'}
              >
                <Ic n={isF ? 'chev' : 'down'} s={14} />
              </button>
            ) : (
              <span className="gb-fold sp" />
            )}
            <div className="gb-main">
              <Body b={b} edit={edit} />
              {isF && under > 0 && (
                <span className="gb-more">{under === 1 ? '1 blocco nascosto' : `${under} blocchi nascosti`}</span>
              )}
              {b.hidden && (
                <span className="gb-priv">
                  <Ic n="eyeoff" s={12} /> solo professionista: non compare nel PDF
                </span>
              )}
              {tf.length > 0 && (
                <ul className="txt-flags" data-txt-flags>
                  {tf.slice(0, 8).map((f, j) => (
                    <li key={j} className={f.level} data-txt-flag={f.level}>
                      <Ic n="warn" s={13} />
                      <span>
                        <b>«{f.word}»</b> — {f.why}.{' '}
                        <i>{f.sentence.length > 90 ? f.sentence.slice(0, 90) + '…' : f.sentence}</i>
                      </span>
                    </li>
                  ))}
                  {tf.length > 8 && <li className="more">… e altri {tf.length - 8}</li>}
                </ul>
              )}
            </div>
            <span className="gb-tools">
              {b.type === 'text' && (
                <select
                  className="kind-sel gb-kind"
                  value={b.kind}
                  aria-label="Tipo di testo"
                  onChange={(e) => edit(ops.patchBlock(b.id, kindPatch(b, e.target.value)))}
                >
                  {Object.entries(KINDS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
              {b.type === 'table' && (
                <button
                  type="button"
                  className={'icon-btn tiny' + (b.header ? ' on' : '')}
                  onClick={() => edit(ops.patchBlock(b.id, { header: !b.header }))}
                  title={b.header ? 'Prima riga normale' : 'Prima riga come intestazione'}
                  aria-label="Prima riga come intestazione"
                  data-gb-header
                >
                  <Ic n="list" s={14} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn tiny"
                onClick={() => insert(i + 1, 'p')}
                title="Aggiungi un paragrafo sotto"
                aria-label="Aggiungi sotto"
              >
                <Ic n="plus" s={14} />
              </button>
              <button
                type="button"
                className="icon-btn tiny"
                disabled={i === 0}
                onClick={() => edit(ops.shiftBlock(b.id, -1))}
                title="Sposta su"
                aria-label="Sposta su"
              >
                <Ic n="up" s={14} />
              </button>
              <button
                type="button"
                className="icon-btn tiny"
                disabled={i === blocks.length - 1}
                onClick={() => edit(ops.shiftBlock(b.id, 1))}
                title="Sposta giù"
                aria-label="Sposta giù"
              >
                <Ic n="down" s={14} />
              </button>
              <button
                type="button"
                className="icon-btn tiny"
                onClick={() => edit(ops.duplicateBlock(b.id))}
                title="Duplica"
                aria-label="Duplica"
              >
                <Ic n="copy" s={14} />
              </button>
              {b.type !== 'pagebreak' && (
                <button
                  type="button"
                  className={'icon-btn tiny' + (b.hidden ? ' on' : '')}
                  onClick={() => edit(ops.patchBlock(b.id, { hidden: !b.hidden }))}
                  title={b.hidden ? 'Mostra nel PDF del paziente' : 'Solo professionista (non compare nel PDF)'}
                  aria-label="Visibile al paziente"
                  data-gb-hide
                >
                  <Ic n={b.hidden ? 'eyeoff' : 'eye'} s={14} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn tiny"
                onClick={() => edit(ops.removeBlock(b.id))}
                title="Elimina"
                aria-label="Elimina"
              >
                <Ic n="trash" s={14} />
              </button>
            </span>
          </div>
        );
      })}
      <div className="gen-add">
        {ADD.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className="btn tiny ghost"
            onClick={() => insert(blocks.length, k)}
            data-gen-add={k}
          >
            <Ic n="plus" s={12} /> {l}
          </button>
        ))}
        {openLib && (
          <button
            type="button"
            className="btn tiny ghost"
            onClick={() => openLib({ containerId, index: blocks.length })}
            data-gen-lib
          >
            <Ic n="lib" s={12} /> Da un altro protocollo…
          </button>
        )}
      </div>
    </div>
  );
}

function Body({ b, edit }) {
  if (b.type === 'pagebreak')
    return (
      <span className="gb-pb">
        <Ic n="file" s={13} /> Nuova pagina — da qui il PDF riparte su una pagina nuova
      </span>
    );
  if (b.type === 'table') {
    const apply = (rows, key) =>
      edit((d) => {
        findBlock(d, b.id).block.rows = rows;
      }, key);
    return <GridTable id={b.id} rows={b.rows} header={!!b.header} apply={apply} />;
  }
  if (b.type !== 'text') return null;
  const set = (p) => edit(ops.patchBlock(b.id, p), 'txt:' + b.id);
  if (b.kind === 'ul')
    return (
      <AutoTextarea
        className="gb-in t-ul"
        value={(b.items || []).join('\n')}
        placeholder={PH.ul}
        onChange={(v) => set({ items: v.split('\n') })}
      />
    );
  return (
    <AutoTextarea
      className={'gb-in t-' + b.kind}
      value={b.text || ''}
      placeholder={PH[b.kind] || PH.p}
      onChange={(v) => set({ text: v })}
    />
  );
}
