// protocolli di serie: quelli di Alessio (data/protocols.json, solo nella sua versione: nella versione da vendere il file arriva
// senza protocolli, vedi build.mjs --vendita) + il protocollo di esempio (data/esempio.json) per tutti
import protocolsData from '../data/protocols.json';
import esempioData from '../data/esempio.json';
import libraryData from '../data/library.json';
import coverData from '../data/cover.json';
import progressionsData from '../data/progressions.json';
import { makeGraph } from '../../src/variants.js';

// Scheda vuota: punto di partenza "da zero" (sempre disponibile in home)
const BLANK = {
  id: 'blank',
  name: 'Scheda vuota',
  desc: 'Parti da zero: una scheda sola, a cui aggiungi sedute, esercizi e blocchi di testo (e, se servono, altre schede)',
  params: { weeks: 1, deload: false },
  profiles: protocolsData.profiles,
  variants: [
    {
      id: 'base',
      label: 'Base',
      sessions: [{ id: 's0', name: 'SEDUTA 1', blocks: [], note: '', noteCoach: '' }],
      weekNotes: {},
    },
  ],
};

export const DEFAULT_PROTOCOLS = [...protocolsData.protocols, ...esempioData.protocols, BLANK];
export const LIBRARY = libraryData;
export const COVER = coverData;
export const PROFILES = protocolsData.profiles;
// catene di progressione: per ogni esercizio, le varianti più facili e più difficili
export const GRAPH = makeGraph(progressionsData.chains);
