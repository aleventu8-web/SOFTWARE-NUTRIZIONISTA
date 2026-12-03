// Vista Paziente a pagine A4: la scheda disegnata come il PDF (pdf.js), con le stesse misure in punti e le stesse regole
// per le pagine (copertina, parte generale a gruppi, ogni scheda su una pagina nuova, sedute che non si spezzano).
// Qui si scrive solo l'HTML con i segni per l'impaginazione (data-pu, data-kn, data-pb: vedi src/paginate.js);
// i fogli, i margini e il piè di pagina li mette Paged. Nessun appunto privato: si parte dagli stessi dati del PDF.
import { fmtRange, fmtRest, fmtRir, rowCells } from './engine.js';
import { fmtLoad, detailLines, wantLoadCol, docLegend } from './vars.js';
import { whoOf, fmtDate, imagesWanted, exIdsOf, chosenWeeks, phaseSub, kickerOf, anyChg, sessPage } from './Client.jsx';
import { images, blobUrlOf, creditLine } from './eximg.js';
import { genForClient, genGroups } from './general.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
const nl = (s) => esc(s).replace(/\n/g, '<br>');

const box = (html, cls, attr = 'data-pu') => `<div class="pd-box ${cls}" ${attr}>${html}</div>`;

// parte generale: come genPdf in pdf.js (un gruppo = titolo con i suoi testi; i gruppi lunghi tengono uniti titolo e primo testo)
function genHtml(blocks) {
  const one = (b, first) => {
    const t = b.text;
    if (b.kind === 'h2') return `<h2 class="pd-h2${first ? ' first' : ''}">${esc(t)}</h2>`;
    if (b.kind === 'h3') return `<h3 class="pd-h3">${esc(t)}</h3>`;
    if (b.kind === 'ul')
      return `<ul class="pd-ul">${String(t)
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => `<li>${esc(x)}</li>`)
        .join('')}</ul>`;
    if (b.kind === 'note') return `<div class="pd-box pd-note">${nl(t)}</div>`;
    return `<p class="pd-p">${nl(t)}</p>`;
  };
  return genGroups(blocks)
    .map((g, gi) => {
      const items = g.blocks.map((b, i) => one(b, gi === 0 && i === 0));
      const pb = g.breakBefore ? '<i class="pd-pb" data-pb></i>' : '';
      if (g.size <= 2600) return `${pb}<div class="pd-grp" data-pu>${items.join('')}</div>`;
      return `${pb}<div class="pd-grp"><div class="pd-grp" data-pu>${items.slice(0, 2).join('')}</div>${items
        .slice(2)
        .map((x) => x.replace(/^<(\w+) class="/, '<$1 data-pu class="'))
        .join('')}</div>`;
    })
    .join('');
}

// colonne della tabella in punti, come in pdf.js: #, esercizio, serie, reps, (carico), (rec.), (RIR/RPE)
const colgroup = (cv) =>
  `<colgroup><col style="width:30pt"><col><col style="width:44pt"><col style="width:62pt">${cv.showLoad ? '<col style="width:60pt">' : ''}${cv.showRest ? '<col style="width:58pt">' : ''}${
    cv.showRir ? '<col style="width:54pt">' : ''
  }</colgroup>`;
const loadTd = (cv, t) => (cv.showLoad ? `<td>${esc(t)}</td>` : '');

function nameCell(ctx, exId, inner) {
  if (!ctx) return inner;
  const pic =
    exId && ctx.used.has(exId)
      ? `<img class="pd-xi" src="${esc(blobUrlOf(exId))}" alt="">`
      : '<span class="pd-xi"></span>';
  return `<div class="pd-exw">${pic}<div>${inner}</div></div>`;
}

function sessionHtml(plan, rs, cv, ctx) {
  const scale = plan.params.scale;
  const N = 4 + (cv.showLoad ? 1 : 0) + (cv.showRest ? 1 : 0) + (cv.showRir ? 1 : 0);
  const head = `<tr><th>#</th><th class="ex">Esercizio</th><th>Serie</th><th>Reps</th>${cv.showLoad ? '<th>Carico</th>' : ''}${cv.showRest ? '<th>Rec.</th>' : ''}${cv.showRir ? `<th>${esc(scale)}</th>` : ''}</tr>`;
  const note = (n) => (cv.showNotes && n ? `<div class="pd-exn">${nl(n)}</div>` : '');
  const more = (r) =>
    detailLines(r, cv)
      .map((t) => `<div class="pd-exn int">${esc(t)}</div>`)
      .join('');
  const rows = [];
  let nRows = 0;
  for (const r of rs.rows) {
    const c = r.chg ? ' chg' : '';
    if (r.kind === 'text') {
      if (r.vis !== 'client' || (!r.title && !r.body)) continue;
      rows.push(
        `<tr class="tx${c}"><td colspan="${N}">${r.title ? `<b>${esc(r.title)}</b>` : ''}${r.body ? `<div>${nl(r.body)}</div>` : ''}</td></tr>`,
      );
      nRows++;
    } else if (r.kind === 'ex') {
      const inner = `<b class="pd-exname">${esc(r.name || '-')}</b>${more(r)}${note(r.noteClient)}`;
      rows.push(
        `<tr class="ex${c}"><td class="n">${esc(r.label)}</td><td class="ex">${nameCell(ctx, r.exId, inner)}</td><td>${esc(r.sets)}</td><td>${esc(rowCells(r, scale).reps)}</td>${loadTd(cv, r.cardio ? '—' : fmtLoad(r.load))}${
          cv.showRest ? `<td>${esc(rowCells(r, scale).rest)}</td>` : ''
        }${cv.showRir ? `<td>${esc(rowCells(r, scale).rir)}</td>` : ''}</tr>`,
      );
      nRows++;
    } else {
      rows.push(
        `<tr class="gh${c}"><td class="n">${esc(r.letter)}</td><td class="ex"><b class="pd-exname">${esc(r.kindLabel)} ${esc(r.letter)}</b><div class="pd-exn">Esercizi uno di seguito all'altro, recupero solo a fine giro.</div>${note(
          r.noteClient,
        )}</td><td>${esc(r.sets)}</td><td></td>${loadTd(cv, '')}${cv.showRest ? `<td>${esc(fmtRest(r.rest))}</td>` : ''}${cv.showRir ? '<td></td>' : ''}</tr>`,
      );
      for (const it of r.items) {
        const inner = `<b class="pd-exname">${esc(it.name || '-')}</b>${more(it)}${note(it.noteClient)}`;
        rows.push(
          `<tr class="gi${c}"><td class="n">${esc(it.label)}</td><td class="ex">${nameCell(ctx, it.exId, inner)}</td><td></td><td>${esc(fmtRange(it.reps))}</td>${loadTd(cv, fmtLoad(it.load))}${
            cv.showRest ? '<td></td>' : ''
          }${cv.showRir ? `<td>${esc(fmtRir(it.rir, scale))}</td>` : ''}</tr>`,
        );
      }
      nRows += 1 + r.items.length;
    }
  }
  const dur = cv.showDuration
    ? `<span class="pd-dur">  ·  circa ${Math.round(rs.minutes + plan.params.warmupMin)} min</span>`
    : '';
  const title = `<h3 class="pd-sess">${esc(rs.name)}${dur}</h3>${rs.note ? `<p class="pd-snote">${nl(rs.note)}</p>` : ''}`;
  const cg = colgroup(cv);
  if (nRows <= (ctx ? 9 : 16))
    return `<div class="pd-sx" data-pu>${title}<table class="pd-t">${cg}<thead>${head}</thead><tbody>${rows.join('')}</tbody></table></div>`;
  // seduta lunga: come nel PDF la tabella si spezza fra le pagine (qui una riga per volta)
  return `<div class="pd-sx"><div data-kn>${title}</div><table class="pd-t" data-kn>${cg}<thead>${head}</thead></table>${rows
    .map(
      (r, i) =>
        `<table class="pd-t part${i === rows.length - 1 ? ' last' : ''}" data-pu>${cg}<tbody>${r}</tbody></table>`,
    )
    .join('')}</div>`;
}

export function pagedSheetHtml(plan, allWeeks) {
  const chosen = chosenWeeks(plan, allWeeks);
  const cv = { ...plan.clientView, showLoad: wantLoadCol(plan.clientView, chosen) };
  const used = imagesWanted(cv) ? [...exIdsOf(chosen)].filter((id) => images.has(id)) : [];
  const ctx = used.length ? { used: new Set(used) } : null;
  const who = whoOf(plan);
  const out = [];
  const meta = [
    plan.date && fmtDate(plan.date),
    `${plan.protocolName || ''}${plan.variant && plan.variant !== 'Base' ? ' · ' + plan.variant : ''}`,
  ]
    .filter(Boolean)
    .join('  ·  ');
  out.push(
    `<header class="pd-cover" data-pu><div class="k">${esc(kickerOf(plan, chosen).toUpperCase())}</div><h1>${esc(who ? who.toUpperCase() : 'NOME COGNOME')}</h1><div class="m">${esc(meta)}</div></header>`,
  );
  if (anyChg(chosen))
    out.push('<p class="pd-legend" data-pu>In rosso le modifiche rispetto al programma precedente.</p>');
  if (plan.planNote) out.push(box(nl(plan.planNote), 'pd-note'));
  out.push(genHtml(genForClient(plan)));
  for (const w of chosen) {
    const sub = phaseSub(w, cv);
    out.push('<i class="pd-pb" data-pb></i>');
    out.push(`<h2 class="pd-wk${sub ? ' has-sub' : ''}" data-kn>${esc(w.label)}</h2>`);
    if (sub) out.push(`<p class="pd-wsub" data-kn>${esc(sub)}</p>`);
    out.push('<i class="pd-wline" data-kn></i>');
    if (w.note) out.push(box(nl(w.note), 'pd-wnote'));
    w.sessions.forEach((rs, j) => {
      if (j > 0 && sessPage(cv)) out.push('<i class="pd-pb" data-pb></i>'); // come nel PDF: ogni seduta su una pagina nuova
      out.push(sessionHtml(plan, rs, cv, ctx));
    });
  }
  const legend = docLegend(cv, chosen);
  const credit = ctx ? creditLine([...ctx.used]) : '';
  if (credit) legend.push(credit);
  if (legend.length) out.push(`<p class="pd-legend2" data-pu>${legend.map(esc).join('<br>')}</p>`);
  const t = plan.text || {};
  return { html: out.join(''), who, tip: t.footerTip, ref: t.footerRef };
}

// chiusura in fondo: consiglio, riferimento e professionista (come nel PDF)
export function endHtml(tip, ref, pro) {
  if (!tip && !ref && !pro.name) return '';
  return `<footer class="pd-end" data-pu><i class="pd-endline"></i>${tip ? `<p class="tip">${esc(tip)}</p>` : ''}${ref ? `<p class="ref">${esc(ref)}</p>` : ''}${
    pro.name ? `<b>${esc(pro.name)}</b>` : ''
  }${pro.role ? `<span>${esc(pro.role)}</span>` : ''}${pro.web ? `<span>${esc(pro.web)}</span>` : ''}</footer>`;
}
