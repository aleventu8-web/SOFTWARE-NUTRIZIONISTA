// Confronto e normalizzazione di testi, senza dipendenze (usato dall'interfaccia e dal piano settimanale).

// minuscolo e senza accenti: per confrontare nomi («Caffè» = «caffe»)
export const norm = (s) =>
  String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

// come norm, ma ignora anche «in scatola» e gli spazi doppi: «Tonno in scatola» e «Tonno» sono lo stesso alimento
export const foodKey = (s) =>
  norm(s)
    .replace(/\bin scatola\b\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// identificatore leggibile: «Pasta integrale» → «pasta-integrale»
export const slug = (s) =>
  norm(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
