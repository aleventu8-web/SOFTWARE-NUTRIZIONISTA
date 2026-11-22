// Piano settimanale: a partire dal piano (protocollo) costruisce una settimana con ALIMENTI SPECIFICI al posto dei gruppi di scambio,
// rispettando i pasti, le grammature e le frequenze settimanali scritte nel protocollo («Prova a seguire, in linea generale, questo schema»).
// Funzioni pure (nessuna dipendenza dal browser): usate dall'app e dai test in Node.
// Questo file elenca solo ciò che il resto dell'app può usare; il lavoro è diviso per argomento nei file di questa cartella.
export { DAYS, DAYS_S, lineText, tidy, lineParts, lineLabel, lineGrams, lineKcal, newLine } from './lines.js';
export { buildModel } from './model.js';
export { generateWeek } from './generate.js';
export { weekStats, altsForLine, optionsOfSlot, weekSigOf } from './stats.js';
export { shareOf, regramWeek, fullPortion } from './portions.js';
export { weekOps } from './ops.js';
