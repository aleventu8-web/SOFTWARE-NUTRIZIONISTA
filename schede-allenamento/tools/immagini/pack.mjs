// Prepara le immagini: estrae i tratti, riduce la precisione, ritaglia, scrive eximg-src.json
import { readFileSync, writeFileSync } from 'node:fs';
import { optimize } from 'svgo';
import { svgPathBbox } from 'svg-path-bbox';
const keys = JSON.parse(readFileSync(process.argv[2], 'utf8')); // ["wg:squat","ek:0211",...]
const WG = '/home/claude/wg/packages/workout-guide/assets/';
const EK = '/home/claude/ek/dist/svg/';
const dsOf = (svg, ek) => {
  if (ek) { const g = svg.split('fill="#333"')[1]; return [...g.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]); }
  return [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
};
const opt = (ds, vb) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${ds.map((d) => `<path d="${d}"/>`).join('')}</svg>`;
  let o;
  for (const [mp, p] of [[true, Number(process.env.P || 1)], [false, Number(process.env.P || 1)], [false, 1]]) {
    try { o = optimize(svg, { multipass: mp, floatPrecision: p, plugins: [{ name: 'preset-default', params: { overrides: { mergePaths: { force: true } } } }] }).data; break; } catch (e) { o = null; }
  }
  return [...o.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]).join(' ');
};
const out = {};
for (const k of keys) {
  const [src, id] = k.split(':');
  const files = src === 'wg' ? [1, 2, 3].map((n) => `${WG}${id}/frame-${n}.svg`) : ['relaxation', 'tension'].map((n) => `${EK}${id}-${n}.svg`);
  const frames = [];
  let bb = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of files) {
    const svg = readFileSync(f, 'utf8');
    const vb = svg.match(/viewBox="([^"]+)"/)[1];
    const d = opt(dsOf(svg, src === 'ek'), vb);
    const b = svgPathBbox(d);
    bb = [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])];
    frames.push(d);
  }
  const w = bb[2] - bb[0], h = bb[3] - bb[1], s = Math.max(w, h) * 1.06;
  const x = bb[0] - (s - w) / 2, y = bb[1] - (s - h) / 2;
  out[k] = { vb: [x, y, s, s].map((n) => Math.round(n)).join(' '), f: frames };
}
writeFileSync(process.argv[3], JSON.stringify(out));
console.log(Object.keys(out).length, Math.round(JSON.stringify(out).length / 1024) + ' KB');
