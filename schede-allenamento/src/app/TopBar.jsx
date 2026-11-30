// Barra in alto dell'editor: titolo del programma, salvataggio, annulla/ripeti, scelta della vista, PDF e menu «Altro».
// Mostra soltanto: lo stato (scheda, bozza, modifica di un protocollo) e le azioni arrivano da App.jsx.
import React from 'react';
import { Icon, Menu, MenuItem, MenuSep, Seg } from '../ui.jsx';
import { EMBED } from '../embed.js';
import { planFileName } from '../engine.js';
import { phaseList, onlyText, isWeekly } from '../../../src/phases.js';

export default function TopBar({
  plan, protoEdit, protoDirty, isDraft, savedAt, busy, view, setView, canUndo, canRedo,
  goHome, closeProtoEdit, saveProtoEdit, onSettle, onExercises, onGuide, onUndo, onRedo, exportPdf, exportJson, dupPlan, onSaveAsProtocol,
}) {
  const patientName = plan && !protoEdit ? `${plan.client.surname} ${plan.client.name}`.trim() : '';
  const page = plan && isWeekly(plan.params) ? 'Settimane' : 'Schede';
  const views = protoEdit ? [{ v: 'pro', l: 'Professionista' }, { v: 'weeks', l: page }] : [{ v: 'pro', l: 'Professionista' }, { v: 'patient', l: 'Paziente' }, { v: 'weeks', l: page }];
  const phases = plan ? phaseList(plan) : [];
  return (
    <header className="topbar">
      {!EMBED && <button type="button" className="btn ghost" onClick={protoEdit ? closeProtoEdit : goHome} data-home><Icon n="left" s={14} /> Home</button>}
      <span className="tb-proto" title={protoEdit ? protoEdit.name : planFileName(plan)} data-tour="e-proto">{protoEdit ? `Protocollo · ${protoEdit.name}` : `${plan.protocolName}${plan.variant && plan.variant !== 'Base' ? ` · ${plan.variant}` : ''}`}</span>
      <button type="button" className="btn ghost" onClick={onExercises} data-tour="e-exlib"><Icon n="book" s={14} /> Esercizi</button>
      <span className="sp" />
      {!EMBED && <button type="button" className="btn ghost" onClick={onGuide}><Icon n="info" s={14} /> Guida</button>}
      {isDraft && <span className="saved draft" data-draft title="Il programma resta in lavorazione nella cartella del paziente finché non lo salvi">In sospeso{plan.copyOfLast ? " · nuovo programma dall'ultimo" : ''}</span>}
      {isDraft && <button type="button" className="btn" onClick={onSettle} data-settle title="Segna il programma come salvato"><Icon n="save" s={14} /> Salva programma</button>}
      {!protoEdit && <button type="button" className="btn ghost" onClick={onSaveAsProtocol} data-save-as-proto title="Il programma diventa un protocollo della tua libreria, riusabile per altri pazienti (senza dati del paziente)"><Icon n="copy" s={14} /> Salva come protocollo</button>}
      <span className="saved" aria-live="polite" data-saved title={protoEdit ? 'Le modifiche a un protocollo valgono solo se le salvi' : 'Il salvataggio è automatico'}>
        {protoEdit
          ? (protoDirty ? 'Modifiche non salvate' : savedAt ? `Protocollo salvato · ${savedAt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : 'Nessuna modifica')
          : (isDraft ? '' : savedAt ? `Salvato${patientName ? ` nella cartella di ${patientName.toUpperCase()}` : ''} · ${savedAt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : '')}
      </span>
      <span data-tour="e-undo" style={{ display: 'inline-flex', gap: 4 }}><button type="button" className="iconbtn" disabled={!canUndo} onClick={onUndo} aria-label="Annulla" title="Annulla (Ctrl+Z)"><Icon n="undo" s={16} /></button>
      <button type="button" className="iconbtn" disabled={!canRedo} onClick={onRedo} aria-label="Ripeti" title="Ripeti (Ctrl+Maiusc+Z)"><Icon n="redo" s={16} /></button></span>
      <span data-tour="e-view"><Seg label="Vista" value={view} onChange={setView} options={views} /></span>
      {protoEdit
        ? <>
          <button type="button" className="btn primary" onClick={saveProtoEdit} disabled={!protoDirty} data-save-proto title="Salva le modifiche nel protocollo"><Icon n="save" s={14} /> Salva protocollo</button>
          <button type="button" className="btn" onClick={closeProtoEdit} data-close-proto>Chiudi</button>
        </>
        : <>
          <span className="split" data-tour="e-pdf">
            <button type="button" className="btn primary" disabled={busy} onClick={() => exportPdf()} data-topbar-pdf title="PDF per il paziente: senza appunti privati"><Icon n="download" s={14} /> {busy ? 'Creo il PDF…' : 'PDF paziente'}</button>
            <Menu trigger={<button type="button" className="btn primary split-arrow" disabled={busy} aria-label={`PDF di una ${page === 'Schede' ? 'scheda' : 'settimana'} sola`} title={`PDF di una ${page === 'Schede' ? 'scheda' : 'settimana'} sola`} data-pdf-weeks><Icon n="down" s={14} /></button>}>
              <MenuItem icon="download" onClick={() => exportPdf('all')}>Tutto il programma ({phases.length} {page.toLowerCase()})</MenuItem>
              <MenuSep />
              {phases.map((ph) => <MenuItem key={ph.w} icon="file" onClick={() => exportPdf(ph.w)}>{onlyText(ph)}</MenuItem>)}
            </Menu>
          </span>
          <Menu trigger={<button type="button" className="iconbtn" aria-label="Altro" data-more><Icon n="more" s={18} /></button>}>
            <MenuItem icon="copy" onClick={dupPlan}>Duplica questo programma</MenuItem>
            <MenuSep />
            <MenuItem icon="download" onClick={exportJson}>Esporta programma (.json)</MenuItem>
          </Menu>
        </>}
    </header>
  );
}
