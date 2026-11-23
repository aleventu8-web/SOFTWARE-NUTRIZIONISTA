import React, { useMemo, useState } from 'react';
import { Icon, Chip, cx } from './ui.jsx';
import { weekList, fmtRange, fmtRest, fmtRir, planFileName } from './engine.js';
import { CS_CSS, DOC_CSS } from './style.js';
import { proOf } from './embed.js';

// ---------- utilità ----------
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
const nl = (s) => esc(s).replace(/\n/g, '<br>');
export function fmtDate(iso) {
  try { return new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return iso || ''; }
}
export const whoOf = (plan) => `${plan.client.surname || ''} ${plan.client.name || ''}`.trim();

// quanto resta escluso dalla scheda cliente (per dirlo chiaramente al coach)
export function coachOnlyStats(plan) {
  let notes = plan.planNoteCoach ? 1 : 0; let blocks = 0;
  for (const s of plan.sessions) {
    if (s.noteCoach) notes++;
    for (const b of s.blocks) {
      if (b.type === 'text') { if (b.vis !== 'client') blocks++; continue; }
      if (b.noteCoach) notes++;
      if (b.items) for (const it of b.items) if (it.noteCoach) notes++;
    }
  }
  return { notes, blocks };
}

export function legendFor(plan) {
  const rpe = plan.params.scale === 'RPE';
  return plan.text.legenda.map((x) => (rpe && x.k === 'RIR' ? { k: 'RPE', v: 'Sforzo percepito su scala 1–10: RPE 8 = ti restano circa 2 ripetizioni prima del cedimento.' } : x));
}

// ---------- scheda cliente (HTML) ----------
function coverHtml(plan, cv) {
  const t = plan.text; const who = whoOf(plan);
  const out = [];
  out.push(`<header class="cs-cover"><div class="cs-kicker">Scheda di allenamento</div><h1>${esc(who ? who.toUpperCase() : 'NOME COGNOME')}</h1><div class="cs-meta">${esc(fmtDate(plan.date))} · ${esc(plan.protocolName)}${plan.variant && plan.variant !== 'Base' ? ' · ' + esc(plan.variant) : ''}</div></header>`);
  if (plan.planNote) out.push(`<p class="cs-plannote">${nl(plan.planNote)}</p>`);
  if (cv.principi && t.principi.length) out.push(`<section class="cs-sec"><h2>Principi dell'allenamento</h2><div class="cs-cards">${t.principi.map((x) => `<div class="cs-card"><div class="cs-ico">${esc(x.icon)}</div><h4>${esc(x.title)}</h4><p>${nl(x.body)}</p></div>`).join('')}</div></section>`);
  if (cv.riscaldamento && t.riscaldamento.length) out.push(`<section class="cs-sec"><h2>Riscaldamento</h2><ol class="cs-wu">${t.riscaldamento.map((x) => `<li><span class="cs-time">${esc(x.time)}</span><div><b>${esc(x.title)}</b><p>${nl(x.body)}</p></div></li>`).join('')}</ol></section>`);
  if (cv.progressione && t.progressione) out.push(`<section class="cs-sec"><h2>Come progredire</h2><p class="cs-prog">${nl(t.progressione)}</p></section>`);
  const leg = legendFor(plan);
  if (cv.legenda && leg.length) out.push(`<section class="cs-sec"><h2>Legenda</h2><dl class="cs-leg">${leg.map((x) => `<div><dt>${esc(x.k)}</dt><dd>${nl(x.v)}</dd></div>`).join('')}</dl></section>`);
  return out.join('');
}

function sessionHtml(plan, rs, cv, N) {
  const scale = plan.params.scale;
  const head = `<tr><th class="n">#</th><th class="ex">Esercizio</th><th>Serie</th><th>Reps</th>${cv.showRest ? '<th>Rec.</th>' : ''}${cv.showRir ? `<th>${esc(scale)}</th>` : ''}</tr>`;
  const note = (r) => (cv.showNotes && r.noteClient ? `<div class="nt">${nl(r.noteClient)}</div>` : '');
  const body = rs.rows.map((r) => {
    if (r.kind === 'text') {
      if (r.vis !== 'client' || (!r.title && !r.body)) return '';
      return `<tr class="tx"><td colspan="${N}">${r.title ? `<b>${esc(r.title)}</b>` : ''}${r.body ? `<div>${nl(r.body)}</div>` : ''}</td></tr>`;
    }
    if (r.kind === 'ex') {
      return `<tr class="ex-r"><td class="n">${esc(r.label)}</td><td class="ex"><b>${esc(r.name || '—')}</b>${note(r)}</td><td>${r.sets}</td><td>${fmtRange(r.reps)}</td>${cv.showRest ? `<td>${fmtRest(r.rest)}</td>` : ''}${cv.showRir ? `<td>${fmtRir(r.rir, scale)}</td>` : ''}</tr>`;
    }
    const gnote = cv.showNotes && r.noteClient ? `<div class="nt">${nl(r.noteClient)}</div>` : '';
    const h = `<tr class="g-h"><td class="n">${esc(r.letter)}</td><td class="ex"><b>${esc(r.kindLabel)} ${esc(r.letter)}</b><div class="nt">Esercizi uno di seguito all'altro, recupero solo a fine giro.</div>${gnote}</td><td>${r.sets}</td><td></td>${cv.showRest ? `<td>${fmtRest(r.rest)}</td>` : ''}${cv.showRir ? '<td></td>' : ''}</tr>`;
    const items = r.items.map((it) => `<tr class="g-i"><td class="n">${esc(it.label)}</td><td class="ex"><b>${esc(it.name || '—')}</b>${note(it)}</td><td></td><td>${fmtRange(it.reps)}</td>${cv.showRest ? '<td></td>' : ''}${cv.showRir ? `<td>${fmtRir(it.rir, scale)}</td>` : ''}</tr>`).join('');
    return h + items;
  }).join('');
  const dur = cv.showDuration ? `<span class="cs-dur">≈ ${Math.round(rs.minutes + plan.params.warmupMin)} min</span>` : '';
  return `<div class="cs-sess"><h3>${esc(rs.name)}${dur}</h3>${rs.note ? `<p class="cs-snote">${nl(rs.note)}</p>` : ''}<table class="cs-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}

function weekHtml(plan, wk, cv) {
  const N = 4 + (cv.showRest ? 1 : 0) + (cv.showRir ? 1 : 0);
  const title = wk.deload ? 'Settimana di scarico (deload)' : `Settimana ${wk.n}`;
  return `<section class="cs-week"><h2 class="cs-wk">${esc(title)}</h2>${wk.note ? `<p class="cs-wnote">${nl(wk.note)}</p>` : ''}${wk.sessions.map((rs) => sessionHtml(plan, rs, cv, N)).join('')}</section>`;
}

export function clientSheetHtml(plan, allWeeks) {
  const cv = plan.clientView;
  const weeks = weekList(plan.params);
  const only = allWeeks.filter((_, i) => cv.weeks === 'all' || weeks[i] === cv.weeks);
  const chosen = only.length ? only : allWeeks;
  const t = plan.text;
  const pro = proOf(plan);
  const foot = `<footer class="cs-foot">${t.footerTip ? `<p class="tip">${esc(t.footerTip)}</p>` : ''}${t.footerRef ? `<p class="ref">${esc(t.footerRef)}</p>` : ''}<div class="pro"><b>${esc(pro.name)}</b><span>${esc(pro.role)}</span><span>${esc(pro.web)}</span></div></footer>`;
  return coverHtml(plan, cv) + chosen.map((w) => weekHtml(plan, w, cv)).join('') + foot;
}

export function clientDocHtml(plan, allWeeks) {
  return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(planFileName(plan))}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><style>${CS_CSS}${DOC_CSS}</style></head><body><div class="cs-bar"><button type="button" onclick="window.print()">Stampa / Salva come PDF</button><span>Nella finestra di stampa scegli «Salva come PDF» e disattiva intestazioni e piè di pagina.</span></div><main class="cs">${clientSheetHtml(plan, allWeeks)}</main></body></html>`;
}

// ---------- testo per messaggistica ----------
export function clientText(plan, allWeeks, weekKey) {
  const cv = plan.clientView; const scale = plan.params.scale;
  const weeks = weekList(plan.params);
  const wi = weeks.indexOf(weekKey);
  const w = allWeeks[wi >= 0 ? wi : 0];
  const who = whoOf(plan);
  const L = [];
  L.push(`*SCHEDA DI ALLENAMENTO*${who ? ' — ' + who.toUpperCase() : ''}`);
  L.push(w.deload ? '_Settimana di scarico (deload)_' : `_Settimana ${w.n}_`);
  if (w.note) L.push(w.note);
  if (plan.planNote) L.push('', plan.planNote);
  const eff = (r, withSets) => [
    withSets ? `${r.sets} × ${fmtRange(r.reps)}` : fmtRange(r.reps),
    cv.showRest && r.rest && withSets ? `rec. ${fmtRest(r.rest)}` : null,
    cv.showRir ? `${scale} ${fmtRir(r.rir, scale)}` : null,
  ].filter(Boolean).join(' · ');
  for (const s of w.sessions) {
    L.push('', `*${s.name}*`);
    if (s.note) L.push(s.note);
    for (const r of s.rows) {
      if (r.kind === 'ex') {
        L.push(`${r.label}) ${r.name} — ${eff(r, true)}`);
        if (cv.showNotes && r.noteClient) L.push(`   _${r.noteClient}_`);
      } else if (r.kind === 'group') {
        L.push(`${r.letter}) ${r.kindLabel}: ${r.sets} giri${cv.showRest ? `, recupero ${fmtRest(r.rest)} a fine giro` : ''}`);
        for (const it of r.items) {
          L.push(`   ${it.label}) ${it.name} — ${eff(it, false)}`);
          if (cv.showNotes && it.noteClient) L.push(`      _${it.noteClient}_`);
        }
      } else if (r.kind === 'text' && r.vis === 'client' && (r.title || r.body)) {
        L.push(`${r.title ? r.title + ': ' : ''}${r.body || ''}`.trim());
      }
    }
  }
  if (plan.text.footerTip) L.push('', plan.text.footerTip);
  return L.join('\n');
}

// ---------- vista cliente (anteprima + opzioni) ----------
const OPT = [
  ['principi', 'Principi dell\'allenamento'], ['riscaldamento', 'Riscaldamento'], ['progressione', 'Come progredire'], ['legenda', 'Legenda'],
];
const COLS = [['showRest', 'Recuperi'], ['showRir', 'RIR / RPE'], ['showNotes', 'Note sugli esercizi'], ['showDuration', 'Durata stimata della seduta']];

export default function ClientView({ plan, allWeeks, dispatch, onPdf, onSaveHtml, onCopyText, busy, week }) {
  const cv = plan.clientView;
  const weeks = weekList(plan.params);
  const html = useMemo(() => clientSheetHtml(plan, allWeeks), [plan, allWeeks]);
  const hidden = useMemo(() => coachOnlyStats(plan), [plan]);
  const [tw, setTw] = useState(weeks.includes(week) ? week : '1');
  const twSafe = weeks.includes(tw) ? tw : weeks[0];
  const set = (patch) => dispatch({ type: 'cv', patch });
  const chk = ([k, l]) => (
    <label key={k} className="chk"><input type="checkbox" checked={!!cv[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {l}</label>
  );
  return (
    <div className="client-wrap">
      <aside className="client-opts">
        <div className="panel">
          <div className="ph"><h4>Vista cliente</h4></div>
          <p className="hint small">È la scheda che riceve il cliente: pulita, senza appunti interni. Cambia cosa mostrare e scarica o copia il risultato.</p>

          <section className="psec">
            <h5>Contenuto</h5>
            <div className="chk-list">{OPT.map(chk)}</div>
          </section>
          <section className="psec">
            <h5>Tabella degli esercizi</h5>
            <div className="chk-list">{COLS.map(chk)}</div>
          </section>
          <section className="psec">
            <h5>Settimane incluse</h5>
            <select className="sel" value={cv.weeks === 'all' || weeks.includes(cv.weeks) ? cv.weeks : 'all'} onChange={(e) => set({ weeks: e.target.value })} aria-label="Settimane incluse">
              <option value="all">Tutto il mesociclo ({weeks.length} sett.)</option>
              {weeks.map((w) => <option key={w} value={w}>{w === 'D' ? 'Solo deload' : `Solo settimana ${w}`}</option>)}
            </select>
          </section>

          <div className={cx('callout', (hidden.notes + hidden.blocks) ? 'info' : 'ok')}>
            <Icon n="lock" s={14} />
            <span>{(hidden.notes + hidden.blocks) === 0 ? 'Nessun appunto privato nel piano.' : <>Nascosti al cliente: <b>{hidden.notes}</b> appunt{hidden.notes === 1 ? 'o privato' : 'i privati'}{hidden.blocks > 0 && <> · <b>{hidden.blocks}</b> blocc{hidden.blocks === 1 ? 'o' : 'hi'} «solo coach»</>}.</>}</span>
          </div>

          <section className="psec">
            <h5>Consegna</h5>
            <div className="btn-col">
              <button type="button" className="btn primary" disabled={busy} onClick={onPdf} data-tour="c-pdf"><Icon n="download" s={14} /> {busy ? 'Creo il PDF…' : 'Scarica PDF per il cliente'}</button>
              <div className="inl-row">
                <select className="sel" value={twSafe} onChange={(e) => setTw(e.target.value)} aria-label="Settimana da copiare">
                  {weeks.map((w) => <option key={w} value={w}>{w === 'D' ? 'Deload' : `Settimana ${w}`}</option>)}
                </select>
                <button type="button" className="btn" onClick={() => onCopyText(twSafe)}><Icon n="copy" s={14} /> Copia testo</button>
              </div>
              <button type="button" className="btn sm ghost" onClick={onSaveHtml} title="Pagina web stampabile, alternativa al PDF"><Icon n="file" s={13} /> Scarica anche come pagina stampabile (HTML)</button>
            </div>
            <p className="hint small">Il PDF contiene solo ciò che vedi qui a destra, senza appunti privati. Il testo copiato è formattato per WhatsApp.</p>
          </section>
        </div>
      </aside>
      <div className="client-prev">
        <div className="paper"><main className="cs" dangerouslySetInnerHTML={{ __html: html }} /></div>
      </div>
    </div>
  );
}
