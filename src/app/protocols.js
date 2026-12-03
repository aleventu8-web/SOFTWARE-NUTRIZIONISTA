// Libreria dei protocolli: quelli di serie, i propri, l'ordine scelto; duplicare, rinominare, eliminare, modificare, esportare, importare.
import { useState, useMemo } from '../react-shim.js';
import { uid } from '../engine.js';
import { saveFile } from '../pdf.js';
import { REG } from '../registry.js';
import { todayIso } from '../dates.js';
import { LS, useStored } from '../storage.js';
import { MINE, protoDoc, planFromProtocol, snapshotOf } from './plans.js';
import { saveError } from './exports.js';

// «Quali pesci scegliere? quali tagli di carne preparare?» è un sottotitolo (2/12/2026): anche nei protocolli già salvati
// dall'utente, dove era rimasto un paragrafo, diventa sottotitolo alla lettura
const FISH_MEAT = /^\s*quali pesci scegliere\?\s*quali tagli di carne preparare\?\s*$/i;
export const fixSubtitles = (x) => {
  const g = x && x.snapshot && x.snapshot.general;
  if (!Array.isArray(g) || !g.some((b) => b && b.type === 'text' && b.kind === 'p' && FISH_MEAT.test(b.text || '')))
    return x;
  const general = g.map((b) =>
    b && b.type === 'text' && b.kind === 'p' && FISH_MEAT.test(b.text || '') ? { ...b, kind: 'h3' } : b,
  );
  return { ...x, snapshot: { ...x.snapshot, general } };
};

export function useProtocols({ doc, dispatch, toast, openPlan, setScreen, setNameDlg }) {
  const [userProts, setUserProts] = useStored(LS.prot, (a) =>
    Array.isArray(a) ? a.filter((x) => x && x.id && x.name && x.snapshot).map(fixSubtitles) : [],
  );
  const [hidden, setHidden] = useStored(LS.hid, (a) => (Array.isArray(a) ? a : []));
  const [order, setOrder] = useStored(LS.ord, (a) => (Array.isArray(a) ? a : []));
  const [editProto, setEditProto] = useState(null); // { id, prev } mentre si modifica un protocollo proprio
  // protocolli di serie (salvo quelli eliminati o sostituiti da una versione modificata) + i tuoi, nell'ordine scelto
  const allProts = useMemo(() => {
    const own = new Set(userProts.map((x) => x.id));
    const base = [
      ...REG.protocols.filter((x) => !hidden.includes(x.id) && !own.has(x.id)).map((x) => ({ ...x, custom: false })),
      ...userProts.map((x) => ({ ...x, custom: true, group: x.group || MINE })),
    ];
    const pos = (x) => {
      const i = order.indexOf(x.id);
      return i < 0 ? 1e6 : i;
    };
    return base
      .map((x, i) => [x, i])
      .sort((u, v) => pos(u[0]) - pos(v[0]) || u[1] - v[1])
      .map((u) => u[0]);
  }, [userProts, hidden, order]);
  const protoLabel = (d) =>
    ((allProts.find((x) => x.id === d.protocolId) || {}).name || d.title || 'Piano').replace(/ ·.*$/, '');
  const addProto = (name, snap, group) => {
    const np = { id: uid('up-'), name, snapshot: snap, group };
    setUserProts((l) => [np, ...l]);
    return np;
  };
  const startEdit = (p) => {
    setEditProto({ id: p.id, name: p.name, group: p.group, builtin: !p.custom, prev: doc });
    openPlan(planFromProtocol(p, { keepNotes: true }), null);
    toast(`Stai modificando «${p.name}»`);
  };
  const dupProto = (p) =>
    setNameDlg({
      title: 'Duplica protocollo',
      ok: 'Crea e modifica',
      hint: "Si crea una copia con il tuo nome; l'originale non cambia.",
      value: p.name.replace(/ ·.*$/, '') + ' (copia)',
      run: (name) => {
        const np = addProto(name, snapshotOf(protoDoc(p)), p.group);
        setNameDlg(null);
        startEdit({ ...np, custom: true });
      },
    });
  const renameProto = (p, name) => {
    const nm = (name || '').trim();
    if (!nm || nm === p.name) return;
    setUserProts((l) =>
      p.custom
        ? l.map((x) => (x.id === p.id ? { ...x, name: nm } : x))
        : [{ id: p.id, name: nm, snapshot: snapshotOf(protoDoc(p)), group: p.group }, ...l],
    );
    toast('Protocollo rinominato');
  };
  const delProto = (p) => {
    if (p.custom) setUserProts((l) => l.filter((x) => x.id !== p.id));
    if (!p.custom || REG.protocols.some((x) => x.id === p.id)) setHidden((l) => [...l, p.id]);
    toast('Protocollo eliminato');
  };
  const saveAsProto = () =>
    setNameDlg({
      title: 'Salva come protocollo',
      ok: 'Salva protocollo',
      hint: 'Il piano attuale diventa un tuo protocollo, senza i dati del paziente.',
      value:
        (
          ((REG.protocols.find((x) => x.id === doc.protocolId) || userProts.find((x) => x.id === doc.protocolId) || {})
            .name || 'Protocollo') + ''
        ).replace(/ ·.*$/, '') + ' (personalizzato)',
      run: (name) => {
        addProto(name, snapshotOf(doc), (allProts.find((x) => x.id === doc.protocolId) || {}).group);
        setNameDlg(null);
        toast(`Protocollo «${name}» salvato in "I miei protocolli"`);
      },
    });
  const saveEditedProto = () => {
    const e = editProto;
    setUserProts((l) =>
      e.builtin
        ? [{ id: e.id, name: e.name, snapshot: snapshotOf(doc), group: e.group }, ...l]
        : l.map((x) => (x.id === e.id ? { ...x, snapshot: snapshotOf(doc) } : x)),
    );
    setEditProto({ ...e, builtin: false });
    toast('Protocollo salvato');
  };
  const exitEdit = () => {
    const prev = editProto && editProto.prev;
    setEditProto(null);
    if (prev) dispatch({ type: 'replace', doc: prev });
    setScreen('home');
  };
  const exportMine = async () => {
    try {
      const protocols = allProts.map((x) => ({
        id: x.id,
        name: x.name,
        group: x.group,
        snapshot: snapshotOf(protoDoc(x)),
      }));
      await saveFile(
        `protocolli_${todayIso()}.json`,
        JSON.stringify(
          { app: 'software-dieta', kind: 'protocols', v: 1, order: protocols.map((x) => x.id), protocols },
          null,
          1,
        ),
      );
      toast('Protocolli esportati');
    } catch (e) {
      toast(saveError(e));
    }
  };
  const importMine = (f) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(String(r.result));
        const arr = Array.isArray(j) ? j : j.protocols;
        if (
          !Array.isArray(arr) ||
          !arr.length ||
          !arr.every((x) => x && x.id && x.name && x.snapshot && Array.isArray(x.snapshot.plan))
        )
          throw new Error('formato');
        setUserProts((l) => [
          ...arr.map((x) => ({ id: x.id, name: x.name, snapshot: x.snapshot, group: x.group })),
          ...l.filter((x) => !arr.some((y) => y.id === x.id)),
        ]);
        setHidden((l) => l.filter((id) => !arr.some((y) => y.id === id)));
        if (Array.isArray(j.order)) setOrder(j.order);
        toast(`Importati ${arr.length} protocolli`);
      } catch (e) {
        toast('File non valido: serve un file di protocolli esportato da questa app');
      }
    };
    r.readAsText(f);
  };
  const moveProtoTo = (srcId, dstId) => {
    if (srcId === dstId) return;
    const ids = allProts.map((x) => x.id).filter((x) => x !== srcId);
    const j = ids.indexOf(dstId);
    if (j < 0) return;
    ids.splice(j, 0, srcId);
    setOrder(ids);
  };
  const restoreHidden = () => {
    setHidden([]);
    toast('Protocolli ripristinati');
  };
  return {
    userProts,
    hidden,
    allProts,
    protoLabel,
    editProto,
    setEditProto,
    startEdit,
    dupProto,
    renameProto,
    delProto,
    saveAsProto,
    saveEditedProto,
    exitEdit,
    exportMine,
    importMine,
    moveProtoTo,
    restoreHidden,
  };
}
