// Ponte fra il programma principale e le due parti (dieta e allenamento) che girano nei riquadri:
// salvataggio file con il permesso di Claude, avvio e comandi.

// I dati arrivano da un altro riquadro (altro «mondo» JavaScript): si copiano nel mondo di questa pagina,
// perché il permesso di salvataggio controlla il tipo dei dati e non riconoscerebbe Blob e ArrayBuffer di un altro riquadro.
export async function toLocalData(data) {
  if (typeof data === 'string') return data;
  const tag = Object.prototype.toString.call(data);
  if (tag === '[object Blob]' || tag === '[object File]') return new Uint8Array(await data.arrayBuffer());
  if (tag === '[object ArrayBuffer]') return new Uint8Array(data).slice();
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
  return String(data);
}

export async function saveFile(filename, data) {
  const local = await toLocalData(data);
  const c = typeof window !== 'undefined' ? window.claude : null;
  if (c && typeof c.use === 'function') {
    let dl = null;
    try {
      dl = await c.use('downloads');
    } catch (e) {
      dl = null;
    }
    if (!dl)
      throw Object.assign(new Error('Il salvataggio di file non è disponibile in questa vista'), {
        code: 'unavailable',
      });
    return dl.save({ filename, data: local }); // rifiuta con {code, message} se l'utente annulla
  }
  // fuori da Claude (pagina aperta direttamente in un browser): download classico
  const blob = new Blob([local], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { status: 'saved' };
}

export const saveMessage = (e) => {
  const c = e && e.code;
  if (c === 'declined') return 'Salvataggio annullato';
  if (c === 'rate_limited') return 'C’è già una richiesta di salvataggio aperta: attendi un momento e riprova';
  if (c === 'unavailable' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed')
    return 'Il salvataggio di file non è disponibile in questa vista: apri la pagina da claude.ai';
  return 'Salvataggio non riuscito: ' + ((e && e.message) || 'errore');
};
