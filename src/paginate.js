// Impaginazione a fogli A4 delle viste «Paziente» (dieta e allenamento), con le stesse regole del PDF (pdfmake):
// margini della pagina, blocchi che non si spezzano (un pasto, un'alternativa, un gruppo di alimenti…), titoli che restano attaccati
// al contenuto che segue e interruzioni di pagina messe dal professionista. Così la vista Paziente mostra le pagine come il PDF.
// Si usa sul DOM già disegnato (niente React qui): gli elementi da impaginare portano
//   data-pu  blocco che non si spezza          data-kn  titolo: resta sulla stessa pagina del blocco che segue
//   data-pb  interruzione di pagina (il blocco dopo va in una pagina nuova)
// Un elemento dentro un altro data-pu non conta: si sposta con il suo blocco. Gli spostamenti sono margini in alto aggiunti agli elementi.
export const PT = 96 / 72; // 1 punto tipografico in pixel CSS
export const A4 = { w: 595.28 * PT, h: 841.89 * PT };

// root: contenitore del testo (largo quanto lo spazio utile della pagina); top: dove inizia root rispetto al primo foglio
// m: margini {top, bottom} in px; gap: spazio fra un foglio e l'altro sullo schermo. Restituisce il numero di pagine.
export function paginate(root, { m, gap = 24, top = 0, scale = 1 }) {
  if (!root) return 1;
  const H = A4.h;
  const pitch = H + gap;
  const all = [...root.querySelectorAll('[data-pu],[data-kn],[data-pb]')].filter(
    (el) => !(el.parentElement && el.parentElement.closest('[data-pu]')),
  );
  for (const el of all) el.style.marginTop = '';
  const base = new Map(all.map((el) => [el, parseFloat(getComputedStyle(el).marginTop) || 0]));
  const r0 = () => root.getBoundingClientRect().top;
  const pos = (el) => {
    const r = el.getBoundingClientRect();
    return { t: (r.top - r0()) / scale + top, b: (r.bottom - r0()) / scale + top };
  };
  const inner = H - m.top - m.bottom;
  let brk = false;
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.hasAttribute('data-pb')) {
      brk = true;
      continue;
    }
    // gruppo: titoli (data-kn) di fila più il primo blocco dopo di loro
    let j = i;
    while (j < all.length - 1 && all[j].hasAttribute('data-kn') && !all[j + 1].hasAttribute('data-pb')) j++;
    const p = pos(el);
    const gb = pos(all[j]).b;
    const k = Math.max(0, Math.floor(p.t / pitch));
    const cTop = k * pitch + m.top;
    const cBot = k * pitch + H - m.bottom;
    const mt = base.get(el); // come pdfmake: in cima alla pagina il blocco tiene il suo margine superiore
    const atTop = p.t <= cTop + mt + 1;
    const inTopMargin = p.t < cTop - 1; // finito nel margine in alto (dopo un blocco più alto di una pagina)
    const push = inTopMargin || (brk && !atTop) || p.t > cBot || (gb > cBot + 0.5 && gb - p.t <= inner && !atTop);
    brk = false;
    if (push) {
      const to = (inTopMargin ? cTop : (k + 1) * pitch + m.top) + mt;
      let mg = mt + (to - p.t);
      el.style.marginTop = `${mg}px`;
      // i margini che si sommano con quelli del blocco prima possono spostare meno del previsto: si corregge
      for (let n = 0; n < 3; n++) {
        const d = to - pos(el).t;
        if (Math.abs(d) < 0.5) break;
        mg += d;
        el.style.marginTop = `${mg}px`;
      }
    }
  }
  const end = (root.getBoundingClientRect().bottom - r0()) / scale + top;
  return Math.max(1, Math.ceil((end + m.bottom - 1) / pitch));
}

// Fogli A4 sullo schermo: il contenuto (children) viene impaginato con paginate() e disegnato sopra fogli bianchi con il piè di pagina
// come nel PDF (riga, a sinistra «professionista · titolo», al centro il paziente, a destra «Pagina x di n»). Tutto si rimpicciolisce
// per stare nella larghezza disponibile. React arriva da chi lo usa (la dieta lo prende da react-shim, l'allenamento da 'react').
// margins in punti, come in pdfmake: [sinistra, sopra, destra, sotto]
export function makePaged(React) {
  const h = React.createElement;
  return function Paged({ margins, foot = {}, gap = 24, className = '', children }) {
    const [l, t, r, b] = margins.map((x) => x * PT);
    const outer = React.useRef(null);
    const root = React.useRef(null);
    const [pages, setPages] = React.useState(1);
    const [scale, setScale] = React.useState(1);
    const run = React.useCallback(() => {
      const el = root.current;
      if (!el) return;
      const n = paginate(el, { m: { top: t, bottom: b }, gap, scale: scaleRef.current });
      setPages((p) => (p === n ? p : n));
    }, [t, b, gap]);
    const scaleRef = React.useRef(1);
    React.useLayoutEffect(() => {
      run();
    });
    React.useLayoutEffect(() => {
      const fit = () => {
        const w = outer.current ? outer.current.clientWidth : A4.w;
        const s = Math.min(1, w / A4.w) || 1;
        scaleRef.current = s;
        setScale((x) => (Math.abs(x - s) < 0.001 ? x : s));
      };
      fit();
      let ro = null;
      if (typeof ResizeObserver !== 'undefined' && outer.current) {
        ro = new ResizeObserver(fit);
        ro.observe(outer.current);
      }
      // i caratteri arrivano dopo: si rifà l'impaginazione quando sono pronti
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => run());
      return () => ro && ro.disconnect();
    }, [run]);
    const pitch = A4.h + gap;
    const H = pages * pitch - gap;
    const sheets = [];
    for (let i = 0; i < pages; i++)
      sheets.push(
        h(
          'div',
          { key: i, className: 'pg-sheet', 'data-page': i + 1, style: { top: i * pitch, height: A4.h, width: A4.w } },
          h(
            'div',
            { className: 'pg-foot', style: { left: l, right: r, top: A4.h - b + 14 * PT } },
            h('span', null, foot.left || ''),
            h('span', { className: 'c' }, foot.center || ''),
            h('span', { className: 'r' }, `Pagina ${i + 1} di ${pages}`),
          ),
        ),
      );
    return h(
      'div',
      { ref: outer, className: 'pg-outer ' + className, 'data-pages': pages, style: { height: H * scale } },
      h(
        'div',
        {
          className: 'pg-in',
          style: { width: A4.w, height: H, transform: scale === 1 ? undefined : `scale(${scale})` },
        },
        sheets,
        h(
          'div',
          { ref: root, className: 'pg-flow', style: { paddingLeft: l, paddingRight: r, paddingTop: t } },
          children,
        ),
      ),
    );
  };
}
