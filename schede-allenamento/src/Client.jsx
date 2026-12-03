// Passo 4 · Consegna: la scheda pulita come la riceve la persona (nessun appunto privato), a pagine A4 come il PDF (clientpaged.js),
// con le scelte su cosa mostrare. Qui anche il testo da copiare (WhatsApp) e la pagina stampabile; il PDF vero e proprio è in pdf.js.
// Carico, tempo, tecnica, riscaldamento e dettagli del cardio (vars.js) compaiono solo se scritti: le schede di prima restano uguali.
import React, { useMemo, useState } from 'react';
import { Icon, cx } from './ui.jsx';
import { weekList, fmtRange, fmtRest, fmtRir, fmtDur, rowCells, planFileName } from './engine.js';
import { fmtLoad, detailLines, wantLoadCol, docLegend } from './vars.js';
import { StepHead, StepNav } from './app/Steps.jsx';
import { CS_CSS, DOC_CSS } from './style.js';
import { proOf } from './embed.js';
import { images, blobUrlOf, useExImages, creditLine } from './eximg.js';
import { genForClient } from './general.js';
import { phaseList, phaseOf, onlyText, isWeekly, fmtPhaseDur, fmtDay } from '../../src/phases.js';
import { makePaged } from '../../src/paginate.js';
import { pagedSheetHtml, endHtml } from './clientpaged.js';

// fogli A4 con i margini e il piè di pagina del PDF (pdf.js: pageMargins [44, 50, 44, 60])
const Paged = makePaged(React);
const MARGINS = [44, 50, 44, 60];

// ---------- utilità ----------
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
const nl = (s) => esc(s).replace(/\n/g, '<br>');
export function fmtDate(iso) {
  try {
    return new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {
    return iso || '';
  }
}
export const whoOf = (plan) => `${plan.client.surname || ''} ${plan.client.name || ''}`.trim();

// quanto resta escluso dalla scheda del paziente (per dirlo chiaramente al professionista)
export function coachOnlyStats(plan) {
  let notes = plan.planNoteCoach ? 1 : 0;
  let blocks = 0;
  for (const s of plan.sessions) {
    if (s.noteCoach) notes++;
    for (const b of s.blocks) {
      if (b.type === 'text') {
        if (b.vis !== 'client') blocks++;
        continue;
      }
      if (b.noteCoach) notes++;
      if (b.items) for (const it of b.items) if (it.noteCoach) notes++;
    }
  }
  return { notes, blocks };
}

// un blocco della parte generale in HTML
function genHtml(b) {
  if (b.kind === 'pb') return '<div class="cs-pb" aria-hidden="true"></div>';
  if (b.kind === 'h2') return `<h2>${esc(b.text)}</h2>`;
  if (b.kind === 'h3') return `<h3>${esc(b.text)}</h3>`;
  if (b.kind === 'ul')
    return `<ul>${b.text
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => `<li>${esc(x)}</li>`)
      .join('')}</ul>`;
  if (b.kind === 'note') return `<div class="cs-note">${nl(b.text)}</div>`;
  return `<p>${nl(b.text)}</p>`;
}

// ---------- immagini degli esercizi nella scheda ----------
// Le immagini compaiono solo se: l'interruttore generale è acceso, la scheda non le ha escluse e almeno un esercizio mostrato ne ha una.
// Altrimenti la scheda è identica a quella senza immagini.
// ogni seduta su una pagina nuova (di serie sì)
export const sessPage = (cv) => cv.sessPage !== false;
export const imagesWanted = (cv) => cv.showImages !== false && images.on && images.canShow && images.count > 0;
export function exIdsOf(chosenWeeks) {
  const ids = new Set();
  for (const w of chosenWeeks)
    for (const rs of w.sessions)
      for (const r of rs.rows) {
        if (r.kind === 'ex') {
          if (r.exId) ids.add(r.exId);
        } else if (r.kind === 'group') for (const it of r.items) if (it.exId) ids.add(it.exId);
      }
  return ids;
}
// sotto il titolo di una scheda, se il professionista lo sceglie: «8 settimane · dal 1 dic 2026 al 25 gen 2027»
export function phaseSub(wk, cv) {
  if (!cv || !cv.showPhaseDur || !wk.dur) return '';
  const d = fmtPhaseDur(wk.dur);
  return wk.start ? `${d} · dal ${fmtDay(wk.start)} al ${fmtDay(wk.end)}` : d;
}
// titolo e sottotitolo della copertina: una scheda sola o tutto il programma
export const kickerOf = (plan, chosen) =>
  chosen.length === 1 && weekList(plan.params).length > 1 ? 'Scheda di allenamento' : 'Programma di allenamento';
export function chosenWeeks(plan, allWeeks) {
  const cv = plan.clientView;
  const weeks = weekList(plan.params);
  const only = allWeeks.filter((_, i) => cv.weeks === 'all' || weeks[i] === cv.weeks);
  return only.length ? only : allWeeks;
}
// mode: 'blob' = anteprima a schermo (indirizzi brevi) · 'doc' = file scaricabile (ogni immagine incorporata una sola volta, in fondo alla pagina)
function imgCtx(plan, allWeeks, mode) {
  if (!mode || !imagesWanted(plan.clientView)) return null;
  const used = [...exIdsOf(chosenWeeks(plan, allWeeks))].filter((id) => images.has(id));
  return used.length ? { mode, used: new Set(used) } : null;
}
function exCell(ctx, exId, name, noteHtml) {
  const inner = `<b>${esc(name || '—')}</b>${noteHtml}`;
  if (!ctx) return inner;
  let pic = '<span class="xi sp"></span>';
  if (exId && ctx.used.has(exId))
    pic =
      ctx.mode === 'doc'
        ? `<img class="xi" data-x="${esc(exId)}" alt="" width="56" height="56">`
        : `<img class="xi" src="${esc(blobUrlOf(exId))}" alt="" width="56" height="56">`;
  return `<div class="exw">${pic}<div class="exb">${inner}</div></div>`;
}

// ---------- scheda del paziente (HTML) ----------
// c'è almeno una riga in rosso nelle settimane scelte? (la legenda compare solo allora)
export const anyChg = (weeks) => weeks.some((w) => w.sessions.some((s) => s.rows.some((r) => r.chg)));
function coverHtml(plan, cv, hasChg, kicker) {
  const who = whoOf(plan);
  const out = [];
  out.push(
    `<header class="cs-cover"><div class="cs-kicker">${esc(kicker)}</div><h1>${esc(who ? who.toUpperCase() : 'NOME COGNOME')}</h1><div class="cs-meta">${esc(fmtDate(plan.date))} · ${esc(plan.protocolName)}${plan.variant && plan.variant !== 'Base' ? ' · ' + esc(plan.variant) : ''}</div></header>`,
  );
  if (hasChg) out.push('<p class="cs-legend">In rosso le modifiche rispetto al programma precedente.</p>');
  if (plan.planNote) out.push(`<p class="cs-plannote">${nl(plan.planNote)}</p>`);
  const gen = genForClient(plan);
  if (gen.length) out.push(`<section class="cs-gen">${gen.map(genHtml).join('')}</section>`);
  return out.join('');
}

// cv.showLoad (calcolato una volta per tutte le schede scelte) aggiunge la colonna «Carico» dopo le ripetizioni
const loadTd = (cv, t) => (cv.showLoad ? `<td>${esc(t)}</td>` : '');
function sessionHtml(plan, rs, cv, N, ctx) {
  const scale = plan.params.scale;
  const head = `<tr><th class="n">#</th><th class="ex">Esercizio</th><th>Serie</th><th>Reps</th>${cv.showLoad ? '<th>Carico</th>' : ''}${cv.showRest ? '<th>Rec.</th>' : ''}${cv.showRir ? `<th>${esc(scale)}</th>` : ''}</tr>`;
  const note = (r) =>
    detailLines(r, cv)
      .map((t) => `<div class="int">${esc(t)}</div>`)
      .join('') + (cv.showNotes && r.noteClient ? `<div class="nt">${nl(r.noteClient)}</div>` : '');
  const body = rs.rows
    .map((r) => {
      if (r.kind === 'text') {
        if (r.vis !== 'client' || (!r.title && !r.body)) return '';
        return `<tr class="tx${r.chg ? ' chg' : ''}"><td colspan="${N}">${r.title ? `<b>${esc(r.title)}</b>` : ''}${r.body ? `<div>${nl(r.body)}</div>` : ''}</td></tr>`;
      }
      if (r.kind === 'ex') {
        return `<tr class="ex-r${r.chg ? ' chg' : ''}"><td class="n">${esc(r.label)}</td><td class="ex">${exCell(ctx, r.exId, r.name, note(r))}</td><td>${r.sets}</td><td>${rowCells(r, scale).reps}</td>${loadTd(cv, r.cardio ? '—' : fmtLoad(r.load))}${cv.showRest ? `<td>${rowCells(r, scale).rest}</td>` : ''}${cv.showRir ? `<td>${rowCells(r, scale).rir}</td>` : ''}</tr>`;
      }
      const gnote = cv.showNotes && r.noteClient ? `<div class="nt">${nl(r.noteClient)}</div>` : '';
      const c = r.chg ? ' chg' : '';
      const h = `<tr class="g-h${c}"><td class="n">${esc(r.letter)}</td><td class="ex"><b>${esc(r.kindLabel)} ${esc(r.letter)}</b><div class="nt">Esercizi uno di seguito all'altro, recupero solo a fine giro.</div>${gnote}</td><td>${r.sets}</td><td></td>${loadTd(cv, '')}${cv.showRest ? `<td>${fmtRest(r.rest)}</td>` : ''}${cv.showRir ? '<td></td>' : ''}</tr>`;
      const items = r.items
        .map(
          (it) =>
            `<tr class="g-i${c}"><td class="n">${esc(it.label)}</td><td class="ex">${exCell(ctx, it.exId, it.name, note(it))}</td><td></td><td>${fmtRange(it.reps)}</td>${loadTd(cv, fmtLoad(it.load))}${cv.showRest ? '<td></td>' : ''}${cv.showRir ? `<td>${fmtRir(it.rir, scale)}</td>` : ''}</tr>`,
        )
        .join('');
      return h + items;
    })
    .join('');
  const dur = cv.showDuration
    ? `<span class="cs-dur">≈ ${Math.round(rs.minutes + plan.params.warmupMin)} min</span>`
    : '';
  return `<div class="cs-sess"><h3>${esc(rs.name)}${dur}</h3>${rs.note ? `<p class="cs-snote">${nl(rs.note)}</p>` : ''}<table class="cs-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}

function weekHtml(plan, wk, cv, ctx) {
  const N = 4 + (cv.showLoad ? 1 : 0) + (cv.showRest ? 1 : 0) + (cv.showRir ? 1 : 0);
  const sub = phaseSub(wk, cv);
  return `<section class="cs-week${sessPage(cv) ? ' cs-sp' : ''}"><h2 class="cs-wk">${esc(wk.label)}</h2>${sub ? `<p class="cs-wdur">${esc(sub)}</p>` : ''}${wk.note ? `<p class="cs-wnote">${nl(wk.note)}</p>` : ''}${wk.sessions.map((rs) => sessionHtml(plan, rs, cv, N, ctx)).join('')}</section>`;
}

export function clientSheetHtml(plan, allWeeks, mode, ctxOut) {
  const chosen = chosenWeeks(plan, allWeeks);
  const cv = { ...plan.clientView, showLoad: wantLoadCol(plan.clientView, chosen) };
  const legend = docLegend(cv, chosen);
  const ctx = imgCtx(plan, allWeeks, mode);
  if (ctxOut) ctxOut.ctx = ctx;
  const credit = ctx ? creditLine([...ctx.used]) : '';
  if (credit) legend.push(credit);
  const t = plan.text;
  const pro = proOf(plan);
  const foot = `<footer class="cs-foot">${t.footerTip ? `<p class="tip">${esc(t.footerTip)}</p>` : ''}${t.footerRef ? `<p class="ref">${esc(t.footerRef)}</p>` : ''}<div class="pro"><b>${esc(pro.name)}</b><span>${esc(pro.role)}</span><span>${esc(pro.web)}</span></div></footer>`;
  const leg = legend.length ? `<p class="cs-legend2">${legend.map(esc).join('<br>')}</p>` : '';
  return (
    coverHtml(plan, cv, anyChg(chosen), kickerOf(plan, chosen)) +
    chosen.map((w) => weekHtml(plan, w, cv, ctx)).join('') +
    leg +
    foot
  );
}

export function clientDocHtml(plan, allWeeks) {
  const out = {};
  const sheet = clientSheetHtml(plan, allWeeks, 'doc', out);
  let script = '';
  if (out.ctx) {
    const dict = {};
    out.ctx.used.forEach((id) => {
      dict[id] = images.src(id);
    });
    script = `<script>var XI=${JSON.stringify(dict)};Array.prototype.forEach.call(document.querySelectorAll('img[data-x]'),function(i){var s=XI[i.getAttribute('data-x')];if(s)i.src=s;});</script>`;
  }
  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(planFileName(plan, plan.clientView.weeks))}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><style>${CS_CSS}${DOC_CSS}</style></head><body><div class="cs-bar"><button type="button" onclick="window.print()">Stampa / Salva come PDF</button><span>Nella finestra di stampa scegli «Salva come PDF» e disattiva intestazioni e piè di pagina.</span></div><main class="cs">${sheet}</main>${script}</body></html>`;
}

// ---------- testo per messaggistica ----------
export function clientText(plan, allWeeks, weekKey) {
  const cv = plan.clientView;
  const scale = plan.params.scale;
  const weeks = weekList(plan.params);
  const wi = weeks.indexOf(weekKey);
  const w = allWeeks[wi >= 0 ? wi : 0];
  const who = whoOf(plan);
  const L = [];
  L.push(`*SCHEDA DI ALLENAMENTO*${who ? ' — ' + who.toUpperCase() : ''}`);
  const sub = phaseSub(w, cv);
  L.push(`_${w.label}${sub ? ' · ' + sub : ''}_`);
  if (w.note) L.push(w.note);
  if (plan.planNote) L.push('', plan.planNote);
  const load = (r) => (r.load && cv.loadCol !== 'never' ? fmtLoad(r.load) : null);
  const eff = (r, withSets) =>
    r.cardio
      ? [`${r.sets > 1 ? r.sets + ' × ' : ''}${fmtDur(r.reps)}`, ...detailLines(r, cv)].filter(Boolean).join(' · ')
      : [
          withSets ? `${r.sets} × ${fmtRange(r.reps)}` : fmtRange(r.reps),
          load(r),
          cv.showRest && r.rest && withSets ? `rec. ${fmtRest(r.rest)}` : null,
          cv.showRir ? `${scale} ${fmtRir(r.rir, scale)}` : null,
        ]
          .filter(Boolean)
          .join(' · ');
  // tempo, tecnica e riscaldamento: una riga ciascuno sotto l'esercizio
  const more = (r, pad) => {
    if (!r.cardio) for (const t of detailLines(r, cv)) L.push(`${pad}${t}`);
  };
  for (const s of w.sessions) {
    L.push('', `*${s.name}*`);
    if (s.note) L.push(s.note);
    for (const r of s.rows) {
      if (r.kind === 'ex') {
        L.push(`${r.label}) ${r.name} — ${eff(r, true)}`);
        more(r, '   ');
        if (cv.showNotes && r.noteClient) L.push(`   _${r.noteClient}_`);
      } else if (r.kind === 'group') {
        L.push(
          `${r.letter}) ${r.kindLabel}: ${r.sets} giri${cv.showRest ? `, recupero ${fmtRest(r.rest)} a fine giro` : ''}`,
        );
        for (const it of r.items) {
          L.push(`   ${it.label}) ${it.name} — ${eff(it, false)}`);
          more(it, '      ');
          if (cv.showNotes && it.noteClient) L.push(`      _${it.noteClient}_`);
        }
      } else if (r.kind === 'text' && r.vis === 'client' && (r.title || r.body)) {
        L.push(`${r.title ? r.title + ': ' : ''}${r.body || ''}`.trim());
      }
    }
  }
  const legend = docLegend(cv, [w]);
  if (legend.length) L.push('', ...legend.map((t) => `_${t}_`));
  if (plan.text.footerTip) L.push('', plan.text.footerTip);
  return L.join('\n');
}

// ---------- passo 4 · Consegna (anteprima + scelte) ----------
const OPT = [
  ['general', 'Parte generale (testi iniziali)'],
  ['showPhaseDur', 'Durata e date di ogni scheda'],
  ['sessPage', 'Ogni seduta su una pagina nuova'],
];
const COLS = [
  ['showRest', 'Recuperi'],
  ['showRir', 'RIR / RPE'],
  ['showNotes', 'Note sugli esercizi'],
  ['showDuration', 'Durata stimata della seduta'],
];

export default function ClientView({ plan, allWeeks, dispatch, onPdf, onSaveHtml, onCopyText, busy, week, goTo }) {
  const cv = plan.clientView;
  const weeks = weekList(plan.params);
  const phases = phaseList(plan);
  const page = isWeekly(plan.params) ? 'Settimane' : 'Schede';
  const one = page === 'Schede' ? 'scheda' : 'settimana';
  const im = useExImages();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sheet = useMemo(() => {
    const pro = proOf(plan);
    const s = pagedSheetHtml(plan, allWeeks);
    return {
      html: s.html + endHtml(s.tip, s.ref, pro),
      left: [pro.name, pro.web].filter(Boolean).join('  ·  '),
      who: s.who,
    };
  }, [plan, allWeeks, im.rev]);
  const hidden = useMemo(() => coachOnlyStats(plan), [plan]);
  const [tw, setTw] = useState(weeks.includes(week) ? week : '1');
  const twSafe = weeks.includes(tw) ? tw : weeks[0];
  const set = (patch) => dispatch({ type: 'cv', patch });
  const chk = ([k, l]) => (
    <label key={k} className="chk">
      <input
        type="checkbox"
        checked={k === 'general' || k === 'sessPage' ? cv[k] !== false : !!cv[k]}
        onChange={(e) => set({ [k]: e.target.checked })}
      />{' '}
      {l}
    </label>
  );
  const anyVars = allWeeks.some((w) =>
    w.sessions.some((ss) =>
      ss.rows.some((r) =>
        r.kind === 'ex'
          ? detailLines(r, {}).length > 0
          : r.kind === 'group' && r.items.some((it) => detailLines(it, {}).length > 0),
      ),
    ),
  );
  const sel = cv.weeks === 'all' || weeks.includes(cv.weeks) ? cv.weeks : 'all';
  return (
    <div className="client-page" data-view="patient">
      <StepHead plan={plan} view="patient">
        Scegli cosa consegnare e come: a destra vedi esattamente ciò che riceve il paziente, senza appunti privati.
      </StepHead>
      <div className="client-wrap">
        <aside className="client-opts">
          <div className="panel">
            <section className="psec first">
              <h5>Cosa consegni</h5>
              <select
                className="sel"
                value={sel}
                onChange={(e) => set({ weeks: e.target.value })}
                aria-label={`${page} incluse`}
                data-cv-weeks
              >
                <option value="all">
                  Tutto il programma ({weeks.length} {page.toLowerCase()})
                </option>
                {phases.map((ph) => (
                  <option key={ph.w} value={ph.w}>
                    {onlyText(ph)}
                  </option>
                ))}
              </select>
              <p className="hint small">
                Di solito si consegna una {one} alla volta: esportando il PDF di una {one} sola, la {one} si segna come
                inviata.
              </p>
            </section>
            <section className="psec">
              <h5>Contenuto</h5>
              <div className="chk-list">{OPT.map(chk)}</div>
            </section>
            <section className="psec">
              <h5>Tabella degli esercizi</h5>
              <div className="chk-list">
                {COLS.map(chk)}
                <label
                  className="chk"
                  title="Tempo esecutivo, tecnica di intensità, serie di riscaldamento e dettagli del cardio (zona, velocità, pendenza, intervalli), sotto il nome dell'esercizio"
                >
                  <input
                    type="checkbox"
                    checked={cv.showVars !== false}
                    onChange={(e) => set({ showVars: e.target.checked ? undefined : false })}
                    data-cv-vars
                  />{' '}
                  Tempo, tecnica e dettagli del cardio{!anyVars && <span className="sub"> (nessuno scritto)</span>}
                </label>
                {im.count > 0 && im.canShow && (
                  <label
                    className="chk"
                    title="Mostra la miniatura accanto al nome di ogni esercizio, nell'anteprima, nel PDF e nella pagina stampabile"
                  >
                    <input
                      type="checkbox"
                      checked={cv.showImages !== false && im.on}
                      disabled={!im.on}
                      onChange={(e) => set({ showImages: e.target.checked })}
                    />{' '}
                    Immagini degli esercizi{!im.on && <span className="sub"> (spente nel database esercizi)</span>}
                  </label>
                )}
              </div>
              <label className="fld cv-load">
                <span>Colonna «Carico»</span>
                <select
                  className="sel"
                  value={cv.loadCol || 'auto'}
                  onChange={(e) => set({ loadCol: e.target.value === 'auto' ? undefined : e.target.value })}
                  data-cv-load
                >
                  <option value="auto">Se almeno un esercizio ha un carico</option>
                  <option value="always">Sempre (vuota dove non c'è: il paziente scrive il peso)</option>
                  <option value="never">Mai</option>
                </select>
              </label>
              {im.count === 0 && im.canShow && (
                <p className="hint small">
                  Dal «Database esercizi» puoi aggiungere le immagini: qui compariranno accanto ai nomi.
                </p>
              )}
            </section>

            <div className={cx('callout', hidden.notes + hidden.blocks ? 'info' : 'ok')}>
              <Icon n="lock" s={14} />
              <span>
                {hidden.notes + hidden.blocks === 0 ? (
                  'Nessun appunto privato nel programma.'
                ) : (
                  <>
                    Nascosti al paziente: <b>{hidden.notes}</b> appunt{hidden.notes === 1 ? 'o privato' : 'i privati'}
                    {hidden.blocks > 0 && (
                      <>
                        {' '}
                        · <b>{hidden.blocks}</b> blocc{hidden.blocks === 1 ? 'o' : 'hi'} «solo professionista»
                      </>
                    )}
                    .
                  </>
                )}
              </span>
            </div>

            <section className="psec">
              <h5>Consegna</h5>
              <div className="btn-col">
                <button type="button" className="btn primary" disabled={busy} onClick={() => onPdf()} data-tour="c-pdf">
                  <Icon n="download" s={14} />{' '}
                  {busy
                    ? 'Creo il PDF…'
                    : sel !== 'all'
                      ? `Scarica PDF · ${onlyText(phaseOf(plan, sel)).replace(/^Solo/, 'solo')}`
                      : 'Scarica PDF per il paziente'}
                </button>
                <div className="inl-row">
                  <select
                    className="sel"
                    value={twSafe}
                    onChange={(e) => setTw(e.target.value)}
                    aria-label={`${page === 'Schede' ? 'Scheda' : 'Settimana'} da copiare`}
                  >
                    {phases.map((ph) => (
                      <option key={ph.w} value={ph.w}>
                        {ph.label}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn" onClick={() => onCopyText(twSafe)}>
                    <Icon n="copy" s={14} /> Copia testo
                  </button>
                </div>
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={onSaveHtml}
                  title="Pagina web stampabile, alternativa al PDF"
                >
                  <Icon n="file" s={13} /> Scarica anche come pagina stampabile (HTML)
                </button>
              </div>
              <p className="hint small">
                Il PDF contiene solo ciò che vedi qui a destra, senza appunti privati. Il testo copiato è formattato per
                WhatsApp.
              </p>
            </section>
            {goTo && <StepNav plan={plan} view="patient" goTo={goTo} />}
          </div>
        </aside>
        <div className="client-prev">
          <Paged margins={MARGINS} foot={{ left: sheet.left, center: sheet.who }}>
            <main className="cs pdfish" dangerouslySetInnerHTML={{ __html: sheet.html }} />
          </Paged>
        </div>
      </div>
    </div>
  );
}
