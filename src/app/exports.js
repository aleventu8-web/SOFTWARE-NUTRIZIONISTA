// Uscite del piano: PDF per il paziente, PDF settimanale e file .json (salva / apri).
import { useState } from '../react-shim.js';
import { makePdfBlob, saveFile } from '../pdf.js';
import { makeWeekPdf } from '../week/pdf.js';
import { makeShoppingPdf } from '../week/shoppingpdf.js';
import { sanitizeWdb, wdbIsDefault } from '../week/db.js';
import { REG } from '../registry.js';
import { makeDB } from '../engine.js';
import { LS, lsSet } from '../storage.js';
import { foodsRev, syncFoods } from '../foodsync.js';
import { todayIso, fmtDate } from '../dates.js';

// messaggio da mostrare quando il salvataggio di un file non riesce
export const saveError = (e) => {
  const c = e && e.code;
  if (c === 'declined') return 'Salvataggio annullato';
  if (c === 'rate_limited') return 'C’è già una richiesta di salvataggio aperta: attendi un momento e riprova';
  if (c === 'unavailable' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed')
    return 'Il salvataggio di file non è disponibile in questa vista: apri la pagina da claude.ai';
  return 'Operazione non riuscita: ' + ((e && e.message) || 'errore');
};

export function useExports({ doc, calc, foods, wdb, prac, withGrams, toast, dispatch, setFoods, setWdb, openPaste }) {
  const [busy, setBusy] = useState(false);
  const fileBase = () => {
    // DIETA - COGNOME NOME - AAAA MM
    const nm = (doc.patient.name || '')
      .normalize('NFC')
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleUpperCase('it-IT');
    const m = /^(\d{4})-(\d{2})/.exec(doc.patient.date || '') || /^(\d{4})-(\d{2})/.exec(todayIso());
    return ['DIETA', nm, `${m[1]} ${m[2]}`].filter(Boolean).join(' - ');
  };
  const exportPdf = async () => {
    setBusy(true);
    try {
      const blob = await makePdfBlob({
        doc: { ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } },
        calc,
        withGrams,
        prac,
      });
      await saveFile(`${fileBase()}.pdf`, blob);
      // il piano è stato consegnato (PDF scaricato): alla prossima ripresa le modifiche in rosso ripartono da questo
      dispatch({
        type: 'meta',
        fn: (d) => {
          d.sent = true;
        },
      });
      toast('PDF per il paziente pronto');
    } catch (e) {
      toast(saveError(e));
    }
    setBusy(false);
  };
  const exportWeekPdf = async () => {
    if (!doc.week) return;
    setBusy(true);
    try {
      const r = await makeWeekPdf({
        doc: { ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } },
        week: doc.week,
        prac,
        db: makeDB(foods),
      });
      await saveFile(`${fileBase().replace(/^DIETA/, 'DIETA SETTIMANALE')}.pdf`, r.blob);
      toast(
        r.pages > 1
          ? `PDF creato, ma occupa ${r.pages} pagine: togli qualche alimento o un pasto per farlo stare in una`
          : 'PDF settimanale pronto (1 pagina)',
      );
    } catch (e) {
      toast(saveError(e));
    }
    setBusy(false);
  };
  const exportShoppingPdf = async (list) => {
    if (!list || !list.count) return;
    setBusy(true);
    try {
      const r = await makeShoppingPdf({
        list,
        doc: { ...doc, patient: { ...doc.patient, date: fmtDate(doc.patient.date) } },
        prac,
      });
      await saveFile(`${fileBase().replace(/^DIETA/, 'LISTA DELLA SPESA')}.pdf`, r.blob);
      toast('PDF della lista della spesa pronto');
    } catch (e) {
      toast(saveError(e));
    }
    setBusy(false);
  };
  const saveJson = async () => {
    try {
      const payload = JSON.stringify(
        {
          app: 'software-dieta',
          v: 1,
          doc,
          ...(foods !== REG.foods ? { foods, foodsRev: foodsRev(REG.foods) } : {}),
          ...(wdbIsDefault(wdb) ? {} : { wdb }),
        },
        null,
        1,
      );
      await saveFile(`${fileBase()}.json`, payload);
      toast('Piano salvato');
    } catch (e) {
      if (e && (e.code === 'unavailable' || e.code === 'not_granted' || e.code === 'capability_disabled')) openPaste();
      else toast(saveError(e));
    }
  };
  const importText = (t) => {
    try {
      const j = JSON.parse(t);
      const d = j.doc || j;
      if (!d || !Array.isArray(d.plan) || !Array.isArray(d.general) || !d.notes)
        throw new Error('formato non riconosciuto');
      dispatch({ type: 'replace', doc: d });
      if (Array.isArray(j.foods) && j.foods.length) {
        // un piano salvato con una tabella alimenti più vecchia non toglie le novità di serie
        const r = syncFoods(j.foods, REG.foods, j.foodsRev);
        setFoods(r.foods);
        lsSet(LS.foodsSeen, r.rev);
      }
      const w = j.wdb && sanitizeWdb(j.wdb);
      if (w && w.items.length) setWdb(w);
      toast('Piano caricato (Ctrl+Z per annullare)');
      return true;
    } catch (e) {
      toast('File non valido: ' + e.message);
      return false;
    }
  };
  return { busy, exportPdf, exportWeekPdf, exportShoppingPdf, saveJson, importText };
}
