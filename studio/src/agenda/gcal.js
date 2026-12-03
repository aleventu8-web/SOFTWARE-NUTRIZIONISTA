// Collegamento a Google Calendar per l'agenda. Due strade, con le stesse funzioni:
// - dentro Claude: il connettore «Google Calendar» di chi usa il programma (capability `mcp` dell'artifact; i token non passano
//   mai da qui: chiamate fatte da claude.ai con l'account di chi guarda la pagina);
// - fuori da Claude (programma su un sito proprio, versione da dare ad altri): accesso con Google nel browser (Google Identity
//   Services) con l'«ID client» creato nella Google Cloud Console (studio/src/agenda/Guida.jsx, docs/GUIDA-AGENDA.md).
//   Il token dura circa un'ora e resta solo in memoria: mai salvato.
// Senza collegamento l'agenda funziona lo stesso, sul dispositivo (e si esporta in .ics).
import { fromGoogle, isPrimaryId, toDate } from '../agenda.js';

export const GCAL_SERVER = 'Google Calendar'; // nome del connettore, come nel manifest dell'artifact
export const GCAL_TOOLS = [
  'list_calendars',
  'list_events',
  'get_event',
  'create_event',
  'update_event',
  'delete_event',
];
// fuori da Claude: vedere e modificare gli eventi dei calendari, vedere l'elenco dei calendari (niente altro)
export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
];
const API = 'https://www.googleapis.com/calendar/v3';
const GIS = 'https://accounts.google.com/gsi/client';
// ID client preimpostato da chi pubblica il programma sul proprio sito (node tools/build-studio.mjs con GCAL_CLIENT_ID=…)
export const PRESET_CLIENT_ID = typeof __GCAL_CLIENT_ID__ === 'string' ? __GCAL_CLIENT_ID__ : '';

const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome';
  } catch (e) {
    return 'Europe/Rome';
  }
};
const err = (code, message, extra) => Object.assign(new Error(message || code), { code }, extra || {});

// ---------------- quale strada ----------------
let mcpP = null;
function mcp() {
  if (mcpP) return mcpP;
  mcpP = (async () => {
    const c = typeof window !== 'undefined' ? window.claude : null;
    if (!c || typeof c.use !== 'function') return null;
    try {
      return (await c.use('mcp')) || null;
    } catch (e) {
      return null;
    }
  })();
  return mcpP;
}
export const inClaude = () =>
  typeof window !== 'undefined' && !!window.claude && typeof window.claude.use === 'function';
// { mode: 'claude' | 'google' | 'none', status }
//   claude: 'ready' | 'needs_reauth' | 'not_connected' | 'unavailable'
//   google: 'ready' (token valido) | 'signin' (serve «Accedi con Google»)
//   none:   'none' (fuori da Claude e senza ID client)
export async function backend(clientId) {
  if (inClaude()) {
    const m = await mcp();
    if (!m) return { mode: 'claude', status: 'unavailable' };
    const l = await m.listTools().catch(() => null);
    const s = l && Array.isArray(l.servers) ? l.servers.find((x) => x.server === GCAL_SERVER) : null;
    if (!s) return { mode: 'claude', status: 'not_connected' };
    return { mode: 'claude', status: s.authStatus === 'needs_reauth' ? 'needs_reauth' : 'ready' };
  }
  const id = clientId || PRESET_CLIENT_ID;
  if (!id) return { mode: 'none', status: 'none' };
  return { mode: 'google', status: signedIn() ? 'ready' : 'signin' };
}
export const resetBackend = () => {
  mcpP = null;
};

// ---------------- dentro Claude: connettore ----------------
async function call(tool, input, opt) {
  const m = await mcp();
  if (!m) throw err('not_granted', 'Connettore non disponibile in questa vista');
  const r = await m.callTool(GCAL_SERVER, tool, input, opt || { cache: false });
  return r && r.payload && typeof r.payload === 'object' ? r.payload : {};
}
const evOf = (p) => (p && p.event && typeof p.event === 'object' ? p.event : p);
const cIn = (input, extra) => {
  const o = {
    summary: input.summary,
    startTime: input.start + ':00',
    endTime: input.end + ':00',
    timeZone: tz(),
    notificationLevel: input.notify ? 'ALL' : 'NONE',
    ...extra,
  };
  if (input.location != null) o.location = input.location;
  if (input.description != null) o.description = input.description;
  return o;
};
const claude = {
  async listCalendars() {
    const out = [];
    let pageToken;
    for (let i = 0; i < 4; i++) {
      const p = await call('list_calendars', { pageSize: 250, ...(pageToken ? { pageToken } : {}) });
      (Array.isArray(p.calendars) ? p.calendars : []).forEach((c) => c && c.id && out.push(c));
      pageToken = p.nextPageToken;
      if (!pageToken) break;
    }
    return out.map((c) => ({
      id: String(c.id),
      name: String(c.summaryOverride || c.summary || c.id),
      primary: !!c.primary || isPrimaryId(c.id),
      role: c.accessRole || '',
    }));
  },
  async listEvents(cal, from, to, fresh) {
    const events = [];
    let role = '';
    let pageToken;
    let complete = true;
    for (let i = 0; ; i++) {
      if (i >= 6) {
        complete = false;
        break;
      }
      const p = await call(
        'list_events',
        {
          calendarId: cal,
          startTime: from + 'T00:00:00',
          endTime: to + 'T00:00:00',
          pageSize: 250,
          orderBy: 'startTime',
          timeZone: tz(),
          ...(pageToken ? { pageToken } : {}),
        },
        { cache: { staleTime: fresh ? 0 : 45000, gcTime: 600000, refresh: !!fresh } },
      );
      role = role || p.accessRole || '';
      (Array.isArray(p.events) ? p.events : Array.isArray(p.items) ? p.items : []).forEach((e) => {
        const ev = fromGoogle(e, cal);
        if (ev) events.push(ev);
      });
      pageToken = p.nextPageToken;
      if (!pageToken) break;
    }
    return { events, role, complete };
  },
  async getEvent(cal, id) {
    try {
      const p = evOf(await call('get_event', { calendarId: cal, eventId: id }));
      const ev = fromGoogle(p, cal);
      return ev && ev.status !== 'cancelled' ? ev : null;
    } catch (e) {
      if (e && e.code === 'tool_error' && /not.?found|404|410|deleted|eliminat/i.test(String(e.message || '')))
        return null;
      throw e;
    }
  },
  async create(cal, input) {
    const extra = { calendarId: cal, useDefaultReminders: true };
    if (input.attendees && input.attendees.length) extra.attendees = input.attendees.map((email) => ({ email }));
    if (input.meet) extra.addGoogleMeetUrl = true;
    return fromGoogle(evOf(await call('create_event', cIn(input, extra))), cal);
  },
  async update(cal, id, input, prev) {
    const extra = { calendarId: cal, eventId: id };
    const add = (input.attendees || []).filter((x) => !(prev && prev.attendees ? prev.attendees : []).includes(x));
    const rem = (prev && prev.attendees ? prev.attendees : []).filter((x) => !(input.attendees || []).includes(x));
    if (add.length) extra.addedAttendees = add.map((email) => ({ email }));
    if (rem.length) extra.removedAttendeeEmails = rem;
    if (input.meet) extra.addGoogleMeetUrl = true;
    return fromGoogle(evOf(await call('update_event', cIn(input, extra))), cal);
  },
  async remove(cal, id, notify) {
    try {
      await call('delete_event', { calendarId: cal, eventId: id, notificationLevel: notify ? 'ALL' : 'NONE' });
    } catch (e) {
      if (e && e.code === 'tool_error' && /not.?found|404|410|deleted/i.test(String(e.message || ''))) return true;
      throw e;
    }
    return true;
  },
  async invalidate() {
    const m = await mcp();
    if (m && typeof m.invalidate === 'function') await m.invalidate(GCAL_SERVER, 'list_events').catch(() => {});
  },
};

// ---------------- fuori da Claude: accesso con Google nel browser ----------------
let tok = null; // { access, exp }
let gisP = null;
export const signedIn = () => !!(tok && tok.exp > Date.now());
// carica la libreria di Google prima del clic su «Accedi con Google» (la finestra di accesso deve aprirsi subito dopo il clic)
export function loadGis() {
  if (typeof window === 'undefined') return Promise.reject(err('gis_load'));
  if (window.google && window.google.accounts && window.google.accounts.oauth2) return Promise.resolve();
  if (gisP) return gisP;
  gisP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = GIS;
    s.async = true;
    s.onload = () => res();
    s.onerror = () => {
      gisP = null;
      rej(err('gis_load', 'Non riesco a caricare l’accesso con Google'));
    };
    document.head.appendChild(s);
  });
  return gisP;
}
// da chiamare nel clic su «Accedi con Google»
export function googleSignIn(clientId) {
  return new Promise((res, rej) => {
    const o = window.google && window.google.accounts && window.google.accounts.oauth2;
    if (!o) {
      rej(err('gis_load', 'Accesso con Google non ancora pronto: riprova tra un secondo'));
      return;
    }
    const client = o.initTokenClient({
      client_id: clientId || PRESET_CLIENT_ID,
      scope: SCOPES.join(' '),
      callback: (r) => {
        if (!r || r.error) {
          rej(err('signin_failed', (r && (r.error_description || r.error)) || 'accesso negato'));
          return;
        }
        if (o.hasGrantedAllScopes && !o.hasGrantedAllScopes(r, ...SCOPES)) {
          rej(err('signin_failed', 'servono tutti e due i permessi sul calendario'));
          return;
        }
        tok = { access: r.access_token, exp: Date.now() + Math.max(60, Number(r.expires_in || 3600) - 60) * 1000 };
        res(true);
      },
      error_callback: (e) =>
        rej(
          err(e && e.type === 'popup_closed' ? 'cancelled' : 'signin_failed', (e && (e.message || e.type)) || 'errore'),
        ),
    });
    client.requestAccessToken({ prompt: '' });
  });
}
export function googleSignOut() {
  const o = typeof window !== 'undefined' && window.google && window.google.accounts && window.google.accounts.oauth2;
  if (tok && o && o.revoke) o.revoke(tok.access, () => {});
  tok = null;
}
async function gapi(method, path, query, body) {
  if (!signedIn()) throw err('needs_signin', 'Accesso a Google scaduto');
  const q = query ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')) : '';
  const r = await fetch(API + path + q, {
    method,
    headers: { Authorization: 'Bearer ' + tok.access, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) tok = null;
    const code =
      r.status === 401
        ? 'needs_signin'
        : r.status === 403
          ? 'forbidden'
          : r.status === 404 || r.status === 410
            ? 'not_found'
            : r.status === 429 || r.status >= 500
              ? 'server_unavailable'
              : 'tool_error';
    throw err(code, (j && j.error && j.error.message) || 'HTTP ' + r.status, { status: r.status });
  }
  return j;
}
const enc = encodeURIComponent;
const rfc = (day) => toDate(day + 'T00:00').toISOString();
const gBody = (input) => {
  const b = {
    summary: input.summary,
    start: { dateTime: input.start + ':00', timeZone: tz() },
    end: { dateTime: input.end + ':00', timeZone: tz() },
  };
  if (input.location != null) b.location = input.location;
  if (input.description != null) b.description = input.description;
  if (input.attendees) b.attendees = input.attendees.map((email) => ({ email }));
  if (input.meet)
    b.conferenceData = {
      createRequest: { requestId: 'sc' + Date.now().toString(36), conferenceSolutionKey: { type: 'hangoutsMeet' } },
    };
  return b;
};
const google = {
  async listCalendars() {
    const j = await gapi('GET', '/users/me/calendarList', { minAccessRole: 'reader', maxResults: 250 });
    return ((j && j.items) || []).map((c) => ({
      id: String(c.id),
      name: String(c.summaryOverride || c.summary || c.id),
      primary: !!c.primary,
      role: c.accessRole || '',
    }));
  },
  async listEvents(cal, from, to) {
    const events = [];
    let role = '';
    let pageToken;
    let complete = true;
    for (let i = 0; ; i++) {
      if (i >= 6) {
        complete = false;
        break;
      }
      const j = await gapi('GET', `/calendars/${enc(cal)}/events`, {
        timeMin: rfc(from),
        timeMax: rfc(to),
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: 250,
        pageToken,
      });
      role = role || (j && j.accessRole) || '';
      ((j && j.items) || []).forEach((e) => {
        const ev = fromGoogle(e, cal);
        if (ev) events.push(ev);
      });
      pageToken = j && j.nextPageToken;
      if (!pageToken) break;
    }
    return { events, role, complete };
  },
  async getEvent(cal, id) {
    try {
      const ev = fromGoogle(await gapi('GET', `/calendars/${enc(cal)}/events/${enc(id)}`), cal);
      return ev && ev.status !== 'cancelled' ? ev : null;
    } catch (e) {
      if (e && e.code === 'not_found') return null;
      throw e;
    }
  },
  async create(cal, input) {
    const j = await gapi(
      'POST',
      `/calendars/${enc(cal)}/events`,
      { conferenceDataVersion: input.meet ? 1 : null, sendUpdates: input.notify ? 'all' : 'none' },
      { ...gBody(input), reminders: { useDefault: true } },
    );
    return fromGoogle(j, cal);
  },
  async update(cal, id, input) {
    const j = await gapi(
      'PATCH',
      `/calendars/${enc(cal)}/events/${enc(id)}`,
      { conferenceDataVersion: input.meet ? 1 : null, sendUpdates: input.notify ? 'all' : 'none' },
      gBody(input),
    );
    return fromGoogle(j, cal);
  },
  async remove(cal, id, notify) {
    try {
      await gapi('DELETE', `/calendars/${enc(cal)}/events/${enc(id)}`, { sendUpdates: notify ? 'all' : 'none' });
    } catch (e) {
      if (e && e.code === 'not_found') return true;
      throw e;
    }
    return true;
  },
  async invalidate() {},
};

export const api = (mode) => (mode === 'claude' ? claude : google);

// ---------------- errori → frasi per l'utente ----------------
export const AUTH_CODES = [
  'needs_reauth',
  'server_not_connected',
  'server_not_found',
  'selection_required',
  'not_in_manifest',
  'approval_required',
  'consent_required',
  'blocked_by_policy',
  'not_granted',
  'capability_disabled',
  'capability_removed',
  'needs_signin',
  'signin_failed',
  'gis_load',
];
export const errDetail = (e) => [e && e.code, e && e.message].filter(Boolean).join(' · ').slice(0, 300);
export function gcalMessage(e) {
  const c = e && e.code;
  const msg = String((e && e.message) || '').slice(0, 200);
  if (c === 'needs_reauth')
    return 'Google Calendar va ricollegato: in claude.ai apri Impostazioni → Connettori e ricollega Google Calendar.';
  if (c === 'server_not_connected' || c === 'server_not_found')
    return 'Google Calendar non è collegato: in claude.ai apri Impostazioni → Connettori e aggiungi Google Calendar, poi premi «Collega».';
  if (c === 'selection_required')
    return 'Hai più account Google Calendar collegati: scegli quale usare quando Claude te lo chiede, poi premi «Collega».';
  if (c === 'not_in_manifest' || c === 'approval_required' || c === 'consent_required')
    return 'Serve il tuo permesso: premi «Collega» e, quando Claude lo chiede, consenti al programma di usare Google Calendar.';
  if (c === 'blocked_by_policy') return 'La tua organizzazione non permette di usare Google Calendar da qui.';
  if (c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed')
    return 'Da questa vista Google Calendar non si può usare: apri il programma da claude.ai.';
  if (c === 'needs_signin') return 'Accedi con Google per collegare il calendario (l’accesso dura circa un’ora).';
  if (c === 'signin_failed')
    return `Accesso con Google non riuscito (${msg}). Controlla l’ID client e le «Origini JavaScript autorizzate»: trovi tutto nella guida.`;
  if (c === 'gis_load')
    return 'Non riesco a caricare l’accesso con Google: controlla la connessione (e che il sito permetta accounts.google.com).';
  if (c === 'forbidden') return 'Google non permette questa modifica su questo calendario (forse puoi solo leggerlo).';
  if (c === 'cancelled') return 'Operazione annullata.';
  if (c === 'server_unavailable' || c === 'upstream_error' || c === 'rate_limited')
    return 'Google Calendar non ha risposto: riprova tra poco.';
  if (c === 'tool_error') return 'Google Calendar ha rifiutato la richiesta: ' + msg;
  return 'Google Calendar: ' + (msg || 'errore');
}
