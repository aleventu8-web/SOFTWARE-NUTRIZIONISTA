// Pulizia dei testi importati (idempotente): titolo "Linee guida generali" staccato dall'elenco, paragrafi spezzati in elenchi,
// titoli duplicati consecutivi, righe vuote multiple.
import { FOODS, PROTOCOLS, VARIANTS } from '../src/data.js';
import fs from 'node:fs';
const log = [];
const tidy = (s) =>
  String(s)
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
function fixList(pid, list) {
  const out = [];
  for (const b of list) {
    if (b.type === 'text' && b.kind === 'ul' && b.items.length) {
      const first = b.items[0].trim();
      if (/^linee guida generali:?$/i.test(first) && b.items.length > 1) {
        out.push({ id: b.id + 'h', type: 'text', kind: 'h3', text: 'Linee guida generali' });
        out.push({ ...b, items: b.items.slice(1) });
        log.push(`${pid}: titolo "Linee guida generali" separato dall'elenco`);
        continue;
      }
      if (b.items.length === 2 && /^quali pesci scegliere/i.test(first)) {
        out.push({ id: b.id + 'a', type: 'text', kind: 'p', text: first });
        out.push({ id: b.id + 'b', type: 'text', kind: 'p', text: b.items[1].trim() });
        log.push(`${pid}: due paragrafi erano un elenco puntato`);
        continue;
      }
    }
    if (b.type === 'text' && b.text != null) {
      b.text = tidy(b.text);
      if (b.kind === 'p' && !b.text) {
        log.push(`${pid}: paragrafo vuoto rimosso`);
        continue;
      }
    }
    const prev = out[out.length - 1];
    if (
      b.type === 'text' &&
      b.kind === 'h3' &&
      prev &&
      prev.type === 'text' &&
      prev.kind === 'h3' &&
      prev.text.trim() === b.text.trim()
    ) {
      log.push(`${pid}: titolo duplicato "${b.text.slice(0, 40)}" rimosso`);
      continue;
    }
    out.push(b);
  }
  return out;
}
for (const p of PROTOCOLS) {
  p.general = fixList(p.id, p.general);
  p.notes = fixList(p.id, p.notes);
  p.plan = fixList(p.id, p.plan);
}
fs.writeFileSync(
  new URL('../src/data.js', import.meta.url),
  'export const FOODS = ' +
    JSON.stringify(FOODS) +
    ';\nexport const PROTOCOLS = ' +
    JSON.stringify(PROTOCOLS) +
    ';\nexport const VARIANTS = ' +
    JSON.stringify(VARIANTS) +
    ';\n',
);
console.log(log.join('\n') || 'nulla da correggere');
