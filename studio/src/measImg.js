// Dai grafici SVG (src/measCharts.js) alle immagini PNG da scaricare e da mettere nel PDF.
// Un SVG caricato come immagine non vede i font della pagina: si incorpora Poppins (già presente nella pagina come dati) nell'SVG prima di disegnarlo.

let fontCss = null;
function embeddedFonts() {
  if (fontCss != null) return fontCss;
  fontCss = '';
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch (e) {
        continue;
      }
      for (const r of Array.from(rules || [])) {
        if (r.type !== 5) continue; // CSSFontFaceRule
        const fam = r.style.getPropertyValue('font-family') || '';
        const wt = r.style.getPropertyValue('font-weight') || '400';
        if (
          /poppins/i.test(fam) &&
          (wt === '400' || wt === '700') &&
          /data:/.test(r.style.getPropertyValue('src') || '')
        )
          fontCss += r.cssText + '\n';
      }
    }
  } catch (e) {
    fontCss = '';
  }
  return fontCss;
}
// aggiunge i font all'SVG (subito dopo il tag di apertura)
export function withFonts(svg) {
  const css = embeddedFonts();
  if (!css) return svg;
  return svg.replace(/^(<svg[^>]*>)/, `$1<defs><style>${css}</style></defs>`);
}
const sizeOf = (svg) => {
  const m = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
  return m ? { w: Number(m[1]), h: Number(m[2]) } : { w: 1000, h: 620 };
};
const loadImage = (url) =>
  new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Non riesco a creare l’immagine del grafico'));
    img.src = url;
  });

// svg (testo) → Blob PNG; scale 2 = il doppio dei pixel (nitido anche sul telefono)
export async function svgToPng(svg, scale = 2) {
  const { w, h } = sizeOf(svg);
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(withFonts(svg));
  const img = await loadImage(url);
  if (img.decode) {
    try {
      await img.decode();
    } catch (e) {
      /* si disegna lo stesso */
    }
  }
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch (e) {
      /* idem */
    }
  }
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * scale);
  cv.height = Math.round(h * scale);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
  if (!blob) throw new Error('Non riesco a creare l’immagine del grafico');
  return blob;
}
export const blobBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
export const blobDataUrl = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error('Lettura immagine non riuscita'));
    r.readAsDataURL(blob);
  });
