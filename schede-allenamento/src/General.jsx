// «Parte generale» dell'editor: le note della scheda e i testi iniziali del PDF, scritti come in un documento
// (titoli, sottotitoli, paragrafi, elenchi, note), senza struttura fissa, come la parte generale della dieta.
// Ogni titolo si comprime con un clic; i calcoli (blocchi, compressione, riassunto) sono in general.js.
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, TextCommit, cx } from './ui.jsx';
import { EMBED } from './embed.js';
import { GEN_KINDS, genBlocks, newGen, hiddenByFold, countUnder, genSummary } from './general.js';

export function GeneralPart({ plan, dispatch, protoEdit }) {
  const [open, setOpen] = useState(false);
  const blocks = useMemo(() => genBlocks(plan), [plan]);
  const sum = genSummary(blocks);
  return (
    <section className={cx('gp', open && 'open')} data-tour="e-gen" data-gp>
      <button type="button" className="gp-h" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="gp-t">
          <h2>Parte generale</h2>
          <span className="sub">
            Introduzione e indicazioni valide per tutto il programma. Compare all’inizio del PDF
            {protoEdit ? ' (si salva nel protocollo)' : ''}.
          </span>
        </span>
        <span className="gp-s">{open ? 'Chiudi' : sum || 'Vuota'}</span>
        <Icon n={open ? 'down' : 'right'} s={16} />
      </button>
      {open && (
        <div className="gp-b dietlike">
          {!protoEdit && (
            <section className="psec">
              <h5>Note di questa scheda</h5>
              <div className="nfield">
                <label>
                  Nota per il paziente <span className="sub">(prima pagina)</span>
                </label>
                <TextCommit
                  grow
                  value={plan.planNote}
                  placeholder="Es. Obiettivo del ciclo, regole del periodo…"
                  onCommit={(v) => dispatch({ type: 'plan', patch: { planNote: v } })}
                />
              </div>
              <div className="nfield coach">
                <label>
                  <Icon n="lock" s={12} /> Appunto tecnico <span className="sub">(privato)</span>
                </label>
                <TextCommit
                  grow
                  value={plan.planNoteCoach}
                  placeholder="Es. anamnesi, limitazioni, obiettivi concordati…"
                  onCommit={(v) => dispatch({ type: 'plan', patch: { planNoteCoach: v } })}
                />
              </div>
            </section>
          )}
          <section className="psec">
            <GenEditor blocks={blocks} onChange={(next) => dispatch({ type: 'text', patch: { blocks: next } })} />
          </section>
          <Footer plan={plan} dispatch={dispatch} />
        </div>
      )}
    </section>
  );
}

const PH = {
  h2: 'Titolo (es. Riscaldamento)',
  h3: 'Sottotitolo',
  p: 'Scrivi qui il testo: indicazioni, regole, come progredire…',
  ul: 'Una voce per riga',
  note: 'Nota messa in evidenza nel PDF',
};

function GenEditor({ blocks, onChange }) {
  const [folded, setFolded] = useState(() => new Set());
  const [focus, setFocus] = useState(null);
  const hid = useMemo(() => hiddenByFold(blocks, folded), [blocks, folded]);
  const heads = blocks.filter((b) => b.kind === 'h2' || b.kind === 'h3');
  useEffect(() => {
    if (!focus) return;
    const el = document.querySelector(`[data-gb="${focus}"] .gb-in`);
    if (el) el.focus();
    setFocus(null);
  }, [focus]);
  const set = (i, patch) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = blocks.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const del = (i) => onChange(blocks.filter((_, j) => j !== i));
  const insert = (i, kind) => {
    const b = newGen(kind);
    const next = blocks.slice();
    next.splice(i, 0, b);
    onChange(next);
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
    <div className="gen" data-gen>
      <div className="gen-top">
        <h5>Testi iniziali</h5>
        {heads.length > 0 && (
          <>
            <button
              type="button"
              className="btn sm"
              onClick={() => setFolded(new Set(heads.map((b) => b.id)))}
              data-gen-foldall
            >
              <Icon n="up" s={12} /> Comprimi tutto
            </button>
            <button type="button" className="btn sm" onClick={() => setFolded(new Set())} data-gen-openall>
              <Icon n="down" s={12} /> Espandi tutto
            </button>
          </>
        )}
      </div>
      {!blocks.length && (
        <p className="hint small">
          Nessun testo iniziale. Aggiungi un titolo o un paragrafo: comparirà all’inizio del PDF, prima delle schede.
        </p>
      )}
      {blocks.map((b, i) => {
        if (hid.has(b.id)) return null;
        const head = b.kind === 'h2' || b.kind === 'h3';
        const isF = head && folded.has(b.id);
        const under = isF ? countUnder(blocks, i) : 0;
        return (
          <div
            key={b.id}
            className={cx('gb', 'k-' + b.kind, b.hidden && 'is-hidden', isF && 'folded')}
            data-gb={b.id}
            data-kind={b.kind}
          >
            {head ? (
              <button
                type="button"
                className="gb-fold"
                onClick={() => fold(b.id)}
                aria-expanded={!isF}
                title={isF ? 'Espandi' : 'Comprimi'}
              >
                <Icon n={isF ? 'right' : 'down'} s={14} />
              </button>
            ) : (
              <span className="gb-fold sp" />
            )}
            <div className="gb-main">
              {b.kind === 'pb' ? (
                <span className="gb-pb" data-gb-pb>
                  <Icon n="file" s={13} /> Nuova pagina — nel PDF il testo seguente comincia su una pagina nuova
                </span>
              ) : (
                <TextCommit
                  grow={!head}
                  multiline={!head}
                  className={'gb-in t-' + b.kind}
                  value={b.text}
                  placeholder={PH[b.kind]}
                  aria-label={GEN_KINDS[b.kind]}
                  onCommit={(v) => set(i, { text: v })}
                />
              )}
              {isF && under > 0 && (
                <span className="gb-more">{under === 1 ? '1 testo nascosto' : `${under} testi nascosti`}</span>
              )}
              {b.hidden && (
                <span className="gb-priv">
                  <Icon n="lock" s={11} /> solo professionista: non compare nel PDF
                </span>
              )}
            </div>
            <span className="gb-tools">
              {b.kind !== 'pb' && (
                <select
                  className="sel gb-kind"
                  value={b.kind}
                  onChange={(e) => set(i, { kind: e.target.value })}
                  aria-label="Tipo di testo"
                >
                  {Object.entries(GEN_KINDS)
                    .filter(([k]) => k !== 'pb')
                    .map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                </select>
              )}
              <button
                type="button"
                className="iconbtn"
                onClick={() => insert(i + 1, 'p')}
                title="Aggiungi un paragrafo sotto"
                aria-label="Aggiungi sotto"
              >
                <Icon n="plus" s={14} />
              </button>
              <button
                type="button"
                className="iconbtn"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                title="Sposta su"
                aria-label="Sposta su"
              >
                <Icon n="arrowUp" s={14} />
              </button>
              <button
                type="button"
                className="iconbtn"
                disabled={i === blocks.length - 1}
                onClick={() => move(i, 1)}
                title="Sposta giù"
                aria-label="Sposta giù"
              >
                <Icon n="arrowDown" s={14} />
              </button>
              <button
                type="button"
                className={cx('iconbtn', b.hidden && 'on')}
                onClick={() => set(i, { hidden: !b.hidden })}
                title={b.hidden ? 'Mostra nel PDF del paziente' : 'Solo professionista (non compare nel PDF)'}
                aria-label="Visibile al paziente"
                data-gb-hide
              >
                <Icon n={b.hidden ? 'lock' : 'eye'} s={14} />
              </button>
              <button type="button" className="iconbtn" onClick={() => del(i)} title="Elimina" aria-label="Elimina">
                <Icon n="trash" s={14} />
              </button>
            </span>
          </div>
        );
      })}
      <div className="gen-add">
        {Object.entries(GEN_KINDS).map(([k, l]) => (
          <button key={k} type="button" className="btn sm" onClick={() => insert(blocks.length, k)} data-gen-add={k}>
            <Icon n="plus" s={12} /> {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Footer({ plan, dispatch }) {
  const t = plan.text || {};
  const pro = t.pro || { name: '', role: '', web: '' };
  const setT = (patch) => dispatch({ type: 'text', patch });
  return (
    <section className="psec">
      <h5>Piè di pagina{EMBED ? '' : ' e professionista'}</h5>
      <div className="nfield">
        <label>Consiglio finale</label>
        <TextCommit multiline={false} value={t.footerTip} onCommit={(v) => setT({ footerTip: v })} />
      </div>
      <div className="nfield">
        <label>Riferimento</label>
        <TextCommit multiline={false} value={t.footerRef} onCommit={(v) => setT({ footerRef: v })} />
      </div>
      {EMBED ? (
        <p className="hint small">
          Nome, qualifica, albo e contatti del professionista si scrivono una volta sola nel «Profilo» (menu dal nome
          del programma, in alto a sinistra) e valgono per tutte le schede e le diete.
        </p>
      ) : (
        <>
          <div className="nfield">
            <label>Professionista</label>
            <TextCommit multiline={false} value={pro.name} onCommit={(v) => setT({ pro: { ...pro, name: v } })} />
          </div>
          <div className="nfield">
            <label>Qualifica</label>
            <TextCommit multiline={false} value={pro.role} onCommit={(v) => setT({ pro: { ...pro, role: v } })} />
          </div>
          <div className="nfield">
            <label>Sito</label>
            <TextCommit multiline={false} value={pro.web} onCommit={(v) => setT({ pro: { ...pro, web: v } })} />
          </div>
        </>
      )}
    </section>
  );
}
