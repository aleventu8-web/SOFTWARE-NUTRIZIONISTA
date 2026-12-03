// Agenda degli appuntamenti (studio/src/Agenda.jsx e studio/src/agenda/, dist-studio/): menu e pulsante in alto, settimana con gli
// orari degli studi (anche letti dal promemoria scritto nel Profilo), nuovo appuntamento da un orario libero (paziente, tipo di
// visita, studio dall'anamnesi, primi orari liberi mai nel passato, conferma per WhatsApp), prossimo appuntamento nella cartella e
// nell'elenco, «Da fissare», spostare trascinando (e Annulla), stato «Fatto», PRIVACY delle copie (agenda con i pazienti, mai nella
// libreria). Google Calendar simulato (connettore di Claude): calendari abbinati agli studi, prenotazioni collegate ai pazienti,
// «Da collegare» e nuova cartella da una prenotazione, impegni in grigio, creazione nel calendario dello studio (niente note),
// spostamento, cancellazione, errore con «Sincronizza ora», spostamento fatto in Google. Fuori da Claude: senza ID client lo chiede;
// con l'ID client accesso con Google e API di Google Calendar (simulati: libreria di accesso e risposte dell'API). Persone inventate.
process.env.TZ = 'Europe/Rome';
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { root, out } from './paths.mjs';

const dist = path.join(root, 'dist-studio');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
};
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(dist, u === '/' ? 'index.html' : u);
  if (!p.startsWith(dist) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404);
    res.end('nf');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;

let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const pad = (v) => String(v).padStart(2, '0');
// giorno e ora relativi a oggi, nell'ora locale (come nel programma)
const D = (n, h = 0, m = 0) => {
  const x = new Date();
  x.setDate(x.getDate() + n);
  x.setHours(h, m, 0, 0);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};
const TODAY = D(0).slice(0, 10);
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, from: '08:00', to: '20:00' }));
const SEED = {
  prac: {
    name: 'Dott. Prova',
    title: 'Biologo Nutrizionista',
    studio: 'Studio Test',
    studios: [
      { id: 'st1', name: 'Studio Nord', addr: 'Via Prova 1', city: 'Milano', note: 'lun-sab 8-20, domenica 9-12' },
      { id: 'st2', name: 'Studio Lago', addr: 'Via Due 2', city: 'Como', hours: ALL_DAYS },
    ],
  },
  patients: [
    {
      id: 'p1',
      surname: 'Rossi',
      first: 'Mario',
      anam: { studio: 'Studio Nord', phone: '333 1234567', email: 'mario.rossi@esempio.it' },
      meas: { v: 1, rows: [{ id: 'm1', d: D(-70).slice(0, 10), v: { peso: 80 } }] },
    },
    {
      id: 'p2',
      surname: 'Verdi',
      first: 'Anna',
      anam: { studio: 'Studio Lago', phone: '3471112233' },
      meas: { v: 1, rows: [{ id: 'm2', d: D(-3).slice(0, 10), v: { peso: 60 } }] },
    },
    {
      id: 'p3',
      surname: 'Bianchi',
      first: 'Luca',
      anam: { studio: 'Studio Nord' },
      meas: { v: 1, rows: [{ id: 'm3', d: D(-40).slice(0, 10), v: { peso: 70 } }] },
    },
    { id: 'p4', surname: 'Neri', first: 'Sara', anam: {} },
  ].map((p) => ({ createdAt: 1, updatedAt: 1, ...p })),
};
// eventi di Google per il calendario simulato (ora locale, come li manda il connettore)
const GEV = {
  'nord@group.calendar.google.com': [
    {
      id: 'g1',
      summary: 'Bianchi Luca - Controllo',
      updated: '2026-11-01T10:00:00Z',
      start: { dateTime: D(1, 15) + ':00' },
      end: { dateTime: D(1, 15, 30) + ':00' },
      htmlLink: 'https://www.google.com/calendar/event?eid=g1',
    },
    {
      id: 'g2',
      summary: 'Prima visita (Giulia Gialli)',
      updated: '2026-11-02T10:00:00Z',
      start: { dateTime: D(1, 16) + ':00' },
      end: { dateTime: D(1, 17) + ':00' },
      attendees: [{ email: 'giulia@esempio.it' }],
    },
  ],
  'prova@gmail.com': [
    {
      id: 'g3',
      summary: 'Dentista',
      updated: '2026-11-02T10:00:00Z',
      start: { dateTime: D(1, 12) + ':00' },
      end: { dateTime: D(1, 12, 45) + ':00' },
    },
    {
      id: 'g4',
      summary: 'Consulenza',
      updated: '2026-11-02T10:00:00Z',
      start: { dateTime: D(2, 9) + ':00' },
      end: { dateTime: D(2, 9, 30) + ':00' },
      attendees: [{ email: 'marta.blu@esempio.it' }],
    },
  ],
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
async function open({ withClaude, seed = SEED, appts = [], routes }) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    acceptDownloads: true,
  });
  if (routes) await routes(ctx);
  await ctx.addInitScript(
    ({ seed, appts, withClaude, gev }) => {
      if (!localStorage.getItem('test.seeded')) {
        localStorage.setItem('test.seeded', '1');
        localStorage.setItem('studio.setup.v1', '1');
        localStorage.setItem('studio.prac.v1', JSON.stringify(seed.prac));
        for (const k of ['home', 'folder', 'lib', 'profile', 'agenda']) localStorage.setItem('studio.tour.' + k, '1');
        localStorage.setItem('studio.patients.v1', JSON.stringify(seed.patients));
        if (appts.length) localStorage.setItem('studio.agenda.v1', JSON.stringify({ appts }));
        localStorage.setItem('test.gev', JSON.stringify(gev));
      }
      if (!withClaude) return;
      // connettore Google Calendar simulato (capability `mcp`): eventi in localStorage, così restano fra un caricamento e l'altro
      window.__calls = [];
      window.__fail = null; // codice di errore per create/update/delete
      const store = () => JSON.parse(localStorage.getItem('test.gev'));
      const save = (s) => localStorage.setItem('test.gev', JSON.stringify(s));
      let n = 100;
      const mcp = {
        listTools: async () => ({
          servers: [
            { server: 'Google Calendar', authStatus: 'unknown', tools: [] },
            { server: 'Gmail', authStatus: 'unknown', tools: [] },
          ],
        }),
        invalidate: async () => {},
        callTool: async (server, tool, input) => {
          window.__calls.push({ server, tool, input: JSON.parse(JSON.stringify(input || {})) });
          const s = store();
          const cal = input && input.calendarId;
          if (tool === 'list_calendars')
            return {
              payload: {
                calendars: [
                  { id: 'prova@gmail.com', summary: 'prova@gmail.com' },
                  { id: 'nord@group.calendar.google.com', summary: 'Visite - Nord' },
                  { id: 'lago@group.calendar.google.com', summary: 'Visite Lago' },
                  { id: 'pay@group.calendar.google.com', summary: 'Pagamenti' },
                ],
              },
            };
          if (tool === 'list_events') {
            const a = input.startTime.slice(0, 16);
            const b = input.endTime.slice(0, 16);
            return {
              payload: {
                accessRole: 'owner',
                events: (s[cal] || []).filter(
                  (e) => e.start.dateTime.slice(0, 16) < b && e.end.dateTime.slice(0, 16) > a,
                ),
              },
            };
          }
          if (tool === 'get_event') {
            const e = (s[cal] || []).find((x) => x.id === input.eventId);
            if (!e) throw { code: 'tool_error', message: 'Not Found' };
            return { payload: e };
          }
          if (window.__fail && ['create_event', 'update_event', 'delete_event'].includes(tool))
            throw { code: window.__fail, message: 'simulato', retryable: true };
          if (tool === 'create_event') {
            const e = {
              id: 'new' + n++,
              summary: input.summary,
              description: input.description,
              location: input.location,
              updated: new Date().toISOString(),
              start: { dateTime: input.startTime },
              end: { dateTime: input.endTime },
              attendees: input.attendees,
              htmlLink: 'https://www.google.com/calendar/event?eid=x' + n,
            };
            (s[cal] = s[cal] || []).push(e);
            save(s);
            return { payload: e };
          }
          if (tool === 'update_event') {
            const e = (s[cal] || []).find((x) => x.id === input.eventId);
            if (!e) throw { code: 'tool_error', message: 'Not Found' };
            Object.assign(e, {
              summary: input.summary || e.summary,
              start: { dateTime: input.startTime },
              end: { dateTime: input.endTime },
              updated: new Date(Date.now() + 1000).toISOString(),
            });
            save(s);
            return { payload: e };
          }
          if (tool === 'delete_event') {
            s[cal] = (s[cal] || []).filter((x) => x.id !== input.eventId);
            save(s);
            return { payload: {} };
          }
          return { payload: {} };
        },
      };
      window.claude = {
        use: async (nm) =>
          nm === 'mcp' ? mcp : nm === 'downloads' ? { save: async () => ({ status: 'saved' }) } : null,
      };
    },
    { seed, appts, withClaude, gev: GEV },
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
  await page.goto(url);
  await page.waitForSelector('[data-page="home"]');
  return { ctx, page, errors };
}
// dati salvati dal programma (archivio src/kv.js: IndexedDB, letto in memoria)
const LS = (page, k) => page.evaluate((key) => JSON.parse(window.__kv.getItem(key) || 'null'), k);
const appts = async (page) => ((await LS(page, 'studio.agenda.v1')) || { appts: [] }).appts;
const calls = (page, tool) => page.evaluate((t) => window.__calls.filter((c) => !t || c.tool === t), tool);
// clic su un orario della settimana (colonna del giorno, ora)
async function clickSlot(page, day, hour) {
  const col = page.locator(`[data-day="${day}"]`);
  await col.scrollIntoViewIfNeeded();
  const first = await page.locator('.wk-times span').first().innerText();
  const h0 = Number(first.slice(0, 2));
  const box = await col.boundingBox();
  await page.mouse.click(box.x + 8, box.y + (hour - h0) * 48 + 6);
}

// ======================= senza Google (fuori da Claude) =======================
{
  const { ctx, page, errors } = await open({ withClaude: false });
  // A. menu e pulsante in alto
  await page.click('[data-nav-menu]');
  ok((await page.locator('.appmenu [data-go="agenda"]').count()) === 1, 'A1. «Agenda» nel menu');
  await page.keyboard.press('Escape');
  await page.click('[data-nav="agenda"]');
  await page.waitForSelector('[data-page="agenda"] [data-wk="week"]');
  ok(
    (await page.locator('[data-nav-menu] small').innerText()) === 'Agenda',
    'A2. dal pulsante «Agenda» in alto alla settimana',
  );
  const pl = await page.locator('[data-ag-places]').innerText();
  ok(
    /Studio Nord[\s\S]*lun 8–20[\s\S]*dom 9–12[\s\S]*dal promemoria/.test(pl) && /Studio Lago/.test(pl),
    'A3. orari degli studi, anche letti dal promemoria del Profilo («lun-sab 8-20, domenica 9-12»)',
  );
  ok((await page.locator('[data-day] .wk-open').count()) >= 7, 'A4. orari degli studi in trasparenza nella settimana');
  ok(
    (await page.locator('[data-gpill="none"] [data-ag-connect]').count()) === 1,
    'A5. fuori da Claude e senza ID client: «Collega Google Calendar»',
  );
  await page.click('[data-ag-connect]');
  await page.waitForSelector('[data-as-clientid]');
  ok(
    (await page.locator('[data-as-origin]').innerText()) === new URL(url).origin,
    'A6. le impostazioni chiedono l’ID client e mostrano l’indirizzo da autorizzare',
  );
  await page.click('[data-as-guide-google]');
  await page.waitForSelector('[data-guide-agenda]');
  const guida = await page.locator('[data-guide-agenda]').innerText();
  ok(
    /Google Calendar API/.test(guida) &&
      /calendar\.events/.test(guida) &&
      /Origini JavaScript autorizzate/.test(guida) &&
      /Personale/.test(guida),
    'A7. guida passo passo per l’ID client (API, ambiti, origini, pubblico)',
  );
  await page.keyboard.press('Escape');

  // B. nuovo appuntamento da un orario libero (domani alle 10, studio aperto tutti i giorni)
  const day1 = D(1).slice(0, 10);
  const wk = await page.locator(`[data-day="${day1}"]`).count();
  if (!wk) await page.click('[data-ag-next]');
  await clickSlot(page, day1, 10);
  await page.waitForSelector('[data-appt]');
  ok(
    (await page.locator('[data-appt-day]').inputValue()) === day1 &&
      (await page.locator('[data-appt-time]').inputValue()) === '10:00',
    'B1. clic su un orario libero: giorno e ora già scritti',
  );
  await page.fill('[data-appt-q]', 'ross');
  await page.click('[data-appt-pick="p1"]');
  ok(
    (await page.locator('[data-appt-type="ctrl"].on').count()) === 1,
    'B2. paziente con visite: «Visita di controllo» (30 minuti)',
  );
  ok((await page.locator('[data-appt-dur]').inputValue()) === '30', 'B3. durata dal tipo di visita');
  ok(
    (await page.locator('[data-appt-place].on').getAttribute('data-appt-place')) === 'st1',
    'B4. studio dall’anamnesi del paziente',
  );
  const slots = await page
    .locator('[data-appt-slot]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-appt-slot')));
  const nowS = D(0, new Date().getHours(), new Date().getMinutes());
  ok(slots.length > 0 && slots.every((s) => s >= nowS), 'B5. primi orari liberi, mai già passati');
  ok(
    !(await page.locator('[data-appt-gs]').count()) && (await page.locator('[data-appt-nog]').isVisible()),
    'B6. senza Google: niente spunta, lo dice',
  );
  await page.fill('[data-appt-note]', 'portare gli esami ZZ-NOTA');
  await page.click('[data-appt-save]');
  await page.waitForSelector('[data-appt-done]');
  const wa = await page.locator('[data-appt-wa]').getAttribute('href');
  ok(
    wa.startsWith('https://wa.me/393331234567?text=') &&
      /Ciao%20Mario/.test(wa) &&
      /visita%20di%20controllo/.test(wa) &&
      /Studio%20Nord/.test(wa),
    'B7. conferma pronta per WhatsApp al numero dell’anamnesi',
  );
  ok(!/ZZ-NOTA/.test(decodeURIComponent(wa)), 'B8. PRIVACY: la nota non va nel messaggio');
  await page.click('[data-appt-close]');
  let A = await appts(page);
  const a1 = A.find((x) => x.pid === 'p1');
  ok(
    a1 &&
      a1.start === day1 + 'T10:00' &&
      a1.end === day1 + 'T10:30' &&
      a1.place === 'st1' &&
      a1.type === 'ctrl' &&
      a1.note === 'portare gli esami ZZ-NOTA',
    'B9. appuntamento salvato (giorno, ora, durata, studio, tipo, nota)',
  );
  ok((await page.locator(`[data-ev="${a1.id}"]`).count()) === 1, 'B10. compare nella settimana');

  // C. spostare trascinando (un'ora più tardi) e Annulla
  const ev = page.locator(`[data-ev="${a1.id}"]`);
  const b = await ev.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + 6);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 30, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + 54, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  A = await appts(page);
  ok(A.find((x) => x.id === a1.id).start === day1 + 'T11:00', 'C1. trascinato: spostato alle 11:00 (stessa durata)');
  await page.click('.toast .link');
  await page.waitForTimeout(250);
  A = await appts(page);
  ok(A.find((x) => x.id === a1.id).start === day1 + 'T10:00', 'C2. «Annulla» lo rimette alle 10:00');

  // D. dettagli: stato «Fatto», promemoria
  await page.click(`[data-ev="${a1.id}"]`);
  await page.waitForSelector('[data-dp="appt"]');
  ok(
    /Rossi Mario/.test(await page.locator('[data-dp]').innerText()) &&
      (await page.locator('[data-dp-rem]').count()) === 1,
    'D1. clic: dettagli con promemoria WhatsApp',
  );
  await page.click('[data-dp-status="done"]');
  await page.waitForTimeout(150);
  A = await appts(page);
  ok(A.find((x) => x.id === a1.id).status === 'done', 'D2. segnato come fatto');
  await page.click(`[data-ev="${a1.id}"]`);
  await page.click('[data-dp-status="prog"]');
  await page.waitForTimeout(150);

  // E. «Da fissare»: Bianchi Luca (ultima visita 40 giorni fa, nessun appuntamento); Verdi Anna no (visita recente)
  const due = await page.locator('[data-ag-due]').innerText();
  ok(
    /Bianchi Luca/.test(due) && !/Verdi Anna/.test(due) && !/Rossi Mario/.test(due),
    'E1. «Da fissare»: chi ha l’ultima visita lontana e nessun appuntamento',
  );
  await page.click('[data-ag-fix="p3"]');
  await page.waitForSelector('[data-appt-who="p3"]');
  const firstSlot = await page.locator('[data-appt-slot]').first().getAttribute('data-appt-slot');
  ok(
    (await page.locator('[data-appt-type="ctrl"].on').count()) === 1 && firstSlot >= nowS,
    'E2. «Fissa»: paziente scelto, controllo, primo orario libero da adesso',
  );
  await page.keyboard.press('Escape');

  // F. cartella ed elenco: prossimo appuntamento, «Fissa appuntamento»
  await page.click('[data-nav-menu]');
  await page.click('[data-go="home"]');
  await page.waitForSelector('[data-pid="p1"] [data-next-badge]');
  ok(true, 'F1. nell’elenco dei pazienti la data del prossimo appuntamento');
  await page.click('[data-pid="p1"]');
  await page.waitForSelector('[data-folder-next]');
  ok(
    /Prossimo appuntamento/.test(await page.locator('[data-folder-next]').innerText()),
    'F2. nella cartella il prossimo appuntamento',
  );
  await page.click('[data-schedule]');
  await page.waitForSelector('[data-appt-who="p1"]');
  ok(true, 'F3. «Fissa appuntamento» dalla cartella apre la finestra con il paziente');
  await page.keyboard.press('Escape');

  // G. nuovo paziente da una prima visita
  await page.click('[data-nav="agenda"]');
  await page.click('[data-ag-new]');
  await page.fill('[data-appt-q]', 'Gialli Ugo');
  await page.click('[data-appt-new]');
  ok(
    (await page.locator('[data-appt-type="first"].on').count()) === 1 &&
      (await page.locator('[data-appt-dur]').inputValue()) === '60',
    'G1. nuovo paziente: «Prima visita» di 60 minuti',
  );
  await page.click('[data-appt-save]');
  await page.waitForSelector('[data-appt-done]');
  await page.click('[data-appt-close]');
  const reg = await LS(page, 'studio.patients.v1');
  const ugo = reg.find((p) => p.surname === 'Gialli' && p.first === 'Ugo');
  A = await appts(page);
  ok(
    ugo && A.some((x) => x.pid === ugo.id && x.type === 'first'),
    'G2. salvando si crea la cartella e l’appuntamento è suo',
  );

  // H. Profilo: «Usa questi orari» trasforma il promemoria in orari
  await page.click('[data-nav-menu]');
  await page.click('[data-go="profile"]');
  await page.click('[data-studio="st1"] [data-hours-use]');
  await page.waitForTimeout(700);
  const st1 = (await LS(page, 'studio.prac.v1')).studios.find((x) => x.id === 'st1');
  ok(
    st1.hours.length === 7 && st1.hours.some((h) => h.d === 0 && h.from === '09:00' && h.to === '12:00'),
    'H1. Profilo: il promemoria diventa orari (giorno per giorno)',
  );

  // I. PRIVACY: l'agenda va nella copia dei pazienti, mai in quella della libreria
  const scarica = async (clic) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), clic()]);
    const f = path.join(out, 'agenda-' + dl.suggestedFilename());
    await dl.saveAs(f);
    return f;
  };
  await page.click('[data-nav="dati"]');
  const lib = fs.readFileSync(await scarica(() => page.click('[data-save="library"]')), 'utf8');
  ok(!/studio\.agenda\.v1|Rossi|ZZ-NOTA/.test(lib), 'I1. PRIVACY: la copia della libreria non contiene l’agenda');
  await page.click('[data-save="data"]');
  await page.waitForSelector('[data-pw-plain]');
  const dat = JSON.parse(fs.readFileSync(await scarica(() => page.click('[data-pw-plain]')), 'utf8'));
  ok(
    dat.data && /ZZ-NOTA/.test(dat.data['studio.agenda.v1'] || ''),
    'I2. l’agenda sta nella copia dei pazienti (protetta da password, salvo scelta diversa)',
  );
  await page.screenshot({ path: path.join(out, 'agenda-senza-google.png') });
  ok(errors.length === 0, 'J. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();
}

// ======================= dentro Claude: Google Calendar simulato =======================
{
  const { ctx, page, errors } = await open({ withClaude: true });
  await page.click('[data-nav="agenda"]');
  await page.waitForSelector('[data-gpill="ready"]');
  await page.waitForFunction(() => window.__calls.filter((c) => c.tool === 'list_events').length >= 3);
  await page.waitForTimeout(400);
  const prac = await LS(page, 'studio.prac.v1');
  ok(
    prac.studios.find((s) => s.id === 'st1').cal === 'nord@group.calendar.google.com' &&
      prac.studios.find((s) => s.id === 'st2').cal === 'lago@group.calendar.google.com' &&
      prac.agenda.defCal === 'prova@gmail.com',
    'K1. calendari abbinati agli studi dal nome («Visite - Nord» → Studio Nord), il principale per gli altri appuntamenti',
  );
  const watchedCals = [...new Set((await calls(page, 'list_events')).map((c) => c.input.calendarId))].sort().join();
  ok(
    watchedCals === 'lago@group.calendar.google.com,nord@group.calendar.google.com,prova@gmail.com',
    'K2. legge solo i calendari degli studi e il principale («Pagamenti» no)',
  );
  let A = await appts(page);
  const bl = A.find((x) => x.pid === 'p3');
  ok(
    bl && bl.g && bl.g.id === 'g1' && bl.g.src === 'google' && bl.place === 'st1' && bl.type === 'ctrl',
    'K3. prenotazione di Google con cognome e nome di un paziente: diventa sua (studio dal calendario, tipo dal titolo)',
  );
  const day1 = D(1).slice(0, 10);
  if (!(await page.locator(`[data-day="${day1}"]`).count())) {
    await page.click('[data-ag-next]');
    await page.waitForTimeout(500);
  }
  ok(
    (await page.locator('[data-ev-kind="busy"]', { hasText: 'Dentista' }).count()) === 1,
    'K4. impegno personale del calendario principale: in grigio, non da collegare',
  );
  const tolink = await page.locator('[data-ag-tolink]').innerText();
  ok(
    /Giulia Gialli/.test(tolink) && /Consulenza/.test(tolink) && !/Dentista/.test(tolink),
    'K5. «Da collegare»: prenotazioni non riconosciute (studio, o con un invitato nel principale)',
  );
  await page.locator('[data-ag-tolink-row]', { hasText: 'Giulia' }).click();
  await page.waitForSelector('[data-dp="tolink"]');
  await page.click('[data-dp-newp]');
  await page.waitForTimeout(300);
  const reg = await LS(page, 'studio.patients.v1');
  const giu = reg.find((p) => /Giulia/.test(p.surname + p.first) && /Gialli/.test(p.surname + p.first));
  A = await appts(page);
  ok(
    giu && A.some((x) => x.pid === giu.id && x.g && x.g.id === 'g2' && x.type === 'first'),
    'K6. «Nuovo paziente» da una prenotazione: cartella creata e appuntamento collegato',
  );
  await page.locator('[data-ag-tolink-row]', { hasText: 'Consulenza' }).click();
  await page.fill('[data-dp-q]', 'verdi');
  await page.click('[data-dp-pick="p2"]');
  await page.waitForTimeout(200);
  A = await appts(page);
  ok(
    A.some((x) => x.pid === 'p2' && x.g && x.g.id === 'g4'),
    'K7. prenotazione collegata a mano a un paziente',
  );

  // L. nuovo appuntamento in Google, nel calendario dello studio (senza note)
  await page.click('[data-ag-new]');
  await page.fill('[data-appt-q]', 'rossi');
  await page.click('[data-appt-pick="p1"]');
  await page.waitForSelector('[data-appt-gs]');
  ok(
    await page.locator('[data-appt-gs]').isChecked(),
    'L1. con Google collegato: «Aggiungi a Google Calendar» già spuntato',
  );
  ok(/Visite - Nord/.test(await page.locator('.apd-g').innerText()), 'L2. va nel calendario dello studio del paziente');
  await page.fill('[data-appt-day]', D(3).slice(0, 10));
  await page.fill('[data-appt-time]', '11:00');
  await page.fill('[data-appt-note]', 'NOTA-PRIVATA-ZZ');
  await page.click('[data-appt-save]');
  await page.waitForSelector('[data-appt-synced]');
  const cr = (await calls(page, 'create_event')).pop();
  ok(
    cr &&
      cr.input.calendarId === 'nord@group.calendar.google.com' &&
      cr.input.summary === 'Rossi Mario – Visita di controllo' &&
      cr.input.startTime === D(3, 11) + ':00' &&
      cr.input.endTime === D(3, 11, 30) + ':00' &&
      cr.input.location === 'Studio Nord, Via Prova 1, Milano' &&
      cr.input.notificationLevel === 'NONE',
    'L3. evento creato: titolo, giorno, ora, luogo (nessuna email al paziente)',
  );
  ok(!/NOTA-PRIVATA-ZZ/.test(JSON.stringify(await calls(page))), 'L4. PRIVACY: la nota non va a Google');
  await page.click('[data-appt-close]');
  A = await appts(page);
  const mine = A.find((x) => x.pid === 'p1' && x.start === D(3, 11));
  ok(
    mine && mine.g && mine.g.id && !mine.g.pend && mine.g.cal === 'nord@group.calendar.google.com',
    'L5. appuntamento collegato all’evento di Google',
  );

  // M. spostato trascinando → aggiornato in Google
  if (!(await page.locator(`[data-ev="${mine.id}"]`).count())) {
    await page.click('[data-ag-next]');
    await page.waitForTimeout(400);
  }
  const ev = page.locator(`[data-ev="${mine.id}"]`);
  await ev.scrollIntoViewIfNeeded();
  const b = await ev.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + 6);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 30, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + 54, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() => window.__calls.some((c) => c.tool === 'update_event'));
  const up = (await calls(page, 'update_event')).pop();
  ok(
    up.input.eventId === mine.g.id && up.input.startTime === D(3, 12) + ':00',
    'M1. spostato di un’ora: aggiornato anche in Google Calendar',
  );

  // N. Google non risponde: resta da sincronizzare, poi «Sincronizza ora»
  await page.evaluate(() => {
    window.__fail = 'server_unavailable';
  });
  await page.click('[data-ag-new]');
  await page.fill('[data-appt-q]', 'neri');
  await page.click('[data-appt-pick="p4"]');
  await page.fill('[data-appt-day]', D(4).slice(0, 10));
  await page.fill('[data-appt-time]', '09:00');
  await page.click('[data-appt-place="st2"]');
  await page.click('[data-appt-save]');
  await page.waitForSelector('[data-appt-pending]');
  ok(
    /Controlla in Google Calendar prima di riprovare/.test(await page.locator('[data-appt-pending]').innerText()),
    'N1. Google non risponde: salvato qui, da sincronizzare (avvisa di controllare prima di riprovare)',
  );
  await page.click('[data-appt-close]');
  A = await appts(page);
  const sara = A.find((x) => x.pid === 'p4');
  ok(sara && sara.g && sara.g.pend === 'create', 'N2. modifica in sospeso');
  await page.waitForSelector('[data-ag-pending]');
  await page.evaluate(() => {
    window.__fail = null;
  });
  const before = (await calls(page, 'create_event')).length;
  await page.click('[data-ag-sync]');
  await page.waitForFunction((n) => window.__calls.filter((c) => c.tool === 'create_event').length > n, before);
  await page.waitForTimeout(200);
  A = await appts(page);
  ok(
    A.find((x) => x.pid === 'p4').g.id &&
      !A.find((x) => x.pid === 'p4').g.pend &&
      !(await page.locator('[data-ag-pending]').count()),
    'N3. «Sincronizza ora»: creato in Google (nel calendario di Studio Lago), niente più in sospeso',
  );

  // O. spostato in Google Calendar (anche dal telefono) → si sposta anche qui
  await page.evaluate(
    (t) => {
      const s = JSON.parse(localStorage.getItem('test.gev'));
      const e = s['nord@group.calendar.google.com'].find((x) => x.id === 'g1');
      e.start = { dateTime: t[0] + ':00' };
      e.end = { dateTime: t[1] + ':00' };
      e.updated = '2026-12-31T10:00:00Z';
      localStorage.setItem('test.gev', JSON.stringify(s));
    },
    [D(1, 17), D(1, 17, 30)],
  );
  await page.click('[data-ag-today]');
  if (!(await page.locator(`[data-day="${day1}"]`).count())) await page.click('[data-ag-next]');
  await page.waitForTimeout(300);
  await page.click('[data-ag-refresh]');
  await page.waitForTimeout(800);
  A = await appts(page);
  ok(A.find((x) => x.g && x.g.id === 'g1').start === D(1, 17), 'O1. spostato in Google: si sposta anche nell’agenda');

  // P. eliminato qui → tolto da Google
  await page.click('[data-nav-menu]');
  await page.click('[data-go="home"]');
  await page.click('[data-pid="p1"]');
  await page.click('[data-folder-next]');
  await page.waitForSelector('[data-appt-del]');
  await page.click('[data-appt-del]');
  await page.click('.modal .btn.danger-fill');
  await page.waitForFunction(() => window.__calls.some((c) => c.tool === 'delete_event'));
  const del = (await calls(page, 'delete_event')).pop();
  A = await appts(page);
  ok(
    del.input.eventId === mine.g.id &&
      del.input.calendarId === 'nord@group.calendar.google.com' &&
      !A.some((x) => x.id === mine.id),
    'P1. eliminato: tolto anche da Google Calendar',
  );
  await page.click('[data-nav="agenda"]');
  await page.waitForTimeout(800);
  A = await appts(page);
  ok(
    !A.some((x) => x.pid === 'p1' && x.g && x.g.id === mine.g.id),
    'P2. l’evento appena cancellato non torna come appuntamento (letture di Google ancora in memoria)',
  );
  ok(
    A.find((x) => x.g && x.g.id === 'g1').start === D(1, 17),
    'P3. una lettura vecchia non riporta indietro lo spostamento fatto in Google',
  );
  await page.screenshot({ path: path.join(out, 'agenda-google.png') });
  ok(errors.length === 0, 'Q. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();
}

// ======================= fuori da Claude con l'ID client: accesso con Google (simulato) =======================
{
  const CORS = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  };
  const gReq = [];
  let gisLoaded = 0;
  const routes = async (ctx) => {
    // libreria di accesso di Google simulata: dà subito un permesso di un'ora
    await ctx.route('https://accounts.google.com/gsi/client', (route) => {
      gisLoaded++;
      route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        body: `window.google = { accounts: { oauth2: {
          initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'tok-123', expires_in: 3599, scope: cfg.scope }), 20) }),
          hasGrantedAllScopes: () => true,
          revoke: (t, cb) => cb && cb({ successful: true }),
        } } };`,
      });
    });
    await ctx.route('https://www.googleapis.com/calendar/v3/**', (route) => {
      const req = route.request();
      const u = new URL(req.url());
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      gReq.push({
        method: req.method(),
        path: decodeURIComponent(u.pathname),
        q: Object.fromEntries(u.searchParams),
        auth: req.headers().authorization,
        body: req.postData(),
      });
      const json = (o, status = 200) =>
        route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(o) });
      if (u.pathname.endsWith('/users/me/calendarList'))
        return json({
          items: [
            { id: 'me@gmail.com', summary: 'me@gmail.com', primary: true, accessRole: 'owner' },
            { id: 'nord@group.calendar.google.com', summary: 'Visite - Nord', accessRole: 'owner' },
          ],
        });
      if (/\/events$/.test(u.pathname) && req.method() === 'GET') return json({ accessRole: 'owner', items: [] });
      if (/\/events$/.test(u.pathname) && req.method() === 'POST') {
        const b = JSON.parse(req.postData());
        return json({
          id: 'gx1',
          ...b,
          updated: new Date().toISOString(),
          htmlLink: 'https://www.google.com/calendar/event?eid=gx1',
        });
      }
      return json({ error: { message: 'non trovato' } }, 404);
    });
  };
  const seed = { ...SEED, prac: { ...SEED.prac, agenda: { clientId: '123-abc.apps.googleusercontent.com' } } };
  const { ctx, page, errors } = await open({ withClaude: false, seed, routes });
  await page.click('[data-nav="agenda"]');
  await page.waitForSelector('[data-gpill="signin"] [data-ag-signin]');
  ok(gisLoaded === 1, 'R1. con l’ID client: «Accedi con Google» (la libreria di accesso è già pronta)');
  await page.click('[data-ag-signin]');
  await page.waitForSelector('[data-gpill="ready"]');
  await page.waitForTimeout(400);
  const cl = gReq.find((r) => r.path.endsWith('/users/me/calendarList'));
  ok(
    cl && cl.auth === 'Bearer tok-123',
    'R2. dopo l’accesso legge i calendari con il permesso di Google (solo in memoria)',
  );
  ok(
    !(await page.evaluate(
      () =>
        Object.keys(localStorage).some((k) => /tok-123/.test(localStorage.getItem(k) || '')) ||
        window.__kv.keys().some((k) => /tok-123/.test(window.__kv.getItem(k) || '')),
    )),
    'R3. PRIVACY: il permesso di Google non resta salvato nel browser',
  );
  ok(
    (await LS(page, 'studio.prac.v1')).studios.find((x) => x.id === 'st1').cal === 'nord@group.calendar.google.com',
    'R4. anche qui i calendari si abbinano agli studi',
  );
  await page.click('[data-ag-new]');
  await page.fill('[data-appt-q]', 'rossi');
  await page.click('[data-appt-pick="p1"]');
  await page.fill('[data-appt-day]', D(2).slice(0, 10));
  await page.fill('[data-appt-time]', '10:00');
  await page.click('[data-appt-save]');
  await page.waitForSelector('[data-appt-synced]');
  const post = gReq.find((r) => r.method === 'POST');
  const body = post ? JSON.parse(post.body) : {};
  ok(
    post &&
      post.path === '/calendar/v3/calendars/nord@group.calendar.google.com/events' &&
      post.q.sendUpdates === 'none' &&
      body.summary === 'Rossi Mario – Visita di controllo' &&
      body.start.dateTime === D(2, 10) + ':00' &&
      body.start.timeZone === 'Europe/Rome' &&
      body.end.dateTime === D(2, 10, 30) + ':00',
    'R5. appuntamento creato con l’API di Google nel calendario dello studio (ora e fuso giusti)',
  );
  ok(
    (await appts(page)).some((x) => x.g && x.g.id === 'gx1'),
    'R6. collegato all’evento di Google',
  );
  ok(errors.length === 0, 'S. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();
}

await browser.close();
server.close();
process.exit(fails ? 1 : 0);
