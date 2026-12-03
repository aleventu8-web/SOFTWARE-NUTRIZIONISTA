// Invio dei PDF ai pazienti via email (finestra in studio/src/Invio.jsx). Funzioni senza interfaccia:
// - testo di serie dell'email (neutro: niente dati sulla salute nell'oggetto e nel testo, come chiede il Garante);
// - file .eml «bozza» (X-Unsent) con i PDF protetti in allegato, per qualsiasi programma di posta;
// - invio o bozza con Gmail tramite i connettori di claude.ai (capability `mcp`: solo quando il programma gira dentro Claude,
//   con l'account Gmail di chi lo sta usando; i token non passano mai da qui).
// I PDF arrivano qui GIÀ CIFRATI (src/pdfcrypt.js): Gmail e Claude vedono solo il file protetto, l'indirizzo e il testo.

export const MAIL_SERVER = 'Gmail'; // nome del connettore, come dichiarato nel manifest dell'artifact
// bozze di serie, una per tipo. Si scelgono, si scrivono e si salvano nella finestra di invio (dal 3/12/2026 non più nel Profilo):
// il testo cambiato di una bozza di serie sta in `prac.mailTpl[tipo]`, le bozze nuove in `prac.mailDrafts`.
// Niente dati sulla salute: quelli stanno negli allegati.
export const DEFAULT_TPL = {
  diet: {
    subj: 'Il tuo piano alimentare – {professionista}',
    body: 'Gentile {nome},\n\nin allegato trovi il tuo nuovo piano alimentare.\nIl file è protetto: per aprirlo usa la password che ti ho comunicato a parte (non è scritta in questa email).\n\nSe hai dubbi scrivimi pure.\n\nUn saluto,\n{professionista}',
  },
  train: {
    subj: 'La tua scheda di allenamento – {professionista}',
    body: 'Ciao {nome},\n\nin allegato trovi la tua nuova scheda di allenamento.\nIl file è protetto: per aprirlo usa la password che ti ho comunicato a parte (non è scritta in questa email).\n\nBuon allenamento!\n{professionista}',
  },
  altro: {
    subj: 'Documenti da {professionista}',
    body: 'Gentile {nome},\n\nin allegato trovi i documenti del tuo percorso.\nI file sono protetti: per aprirli usa la password che ti ho comunicato a parte (non è scritta in questa email).\n\nUn saluto,\n{professionista}',
  },
};
export const DEFAULT_SUBJ = DEFAULT_TPL.altro.subj;
export const DEFAULT_BODY = DEFAULT_TPL.altro.body;
export const TPL_KINDS = [
  ['diet', 'Diete'],
  ['train', 'Schede di allenamento'],
  ['altro', 'Altri documenti'],
];
// quale bozza usare: diete se sono tutte diete, schede se sono tutte schede, altrimenti quella generica
export const tplKind = (files) => {
  const ks = [...new Set((files || []).map((f) => (f.kind === 'diet' || f.kind === 'train' ? f.kind : 'altro')))];
  return ks.length === 1 ? ks[0] : 'altro';
};
// la bozza del Profilo per quel tipo (vuota = quella di serie; per «altro» vale anche il vecchio testo unico)
export const tplOf = (prac, kind) => {
  const t = (prac && prac.mailTpl && prac.mailTpl[kind]) || {};
  const legacy = kind === 'altro' ? { subj: prac && prac.mailSubj, body: prac && prac.mailBody } : {};
  return {
    subj: String(t.subj || legacy.subj || '').trim() || DEFAULT_TPL[kind].subj,
    body: String(t.body || legacy.body || '').trim() ? t.body || legacy.body : DEFAULT_TPL[kind].body,
  };
};

export const fillTemplate = (tpl, v) =>
  String(tpl || '').replace(/\{(nome|professionista)\}/g, (m, k) => String(v[k] || '').trim());
// testo scritto per un paziente → bozza riutilizzabile: il nome del paziente torna {nome}, il tuo {professionista}
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function toTemplate(text, v) {
  let t = String(text || '');
  const swap = (word, ph) => {
    const w = String(word || '').trim();
    if (w.length < 2) return;
    t = t.replace(new RegExp('(^|[^\\p{L}])' + escRe(w) + '(?![\\p{L}])', 'gu'), (m, a) => a + ph);
  };
  swap(v.professionista, '{professionista}');
  swap(v.nome, '{nome}');
  return t;
}
// bozze da scegliere nella finestra di invio: le tre di serie (con il tuo testo, se l'hai cambiato) e quelle salvate da te
export function draftsOf(prac) {
  const own = Array.isArray(prac && prac.mailDrafts) ? prac.mailDrafts : [];
  return [
    ...TPL_KINDS.map(([id, name]) => {
      const t = tplOf(prac, id);
      const mine = !!(prac && prac.mailTpl && prac.mailTpl[id] && (prac.mailTpl[id].subj || prac.mailTpl[id].body));
      return { id, name, subj: t.subj, body: t.body, builtIn: true, changed: mine };
    }),
    ...own.map((d) => ({ id: d.id, name: d.name, subj: d.subj, body: d.body, builtIn: false })),
  ];
}
export const isEmail = (s) => /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[a-z]{2,}$/i.test(String(s || '').trim());

// parole che non dovrebbero stare in oggetto o testo dell'email (il contenuto sanitario va solo negli allegati protetti)
const HEALTH =
  /\b(dieta|diete|dimagr\w*|peso|kg|bmi|anamnesi|diagnos\w*|patologi\w*|diabet\w*|celiac\w*|intolleran\w*|allergi\w*|esami|referto|terapi\w*|farmac\w*|gravidanz\w*|tiroid\w*|colesterol\w*|glicemi\w*|massa grassa|obesit\w*|disturb\w*)\b/i;
export const healthWords = (s) => {
  const m = String(s || '').match(new RegExp(HEALTH.source, 'gi'));
  return m ? [...new Set(m.map((x) => x.toLowerCase()))] : [];
};

// nome dell'allegato: tipo di documento e data, senza il nome del paziente (è già il destinatario)
const KIND_NAME = {
  diet: 'Piano alimentare',
  train: 'Scheda di allenamento',
  anam: 'Anamnesi',
  report: 'Relazione',
  altro: 'Documento',
};
export function attachNames(files) {
  const used = new Map();
  return files.map((f) => {
    const base = `${KIND_NAME[f.kind] || KIND_NAME.altro} ${String(f.d || '').slice(0, 10)}`.trim();
    const n = (used.get(base) || 0) + 1;
    used.set(base, n);
    return `${base}${n > 1 ? ` (${n})` : ''}.pdf`;
  });
}

// ---------- base64 ----------
export function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
}
const utf8b64 = (s) => b64(new TextEncoder().encode(s));
const wrap76 = (s) => s.replace(/.{1,76}/g, '$&\r\n');

// ---------- file .eml (RFC 5322 / MIME) ----------
// X-Unsent: 1 → Outlook classico (Windows) e Thunderbird (dalla versione 91) lo aprono come messaggio nuovo da inviare.
// Altri programmi (Mail del Mac, Outlook nuovo) possono aprirlo come messaggio ricevuto: lì si usa «Inoltra» o si allega il PDF a mano.
export function buildEml({ to, from, bcc, subject, text, files, date = new Date() }) {
  const boundary = '----=_Coach_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  const encWord = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${utf8b64(s)}?=`);
  const ascii = (s) =>
    s
      .normalize('NFD')
      .replace(/[^\x20-\x7e]/g, '')
      .replace(/["\\]/g, '');
  const lines = [
    'X-Unsent: 1',
    ...(from ? [`From: ${from}`] : []),
    `To: ${to}`,
    ...(bcc ? [`Bcc: ${bcc}`] : []),
    `Subject: ${encWord(subject)}`,
    `Date: ${date.toUTCString().replace('GMT', '+0000')}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    'Messaggio in formato MIME.',
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(utf8b64(String(text).replace(/\r?\n/g, '\r\n'))).trimEnd(),
  ];
  for (const f of files) {
    lines.push(
      `--${boundary}`,
      `Content-Type: application/pdf; name="${ascii(f.name)}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${ascii(f.name)}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      '',
      wrap76(b64(f.bytes)).trimEnd(),
    );
  }
  lines.push(`--${boundary}--`, '');
  return lines.join('\r\n');
}

// ---------- Gmail via connettore di claude.ai ----------
let mcpP = null;
// { m, gmail, fileArgs } se il programma gira dentro Claude con il permesso `mcp`; null altrimenti (fuori da Claude: si usa il .eml)
export function mailConnector() {
  if (mcpP) return mcpP;
  mcpP = (async () => {
    const c = typeof window !== 'undefined' ? window.claude : null;
    if (!c || typeof c.use !== 'function') return null;
    try {
      const m = await c.use('mcp');
      if (!m) return null;
      const l = await m.listTools().catch(() => null);
      const g = l && Array.isArray(l.servers) ? l.servers.find((s) => s.server === MAIL_SERVER) : null;
      return g ? { m, fileArgs: !!(l && l.fileArgs), auth: g.authStatus } : null;
    } catch (e) {
      return null;
    }
  })();
  return mcpP;
}
export const resetConnector = () => {
  mcpP = null;
};

const INLINE_MAX = 900 * 1024; // il connettore accetta al massimo 1 MiB di dati per chiamata (base64 compreso)
// prepara gli allegati: il più grande come file a parte (fino a 16 MB) se il visualizzatore lo permette, gli altri in base64
export function gmailAttachments(files, fileArgs) {
  const order = files.map((f, i) => i).sort((a, b) => files[b].bytes.length - files[a].bytes.length);
  const big = fileArgs ? order[0] : -1;
  let inline = 0;
  const att = files.map((f, i) => {
    if (i === big)
      return {
        filename: f.name,
        mimeType: 'application/pdf',
        content: { $file: { data: f.bytes, name: f.name, type: 'application/pdf' } },
      };
    const c = b64(f.bytes);
    inline += c.length;
    return { filename: f.name, mimeType: 'application/pdf', content: c };
  });
  if (inline > INLINE_MAX)
    throw Object.assign(
      new Error(
        'Allegati troppo grandi per un solo invio con Gmail: mandali uno per volta, oppure usa la bozza per il programma di posta.',
      ),
      { code: 'too_big' },
    );
  return att;
}

// mode: 'send' (invia subito) | 'draft' (bozza in Gmail). Restituisce { url } se Gmail dà il collegamento al messaggio.
export async function gmailSend(conn, mode, { to, bcc, subject, text, files }) {
  const input = { to: [to], subject, body: text, attachments: gmailAttachments(files, conn.fileArgs) };
  if (bcc && bcc !== to) input.bcc = [bcc];
  const r = await conn.m.callTool(MAIL_SERVER, mode === 'send' ? 'send_message' : 'create_draft', input, {
    cache: false,
  });
  const p = r && r.payload && typeof r.payload === 'object' ? r.payload : {};
  const url = typeof p.viewUrl === 'string' && /^https:\/\/mail\.google\.com\//.test(p.viewUrl) ? p.viewUrl : '';
  return { url };
}

// errore del connettore → frase per l'utente (codici della capability `mcp`)
export const errDetail = (e) => [e && e.code, e && e.server, e && e.message].filter(Boolean).join(' · ').slice(0, 400);
export function gmailError(e) {
  const c = e && e.code;
  if (c === 'too_big') return e.message;
  if (c === 'needs_reauth')
    return 'Gmail va ricollegato: in claude.ai apri Impostazioni → Connettori e ricollega Gmail, poi riprova.';
  if (c === 'server_not_connected' || c === 'server_not_found')
    return 'Gmail non è collegato: in claude.ai apri Impostazioni → Connettori e aggiungi Gmail, poi riprova.';
  if (c === 'selection_required')
    return 'Hai più account Gmail collegati: scegli quale usare quando Claude te lo chiede, poi riprova.';
  if (c === 'not_in_manifest' || c === 'approval_required' || c === 'consent_required')
    return 'Serve il tuo permesso: riprova e, quando Claude lo chiede, consenti al programma di usare Gmail.';
  if (c === 'blocked_by_policy') return 'La tua organizzazione non permette di usare Gmail da qui.';
  if (c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed')
    return 'Da questa vista Gmail non si può usare: apri il programma da claude.ai, oppure usa la bozza per il programma di posta.';
  if (c === 'tool_error') return 'Gmail ha rifiutato il messaggio: ' + String((e && e.message) || '').slice(0, 200);
  if (c === 'server_unavailable' || c === 'upstream_error' || c === 'cancelled')
    return 'Gmail non ha risposto in tempo: prima di riprovare controlla in Gmail (Inviati o Bozze) se il messaggio c’è già.';
  return 'Invio non riuscito: ' + String((e && e.message) || 'errore');
}
