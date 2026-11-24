// Colloquio di controllo: le domande della scheda «CONTROLLO» del foglio del professionista, da rifare a ogni visita.
// Le risposte stanno nella riga del controllo (`meas.rows[].q`): DATI SANITARI, solo nella cartella del paziente.
// Modulo puro (nessun DOM).

// tipo: text = risposta libera · scale = da 1 a 10 · num = numero · yn = sì / in parte / no
export const YN = [['si', 'Sì'], ['parz', 'In parte'], ['no', 'No']];
export const CHECKUP = [
  {
    id: 'gen',
    title: 'Generale',
    q: [
      { id: 'g1', t: 'text', l: 'Com’è andata? Difficoltà?' },
      { id: 'g2', t: 'yn', l: 'Sei riuscito/a a seguire il piano?' },
      { id: 'g3', t: 'text', l: 'Quali aspetti del piano trovi facili o difficili?' },
      { id: 'g4', t: 'text', l: 'Ostacoli principali nel seguire il piano (tempo, costo, preferenze, ecc.)?' },
      { id: 'g5', t: 'text', l: 'Quanto hai mangiato fuori dal piano?' },
    ],
  },
  {
    id: 'ben',
    title: 'Benessere',
    q: [
      { id: 'b1', t: 'scale', l: 'Energia?', short: 'Energia' },
      { id: 'b2', t: 'text', l: 'Digestione (es. gonfiore, stitichezza)?' },
      { id: 'b3', t: 'scale', l: 'Sonno?', short: 'Sonno' },
    ],
  },
  {
    id: 'ali',
    title: 'Alimentazione',
    q: [
      { id: 'a1', t: 'text', l: 'Hai modificato le porzioni?' },
      { id: 'a2', t: 'text', l: 'Acqua e bevande dolci' },
      { id: 'a3', t: 'text', l: 'Hai assunto alcolici?' },
      { id: 'a4', t: 'num', l: 'Pesce grasso (volte a settimana)', short: 'Pesce grasso', unit: 'v/sett' },
      { id: 'a5', t: 'num', l: 'Legumi (volte a settimana)', short: 'Legumi', unit: 'v/sett' },
      { id: 'a6', t: 'yn', l: 'Verdure in tutti i pasti?' },
    ],
  },
  {
    id: 'emo',
    title: 'Emozioni e comportamento alimentare',
    q: [
      { id: 'e1', t: 'text', l: 'Stress, ansia o umore hanno influito sulle tue scelte alimentari?' },
      { id: 'e2', t: 'text', l: 'Voglie intense di cibi specifici (es. dolci)? Perché?' },
      { id: 'e3', t: 'text', l: 'Emozioni specifiche (noia, tristezza) ti portano a mangiare in modo inconsapevole?' },
    ],
  },
  {
    id: 'vit',
    title: 'Stile di vita e salute',
    q: [
      { id: 's1', t: 'text', l: 'Cambiamenti nell’attività fisica?' },
      { id: 's2', t: 'text', l: 'Cambiamenti nel lavoro?' },
      { id: 's3', t: 'text', l: 'Cambiamenti nella salute (esami del sangue, nuove diagnosi) o nell’uso di farmaci/integratori?' },
      { id: 's4', t: 'text', l: 'Sei soddisfatto/a dei progressi fatti finora? Vorresti migliorare qualcosa?' },
    ],
  },
  {
    id: 'pal1',
    title: 'Palestra · frequenza e programmazione',
    q: [
      { id: 'f1', t: 'text', l: 'Come va?' },
      { id: 'f2', t: 'num', l: 'Quante volte ti sei allenato/a nell’ultima settimana?', short: 'Allenamenti', unit: 'volte' },
      { id: 'f3', t: 'num', l: 'Quanto dura mediamente una sessione?', short: 'Durata sessione', unit: 'min' },
      { id: 'f4', t: 'yn', l: 'Riesci a rispettare la programmazione che ti è stata data?' },
      { id: 'f5', t: 'yn', l: 'Usi un’app o un diario per segnare carichi e progressi?' },
    ],
  },
  {
    id: 'pal2',
    title: 'Palestra · esecuzione e progressi',
    q: [
      { id: 'x1', t: 'yn', l: 'Riesci a completare le serie con la tecnica corretta?' },
      { id: 'x2', t: 'yn', l: 'I carichi stanno aumentando?' },
      { id: 'x3', t: 'yn', l: 'Noti miglioramenti in forza e resistenza?' },
      { id: 'x4', t: 'text', l: 'Esercizi particolarmente difficili?' },
      { id: 'x5', t: 'text', l: 'Quali esercizi ti piacciono di più e quali meno?' },
      { id: 'x6', t: 'text', l: 'Muscoli preferiti da allenare?' },
    ],
  },
  {
    id: 'pal3',
    title: 'Palestra · recupero',
    q: [
      { id: 'r1', t: 'text', l: 'Come ti senti dopo l’allenamento (stanchezza, dolori, recupero)?' },
      { id: 'r2', t: 'yn', l: 'Riesci a dormire bene dopo le giornate di allenamento?' },
    ],
  },
  {
    id: 'pal4',
    title: 'Palestra · motivazione e risultati',
    q: [
      { id: 'm1', t: 'scale', l: 'Motivazione ad allenarti in questo periodo (1–10)', short: 'Motivazione' },
      { id: 'm2', t: 'yn', l: 'Sei soddisfatto/a dei risultati ottenuti finora?' },
      { id: 'm3', t: 'text', l: 'Cambiamenti estetici o funzionali (energia, postura, tono muscolare)?' },
      { id: 'm4', t: 'text', l: 'C’è qualcosa che ti scoraggia o ti fa perdere costanza?' },
    ],
  },
  {
    id: 'fin',
    title: 'Chiusura della visita',
    q: [
      { id: 'c1', t: 'text', l: 'Obiettivi per la prossima visita' },
      { id: 'c2', t: 'text', l: 'Note del professionista' },
    ],
  },
];
export const QUESTIONS = CHECKUP.flatMap((s) => s.q.map((q) => ({ ...q, sec: s.id, secTitle: s.title })));
export const Q_BY = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
// le voci che si possono disegnare nel tempo (scale e numeri)
export const Q_SERIES = QUESTIONS.filter((q) => q.t === 'scale' || q.t === 'num');
export const MAX_ANSWER = 800;

// ripulisce le risposte: solo domande note, valori validi per il loro tipo, testi accorciati
export function cleanQ(q) {
  const out = {};
  if (!q || typeof q !== 'object') return out;
  for (const [id, raw] of Object.entries(q)) {
    const def = Q_BY[id];
    if (!def || raw == null) continue;
    const s = String(raw).trim();
    if (!s) continue;
    if (def.t === 'text') out[id] = s.slice(0, MAX_ANSWER);
    else if (def.t === 'yn') {
      if (YN.some(([k]) => k === s)) out[id] = s;
    } else {
      const n = parseFloat(s.replace(',', '.'));
      if (!Number.isFinite(n)) continue;
      if (def.t === 'scale') {
        if (n >= 1 && n <= 10 && Number.isInteger(n)) out[id] = String(n);
      } else if (n >= 0 && n <= 10000) out[id] = String(n).replace('.', ',');
    }
  }
  return out;
}
// testo leggibile di una risposta (per tabelle e foglio Excel)
export function answerText(def, v) {
  if (v == null || v === '') return '';
  if (def.t === 'yn') return (YN.find(([k]) => k === v) || [, v])[1];
  if (def.t === 'scale') return `${v}/10`;
  if (def.t === 'num') return def.unit ? `${v} ${def.unit}` : String(v);
  return String(v);
}
// valore numerico (per i grafici), o null
export function answerNum(def, v) {
  if (v == null || v === '' || (def.t !== 'scale' && def.t !== 'num')) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
// quante domande hanno risposta in questa riga (per la barra di avanzamento)
export const answered = (q) => Object.keys(cleanQ(q)).length;
