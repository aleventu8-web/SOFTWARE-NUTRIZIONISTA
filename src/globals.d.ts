// Valori che la compilazione (tools/build.mjs) inserisce nel codice: servono solo al controllo `npm run check`.
declare const __PDFMAKE_BASE__: string;
// Segnaposto di src/pwa/sw.js, sostituiti da tools/build.mjs.
declare const __FILES__: string[];
// ID client di Google per l'agenda fuori da Claude, preimpostato da tools/build-studio.mjs (variabile GCAL_CLIENT_ID; vuoto di serie).
declare const __GCAL_CLIENT_ID__: string;
