// Scrittore di file Excel (.xlsx) senza librerie: fogli, stili, formule (con il valore già calcolato) e grafici veri (barre, linee, torta, anello).
// Modulo puro (nessun DOM): dà in uscita i byte del file. Lo usa il «foglio dell'anamnesi» (anamSheet.js).
import { zip } from './zip.js';

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// testo sicuro dentro l'XML: niente caratteri di controllo, simboli speciali sostituiti
export const esc = (s) =>
  String(s == null ? '' : s)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const colName = (c) => {
  let s = '';
  let n = c + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};
export const addr = (r, c) => colName(c) + (r + 1);
const absAddr = (r, c) => '$' + colName(c) + '$' + (r + 1);
const quoteSheet = (name) => "'" + String(name).replace(/'/g, "''") + "'";
// numero di serie di Excel per una data AAAA-MM-GG
export const serialOf = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000);
};
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const fmtNum = (x) => String(Number(x.toPrecision(15)));
const cleanSheetName = (n) =>
  String(n)
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31) || 'Foglio';
const rgb = (c) =>
  String(c || '000000')
    .replace('#', '')
    .toUpperCase();

// ============================================================== cartella di lavoro
export class Workbook {
  constructor({ title = '', creator = '' } = {}) {
    this.title = title;
    this.creator = creator;
    this.sheets = [];
    this.sst = [];
    this.sstIndex = new Map();
    this.fonts = [{ sz: 10, color: '1F2933', b: false, i: false }];
    this.fills = [null, 'gray125'];
    this.borders = [''];
    this.fmts = [];
    this.xfs = [{ font: 0, fill: 0, border: 0, fmt: 0, h: '', v: '', wrap: false, indent: 0 }];
    this.xfKey = new Map([[JSON.stringify(this.xfs[0]), 0]]);
  }
  _idx(list, item, eq) {
    const i = list.findIndex((x) => eq(x, item));
    if (i >= 0) return i;
    list.push(item);
    return list.length - 1;
  }
  // stile di cella: { b, i, sz, color, bg, bd ('tblr' o parte), bdColor, fmt, h, v, wrap, indent } → numero da dare a set()
  style(spec = {}) {
    const font = this._idx(
      this.fonts,
      { sz: spec.sz || 10, color: rgb(spec.color || '1F2933'), b: !!spec.b, i: !!spec.i },
      (a, b) => a.sz === b.sz && a.color === b.color && a.b === b.b && a.i === b.i,
    );
    const fill = spec.bg ? this._idx(this.fills, rgb(spec.bg), (a, b) => a === b) : 0;
    const bd = spec.bd
      ? [...new Set(String(spec.bd).split(''))].sort().join('') + ':' + rgb(spec.bdColor || 'C9D2DA')
      : '';
    const border = this._idx(this.borders, bd, (a, b) => a === b);
    let fmt = 0;
    if (spec.fmt) {
      const builtin = { 0: 0, General: 0, 0: 1, '0.00': 2, '#,##0': 3, '#,##0.00': 4, '0%': 9, '0.00%': 10 };
      if (spec.fmt in builtin) fmt = builtin[spec.fmt];
      else fmt = 164 + this._idx(this.fmts, String(spec.fmt), (a, b) => a === b);
    }
    const xf = {
      font,
      fill,
      border,
      fmt,
      h: spec.h || '',
      v: spec.v || '',
      wrap: !!spec.wrap,
      indent: spec.indent || 0,
    };
    const key = JSON.stringify(xf);
    if (this.xfKey.has(key)) return this.xfKey.get(key);
    this.xfs.push(xf);
    this.xfKey.set(key, this.xfs.length - 1);
    return this.xfs.length - 1;
  }
  sheet(name, opts = {}) {
    let n = cleanSheetName(name);
    let k = 2;
    while (this.sheets.some((s) => s.name.toLowerCase() === n.toLowerCase()))
      n = cleanSheetName(name).slice(0, 28) + ' ' + k++;
    const s = new Sheet(this, n, opts);
    this.sheets.push(s);
    return s;
  }
  _str(t) {
    const s = String(t);
    if (this.sstIndex.has(s)) return this.sstIndex.get(s);
    this.sst.push(s);
    this.sstIndex.set(s, this.sst.length - 1);
    return this.sst.length - 1;
  }
  _stylesXml() {
    const fmts = this.fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('');
    const fonts = this.fonts
      .map(
        (f) =>
          `<font>${f.b ? '<b/>' : ''}${f.i ? '<i/>' : ''}<sz val="${f.sz}"/><color rgb="FF${f.color}"/><name val="Calibri"/><family val="2"/></font>`,
      )
      .join('');
    const fills = this.fills
      .map((f) =>
        f === null
          ? '<fill><patternFill patternType="none"/></fill>'
          : f === 'gray125'
            ? '<fill><patternFill patternType="gray125"/></fill>'
            : `<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/><bgColor indexed="64"/></patternFill></fill>`,
      )
      .join('');
    const borders = this.borders
      .map((b) => {
        if (!b) return '<border><left/><right/><top/><bottom/><diagonal/></border>';
        const [sides, color] = b.split(':');
        const side = (ch, tag) =>
          sides.includes(ch) ? `<${tag} style="thin"><color rgb="FF${color}"/></${tag}>` : `<${tag}/>`;
        return `<border>${side('l', 'left')}${side('r', 'right')}${side('t', 'top')}${side('b', 'bottom')}<diagonal/></border>`;
      })
      .join('');
    const xfs = this.xfs
      .map((x) => {
        const al =
          x.h || x.v || x.wrap || x.indent
            ? `<alignment${x.h ? ` horizontal="${x.h}"` : ''}${x.v ? ` vertical="${x.v}"` : ''}${x.wrap ? ' wrapText="1"' : ''}${x.indent ? ` indent="${x.indent}"` : ''}/>`
            : '';
        return `<xf numFmtId="${x.fmt}" fontId="${x.font}" fillId="${x.fill}" borderId="${x.border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${al ? ' applyAlignment="1">' + al + '</xf>' : '/>'}`;
      })
      .join('');
    return (
      XML +
      `<styleSheet xmlns="${NS_MAIN}">` +
      (fmts ? `<numFmts count="${this.fmts.length}">${fmts}</numFmts>` : '') +
      `<fonts count="${this.fonts.length}">${fonts}</fonts><fills count="${this.fills.length}">${fills}</fills><borders count="${this.borders.length}">${borders}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${xfs}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    );
  }
  // i byte del file .xlsx
  build() {
    const files = [];
    const ct = [];
    const rels = [];
    let chartN = 0;
    let drawN = 0;
    const sheetXmls = this.sheets.map((sh, i) => {
      const charts = sh.charts;
      let drawingRid = '';
      if (charts.length) {
        drawN++;
        const dn = drawN;
        const dRels = [];
        const anchors = charts.map((ch, j) => {
          chartN++;
          files.push({ name: `xl/charts/chart${chartN}.xml`, data: chartXml(ch) });
          ct.push(
            `<Override PartName="/xl/charts/chart${chartN}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`,
          );
          dRels.push(`<Relationship Id="rId${j + 1}" Type="${NS_R}/chart" Target="../charts/chart${chartN}.xml"/>`);
          return anchorXml(ch.anchor, j + 1, ch.title || 'Grafico ' + (j + 1));
        });
        files.push({
          name: `xl/drawings/drawing${dn}.xml`,
          data:
            XML +
            `<xdr:wsDr xmlns:xdr="${NS_XDR}" xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:c="${NS_C}">${anchors.join('')}</xdr:wsDr>`,
        });
        files.push({
          name: `xl/drawings/_rels/drawing${dn}.xml.rels`,
          data:
            XML +
            `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${dRels.join('')}</Relationships>`,
        });
        ct.push(
          `<Override PartName="/xl/drawings/drawing${dn}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
        );
        files.push({
          name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
          data:
            XML +
            `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${NS_R}/drawing" Target="../drawings/drawing${dn}.xml"/></Relationships>`,
        });
        drawingRid = 'rId1';
      }
      ct.push(
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
      );
      rels.push(`<Relationship Id="rId${i + 1}" Type="${NS_R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`);
      return sh._xml(drawingRid);
    });
    sheetXmls.forEach((x, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: x }));
    const n = this.sheets.length;
    rels.push(
      `<Relationship Id="rId${n + 1}" Type="${NS_R}/styles" Target="styles.xml"/>`,
      `<Relationship Id="rId${n + 2}" Type="${NS_R}/sharedStrings" Target="sharedStrings.xml"/>`,
    );
    files.unshift(
      {
        name: '[Content_Types].xml',
        data:
          XML +
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${ct.join('')}</Types>`,
      },
      {
        name: '_rels/.rels',
        data:
          XML +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${NS_R}/extended-properties" Target="docProps/app.xml"/></Relationships>`,
      },
      {
        name: 'docProps/core.xml',
        data:
          XML +
          `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(this.title)}</dc:title><dc:creator>${esc(this.creator)}</dc:creator></cp:coreProperties>`,
      },
      {
        name: 'docProps/app.xml',
        data:
          XML +
          '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Software Coach</Application></Properties>',
      },
      {
        name: 'xl/workbook.xml',
        data:
          XML +
          `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_R}"><workbookPr/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets>${this.sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data:
          XML +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`,
      },
      { name: 'xl/styles.xml', data: this._stylesXml() },
      {
        name: 'xl/sharedStrings.xml',
        data:
          XML +
          `<sst xmlns="${NS_MAIN}" count="${this.sst.length}" uniqueCount="${this.sst.length}">${this.sst.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`,
      },
    );
    return zip(files);
  }
}

// ============================================================== foglio
class Sheet {
  constructor(wb, name, opts) {
    this.wb = wb;
    this.name = name;
    this.opts = opts;
    this.cells = new Map(); // riga → Map(colonna → { v, s })
    this.merges = [];
    this.heights = new Map();
    this.charts = [];
    this.frozen = null;
  }
  // r, c: da 0. v: null | numero | testo | vero/falso | { f: 'formula', v: valore calcolato } | { date: 'AAAA-MM-GG' }
  set(r, c, v, s = 0) {
    if (!this.cells.has(r)) this.cells.set(r, new Map());
    this.cells.get(r).set(c, { v, s });
    return this;
  }
  // scrive una riga di valori a partire da (r, c)
  row(r, c, values, s = 0) {
    values.forEach((v, i) => this.set(r, c + i, v, Array.isArray(s) ? s[i] : s));
    return this;
  }
  get(r, c) {
    const x = this.cells.get(r) && this.cells.get(r).get(c);
    if (!x) return null;
    const v = x.v;
    if (v && typeof v === 'object') return 'f' in v ? v.v : 'date' in v ? serialOf(v.date) : null;
    return v;
  }
  merge(r1, c1, r2, c2) {
    this.merges.push([r1, c1, r2, c2]);
    return this;
  }
  height(r, h) {
    this.heights.set(r, h);
    return this;
  }
  freeze(r, c) {
    this.frozen = { r, c };
    return this;
  }
  // riferimento a un intervallo per le formule e i grafici
  rng(r1, c1, r2 = r1, c2 = c1) {
    return { sh: this, r1, c1, r2, c2 };
  }
  ref(r1, c1, r2 = r1, c2 = c1) {
    return `${quoteSheet(this.name)}!${absAddr(r1, c1)}${r1 === r2 && c1 === c2 ? '' : ':' + absAddr(r2, c2)}`;
  }
  // grafico: vedi chartXml per la forma dell'oggetto
  chart(spec) {
    this.charts.push(spec);
    return this;
  }
  _cellXml(r, c, x) {
    const a = addr(r, c);
    const s = x.s ? ` s="${x.s}"` : '';
    const v = x.v;
    if (v == null || v === '') return x.s ? `<c r="${a}"${s}/>` : '';
    if (typeof v === 'number')
      return Number.isFinite(v) ? `<c r="${a}"${s}><v>${fmtNum(v)}</v></c>` : `<c r="${a}"${s}/>`;
    if (typeof v === 'boolean') return `<c r="${a}"${s} t="b"><v>${v ? 1 : 0}</v></c>`;
    if (typeof v === 'string') return `<c r="${a}"${s} t="s"><v>${this.wb._str(v)}</v></c>`;
    if ('date' in v) {
      const n = serialOf(v.date);
      return n == null ? `<c r="${a}"${s}/>` : `<c r="${a}"${s}><v>${n}</v></c>`;
    }
    if ('f' in v) {
      const cv = v.v;
      if (typeof cv === 'string') return `<c r="${a}"${s} t="str"><f>${esc(v.f)}</f><v>${esc(cv)}</v></c>`;
      if (typeof cv === 'boolean') return `<c r="${a}"${s} t="b"><f>${esc(v.f)}</f><v>${cv ? 1 : 0}</v></c>`;
      if (typeof cv === 'number' && Number.isFinite(cv))
        return `<c r="${a}"${s}><f>${esc(v.f)}</f><v>${fmtNum(cv)}</v></c>`;
      return `<c r="${a}"${s}><f>${esc(v.f)}</f></c>`;
    }
    return `<c r="${a}"${s}/>`;
  }
  _xml(drawingRid) {
    const o = this.opts;
    let maxR = 0;
    let maxC = 0;
    for (const [r, row] of this.cells)
      for (const c of row.keys()) {
        if (r > maxR) maxR = r;
        if (c > maxC) maxC = c;
      }
    const rows = [...this.cells.keys()].sort((a, b) => a - b);
    const heightRows = [...this.heights.keys()].filter((r) => !this.cells.has(r));
    const allRows = [...new Set([...rows, ...heightRows])].sort((a, b) => a - b);
    const sheetData = allRows
      .map((r) => {
        const row = this.cells.get(r) || new Map();
        const cs = [...row.keys()]
          .sort((a, b) => a - b)
          .map((c) => this._cellXml(r, c, row.get(c)))
          .join('');
        const h = this.heights.get(r);
        return `<row r="${r + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cs}</row>`;
      })
      .join('');
    const widths = o.widths || [];
    const cols = widths.length
      ? `<cols>${widths.map((w, i) => (w ? `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>` : '')).join('')}</cols>`
      : '';
    const pane = this.frozen
      ? `<pane${this.frozen.c ? ` xSplit="${this.frozen.c}"` : ''}${this.frozen.r ? ` ySplit="${this.frozen.r}"` : ''} topLeftCell="${addr(this.frozen.r, this.frozen.c)}" activePane="${this.frozen.r && this.frozen.c ? 'bottomRight' : this.frozen.r ? 'bottomLeft' : 'topRight'}" state="frozen"/>`
      : '';
    const merges = this.merges.length
      ? `<mergeCells count="${this.merges.length}">${this.merges.map(([a, b, c, d]) => `<mergeCell ref="${addr(a, b)}:${addr(c, d)}"/>`).join('')}</mergeCells>`
      : '';
    return (
      XML +
      `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_R}">` +
      `<sheetPr>${o.tab ? `<tabColor rgb="FF${rgb(o.tab)}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr>` +
      `<dimension ref="A1:${addr(maxR, maxC)}"/>` +
      `<sheetViews><sheetView workbookViewId="0"${o.grid === false ? ' showGridLines="0"' : ''}${o.zoom ? ` zoomScale="${o.zoom}"` : ''}>${pane}</sheetView></sheetViews>` +
      '<sheetFormatPr defaultRowHeight="15"/>' +
      cols +
      `<sheetData>${sheetData}</sheetData>` +
      merges +
      '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
      `<pageSetup paperSize="9" orientation="${o.landscape === false ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/>` +
      (drawingRid ? `<drawing r:id="${drawingRid}"/>` : '') +
      '</worksheet>'
    );
  }
}

// ============================================================== grafici
// Forma del grafico:
// { type: 'bar' | 'col' | 'line' | 'pie' | 'doughnut', title, grouping: 'clustered' | 'stacked' | 'percent',
//   cats: rng (testi), series: [{ name, nameRef?, vals: rng, color, colors? (torta), labels?, fmt?, marker? }],
//   anchor: { r, c, rr, cc }, axis: { min, max, title, fmt, unit, hidden }, legend: 'b' | 'r' | 't' | '' }
const cellsOf = (rg) => {
  const out = [];
  for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) out.push(rg.sh.get(r, c));
  return out;
};
const refOf = (rg) => rg.sh.ref(rg.r1, rg.c1, rg.r2, rg.c2);
const strCache = (vals) =>
  `<c:strCache><c:ptCount val="${vals.length}"/>${vals.map((v, i) => (v == null || v === '' ? '' : `<c:pt idx="${i}"><c:v>${esc(typeof v === 'number' ? fmtNum(v) : v)}</c:v></c:pt>`)).join('')}</c:strCache>`;
const numCache = (vals, fmt) =>
  `<c:numCache><c:formatCode>${esc(fmt || 'General')}</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => (num(v) == null ? '' : `<c:pt idx="${i}"><c:v>${fmtNum(v)}</c:v></c:pt>`)).join('')}</c:numCache>`;
const solid = (color) => `<a:solidFill><a:srgbClr val="${rgb(color)}"/></a:solidFill>`;
const txPr = (sz = 900, color = '5B6A79', b = false) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${b ? 1 : 0}">${solid(color)}</a:defRPr></a:pPr><a:endParaRPr lang="it-IT"/></a:p></c:txPr>`;
const richTitle = (t, sz = 1200) =>
  `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="1">${solid('18222D')}</a:defRPr></a:pPr><a:r><a:rPr lang="it-IT" sz="${sz}" b="1">${solid('18222D')}</a:rPr><a:t>${esc(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;

function serXml(ch, s, i) {
  const pie = ch.type === 'pie' || ch.type === 'doughnut';
  const line = ch.type === 'line';
  const cats = ch.cats ? cellsOf(ch.cats) : [];
  const vals = cellsOf(s.vals);
  const name = s.nameRef
    ? `<c:tx><c:strRef><c:f>${esc(refOf(s.nameRef))}</c:f>${strCache(cellsOf(s.nameRef))}</c:strRef></c:tx>`
    : `<c:tx><c:v>${esc(s.name || 'Serie ' + (i + 1))}</c:v></c:tx>`;
  let sp;
  if (line) sp = `<c:spPr><a:ln w="28575" cap="rnd">${solid(s.color || '0F766E')}<a:round/></a:ln></c:spPr>`;
  else if (pie) sp = '';
  else sp = `<c:spPr>${s.color ? solid(s.color) : ''}</c:spPr>`;
  const marker = line
    ? `<c:marker><c:symbol val="${s.marker === false ? 'none' : 'circle'}"/><c:size val="6"/><c:spPr>${solid('FFFFFF')}<a:ln w="19050">${solid(s.color || '0F766E')}</a:ln></c:spPr></c:marker>`
    : '';
  const dPts =
    pie && s.colors
      ? s.colors
          .map(
            (col, k) =>
              `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${solid(col)}<a:ln w="19050">${solid('FFFFFF')}</a:ln></c:spPr></c:dPt>`,
          )
          .join('')
      : '';
  const pos = pie ? 'bestFit' : ch.grouping === 'stacked' || ch.grouping === 'percent' ? 'ctr' : line ? 't' : 'outEnd';
  const lbl = s.labels
    ? `<c:dLbls><c:numFmt formatCode="${esc(s.fmt || (pie ? '0%' : 'General'))}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900, pie ? '18222D' : ch.grouping === 'stacked' ? 'FFFFFF' : '18222D', true)}<c:dLblPos val="${pos}"/><c:showLegendKey val="0"/><c:showVal val="${pie ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pie ? 1 : 0}"/><c:showBubbleSize val="0"/>${pie ? '<c:showLeaderLines val="1"/>' : ''}</c:dLbls>`
    : '';
  const cat = ch.cats ? `<c:cat><c:strRef><c:f>${esc(refOf(ch.cats))}</c:f>${strCache(cats)}</c:strRef></c:cat>` : '';
  const val = `<c:val><c:numRef><c:f>${esc(refOf(s.vals))}</c:f>${numCache(vals, s.fmt)}</c:numRef></c:val>`;
  return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${name}${sp}${line ? marker : pie ? '' : '<c:invertIfNegative val="0"/>'}${dPts}${lbl}${cat}${val}${line ? '<c:smooth val="0"/>' : ''}</c:ser>`;
}

export function chartXml(ch) {
  const pie = ch.type === 'pie' || ch.type === 'doughnut';
  const horiz = ch.type === 'bar';
  const ax = ch.axis || {};
  const sers = ch.series.map((s, i) => serXml(ch, s, i)).join('');
  const catId = 5001;
  const valId = 5002;
  let plot;
  if (pie) {
    plot =
      ch.type === 'pie'
        ? `<c:pieChart><c:varyColors val="1"/>${sers}<c:firstSliceAng val="0"/></c:pieChart>`
        : `<c:doughnutChart><c:varyColors val="1"/>${sers}<c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`;
  } else {
    const grouping = ch.grouping === 'stacked' ? 'stacked' : ch.grouping === 'percent' ? 'percentStacked' : 'clustered';
    const body =
      ch.type === 'line'
        ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${sers}<c:marker val="1"/><c:axId val="${catId}"/><c:axId val="${valId}"/></c:lineChart>`
        : `<c:barChart><c:barDir val="${horiz ? 'bar' : 'col'}"/><c:grouping val="${grouping}"/><c:varyColors val="0"/>${sers}<c:gapWidth val="${ch.gap || 60}"/>${grouping !== 'clustered' ? '<c:overlap val="100"/>' : ''}<c:axId val="${catId}"/><c:axId val="${valId}"/></c:barChart>`;
    const grid = `<c:majorGridlines><c:spPr><a:ln w="6350">${solid('E5EAF0')}</a:ln></c:spPr></c:majorGridlines>`;
    const axTitle = ax.title ? richTitle(ax.title, 900) : '';
    const axLine = `<c:spPr><a:ln w="9525">${solid('C9D2DA')}</a:ln></c:spPr>`;
    const scaling = `<c:scaling><c:orientation val="minMax"/>${ax.max != null ? `<c:max val="${ax.max}"/>` : ''}${ax.min != null ? `<c:min val="${ax.min}"/>` : ''}</c:scaling>`;
    const catAx = `<c:catAx><c:axId val="${catId}"/><c:scaling><c:orientation val="${horiz ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${axLine}${txPr(900)}<c:crossAx val="${valId}"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`;
    const valAx = `<c:valAx><c:axId val="${valId}"/>${scaling}<c:delete val="${ax.hidden ? 1 : 0}"/><c:axPos val="${horiz ? 'b' : 'l'}"/>${grid}${axTitle}<c:numFmt formatCode="${esc(ax.fmt || 'General')}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900)}<c:crossAx val="${catId}"/><c:crosses val="${horiz ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/>${ax.unit ? `<c:majorUnit val="${ax.unit}"/>` : ''}</c:valAx>`;
    plot = body + catAx + valAx;
  }
  const legend =
    ch.legend === '' || ch.legend === false
      ? ''
      : `<c:legend><c:legendPos val="${ch.legend || 'b'}"/><c:overlay val="0"/>${txPr(900)}</c:legend>`;
  return (
    XML +
    `<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_R}"><c:roundedCorners val="0"/><c:chart>` +
    (ch.title ? richTitle(ch.title) : '') +
    `<c:autoTitleDeleted val="${ch.title ? 0 : 1}"/><c:plotArea><c:layout/>${plot}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr>${solid('FFFFFF')}<a:ln w="9525">${solid('DBE2E9')}</a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr/></a:pPr><a:endParaRPr lang="it-IT"/></a:p></c:txPr></c:chartSpace>`
  );
}

function anchorXml(a, id, name) {
  const { r, c, rr, cc } = a;
  return (
    `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${c}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
    `<xdr:to><xdr:col>${cc}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${rr}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
    `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id + 1}" name="${esc(name)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
    `<a:graphic><a:graphicData uri="${NS_C}"><c:chart r:id="rId${id}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`
  );
}
