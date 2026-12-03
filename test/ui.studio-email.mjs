// Invio dei PDF per email dalla cartella (studio/src/Invio.jsx, dist-studio/). Regole GDPR: senza indirizzo valido, verifica
// dell'indirizzo e consenso non si invia; parole sulla salute nel testo segnalate; i PDF partono cifrati (AES-256) con la
// password del paziente, che si mostra per mandarla a parte; registro degli invii nella cartella. Modi: bozza .eml (qualsiasi
// programma di posta), solo PDF protetti, Gmail (connettore di Claude simulato: invio, bozza, errore). Bozze dell'email scelte,
// scritte e salvate nella finestra di invio (non più nel Profilo). Persona inventata: «Rossi Mario».
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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
fs.mkdirSync(out, { recursive: true });

// un PDF vero, fatto da pdfmake come nel programma
const pm = (await import('pdfmake/build/pdfmake.js')).default;
const vfs = (await import('pdfmake/build/vfs_fonts.js')).default;
pm.vfs = (vfs.pdfMake || vfs).vfs || vfs.vfs || vfs;
const PDF = await new Promise((res) =>
  pm
    .createPdf({ content: ['Piano alimentare · Rossi Mario', 'Colazione: yogurt e frutta'] })
    .getBuffer((b) => res(Buffer.from(b))),
);

let fails = 0;
const ok = (c, msg) => {
  console.log((c ? 'OK   ' : 'FAIL ') + msg);
  if (!c) fails++;
};
const run = (cmd, args) => {
  try {
    return { out: execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString(), code: 0 };
  } catch (e) {
    return { out: String(e.stdout || ''), code: e.status || 1 };
  }
};
const checkPdf = (bytes, pass, tag) => {
  const f = path.join(out, `email-${tag}.pdf`);
  fs.writeFileSync(f, bytes);
  const noPw = run('pdftotext', [f, '-']).code !== 0;
  const t = run('pdftotext', ['-upw', pass, f, '-']).out;
  return noPw && /Rossi Mario/.test(t) && !/Rossi Mario/.test(Buffer.from(bytes).toString('latin1'));
};
const PAZ = [{ id: 'a', surname: 'Rossi', first: 'Mario', createdAt: 1700000000000, updatedAt: 1700000000000 }];
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
async function open(withClaude) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 1000 },
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    acceptDownloads: true,
  });
  await ctx.addInitScript(
    ({ paz, withClaude }) => {
      if (!localStorage.getItem('test.seeded')) {
        localStorage.setItem('test.seeded', '1');
        localStorage.setItem('studio.setup.v1', '1');
        localStorage.setItem(
          'studio.prac.v1',
          JSON.stringify({
            name: 'Dott. Prova',
            studio: 'Studio Test',
            mailTpl: {
              train: { subj: 'Scheda nuova per {nome}', body: 'Ciao {nome}, ecco la scheda. {professionista}' },
            },
          }),
        );
        for (const k of ['home', 'folder', 'lib']) localStorage.setItem('studio.tour.' + k, '1');
        localStorage.setItem('studio.patients.v1', JSON.stringify(paz));
      }
      if (withClaude) {
        // connettore Gmail simulato (capability `mcp`) e salvataggio file di Claude
        window.__calls = [];
        window.__fail = null;
        const mcp = {
          listTools: async () => ({
            servers: [{ server: 'Gmail', authStatus: 'unknown', tools: [] }],
            fileArgs: true, // anche se il visualizzatore accetta file a parte, i PDF vanno in base64 ($file accetta solo Word, Excel, PowerPoint)
          }),
          callTool: async (server, tool, input) => {
            window.__calls.push({ server, tool, input: JSON.parse(JSON.stringify(input)) });
            if (window.__fail) throw { code: window.__fail, message: 'simulato' };
            return { payload: { id: 'm1', viewUrl: 'https://mail.google.com/mail/#all/m1' } };
          },
        };
        window.claude = {
          use: async (n) =>
            n === 'mcp' ? mcp : n === 'downloads' ? { save: async () => ({ status: 'saved' }) } : null,
        };
      }
    },
    { paz: PAZ, withClaude },
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
  await page.goto(url);
  await page.click('[data-pid="a"]');
  await page
    .evaluate((b64) => {
      const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      return window.__studioHost.saveFile('DIETA - ROSSI MARIO.pdf', new Blob([b], { type: 'application/pdf' }));
    }, PDF.toString('base64'))
    .catch(() => {});
  await page.click('[data-tab="docs"]');
  await page.waitForSelector('[data-doc]');
  return { ctx, page, errors };
}

// ---------- fuori da Claude: bozza .eml e PDF protetti ----------
{
  const { ctx, page, errors } = await open(false);
  await page.click('[data-mail-open]');
  await page.waitForSelector('[data-mail]');
  ok(
    (await page.locator('[data-mail-nogmail]').isVisible()) && !(await page.locator('[data-mail-how="gmail"]').count()),
    'A. fuori da Claude: niente Gmail, lo spiega',
  );
  ok(
    (await page.locator('[data-mail-how="eml"]').isDisabled()) &&
      /la tua email \(mittente\).*email del paziente.*verifica.*consenso/.test(
        await page.locator('[data-mail-miss]').innerText(),
      ),
    'A2. senza la tua email, quella del paziente, verifica e consenso non si invia (e dice cosa manca)',
  );
  await page.fill('[data-mail-from]', 'dott.prova@esempio.it');
  await page.fill('[data-mail-to]', 'mario.rossi@esempio');
  await page.check('[data-mail-check]');
  await page.check('[data-mail-consent]');
  ok(await page.locator('[data-mail-how="eml"]').isDisabled(), 'A3. indirizzo non valido: ancora bloccato');
  await page.fill('[data-mail-to]', 'mario.rossi@esempio.it');
  ok(!(await page.locator('[data-mail-check]').isChecked()), 'A4. cambiando indirizzo la verifica va rifatta');
  await page.check('[data-mail-check]');
  ok(
    await page.locator('[data-mail-how="eml"]').isEnabled(),
    'A5. con indirizzo, verifica, consenso e PDF scelto si può inviare',
  );
  ok(
    /Documenti da Dott\. Prova/.test(await page.locator('[data-mail-subj]').inputValue()) &&
      /Gentile Mario/.test(await page.locator('[data-mail-body]').inputValue()),
    'B. oggetto e testo di serie con i nomi (bozza «Altri documenti»)',
  );
  await page.click('[data-mail-tpl="diet"]');
  ok(
    /Il tuo piano alimentare – Dott\. Prova/.test(await page.locator('[data-mail-subj]').inputValue()) &&
      /piano alimentare/.test(await page.locator('[data-mail-body]').inputValue()),
    'B1. bozza per le diete',
  );
  await page.click('[data-mail-tpl="train"]');
  ok(
    (await page.locator('[data-mail-subj]').inputValue()) === 'Scheda nuova per Mario' &&
      /Ciao Mario, ecco la scheda\. Dott\. Prova/.test(await page.locator('[data-mail-body]').inputValue()),
    'B1b. bozza per le schede scritta nel Profilo',
  );
  await page.click('[data-mail-tpl="altro"]');
  ok(!(await page.locator('[data-mail-warn]').count()), 'B2. testo di serie senza parole sulla salute');
  await page.fill('[data-mail-subj]', 'La tua dieta');
  ok(
    (await page.locator('[data-mail-warn]').isVisible()) &&
      /dieta/.test(await page.locator('[data-mail-warn]').innerText()),
    'B3. «dieta» nell’oggetto: avviso',
  );
  await page.fill('[data-mail-subj]', 'Documenti da Dott. Prova');
  // ---- bozze: si scelgono, si scrivono e si salvano qui (dal 3/12/2026 non più nel Profilo) ----
  const prac = () => page.evaluate(() => JSON.parse(window.__kv.getItem('studio.prac.v1')));
  await page.click('[data-mail-tpl="new"]');
  ok(
    (await page.locator('[data-mail-subj]').inputValue()) === '' &&
      /^Gentile Mario,/.test(await page.locator('[data-mail-body]').inputValue()),
    'B4. «Scrivi un messaggio nuovo»: oggetto vuoto, testo da completare',
  );
  await page.fill('[data-mail-subj]', 'Il controllo del mese');
  await page.fill('[data-mail-body]', 'Ciao Mario,\nin allegato il riepilogo del controllo.\nDott. Prova');
  await page.click('[data-mail-draft-new]');
  await page.fill('[data-mail-draft-name]', 'Controllo del mese');
  await page.click('[data-mail-draft-save]');
  const dr = ((await prac()).mailDrafts || [])[0] || {};
  ok(
    dr.name === 'Controllo del mese' &&
      dr.body === 'Ciao {nome},\nin allegato il riepilogo del controllo.\n{professionista}' &&
      !/Mario/.test(JSON.stringify((await prac()).mailDrafts)),
    'B5. bozza nuova salvata: il nome del paziente diventa {nome}, il tuo {professionista}',
  );
  ok(
    (await page.locator(`[data-mail-tpl="${dr.id}"].on`).count()) === 1,
    'B6. la bozza nuova compare fra le bozze ed è scelta',
  );
  await page.click('[data-mail-tpl="altro"]');
  await page.click(`[data-mail-tpl="${dr.id}"]`);
  ok(
    /^Ciao Mario,/.test(await page.locator('[data-mail-body]').inputValue()),
    'B7. riprendendola si riempie con il nome del paziente',
  );
  await page.click('[data-mail-tpl="diet"]');
  await page.fill('[data-mail-subj]', 'Nuovo piano per Mario');
  await page.click('[data-mail-draft-update]');
  ok(
    (await prac()).mailTpl.diet.subj === 'Nuovo piano per {nome}',
    'B8. «Salva nella bozza»: cambia la bozza di serie delle diete',
  );
  await page.click('[data-mail-draft-reset]');
  ok(
    /Il tuo piano alimentare/.test(await page.locator('[data-mail-subj]').inputValue()) &&
      !(await prac()).mailTpl.diet.subj,
    'B9. «Torna al testo di serie»',
  );
  await page.click(`[data-mail-tpl="${dr.id}"]`);
  await page.click('[data-mail-draft-del]');
  ok(
    !((await prac()).mailDrafts || []).length && !(await page.locator(`[data-mail-tpl="${dr.id}"]`).count()),
    'B10. bozza eliminata',
  );
  ok(!(await page.locator('[data-mail-copy]').isChecked()), 'B11. la copia nascosta a te parte spenta');
  await page.locator('[data-mail-copy]').check();
  await page.click('[data-mail-tpl="altro"]');
  const pass = (await page.locator('[data-mail-pass]').innerText()).trim();
  ok(/^[A-Za-z2-9]{5}-[A-Za-z2-9]{5}$/.test(pass), 'C. password del paziente proposta (' + pass + ')');
  const dl = page.waitForEvent('download');
  await page.click('[data-mail-how="eml"]');
  const d = await dl;
  const emlPath = path.join(out, 'email-bozza.eml');
  await d.saveAs(emlPath);
  const eml = fs.readFileSync(emlPath, 'latin1');
  ok(
    /\.eml$/.test(d.suggestedFilename()) &&
      /^X-Unsent: 1\r\n/.test(eml) &&
      /\r\nFrom: dott\.prova@esempio\.it\r\n/.test(eml) &&
      /\r\nTo: mario\.rossi@esempio\.it\r\n/.test(eml) &&
      /\r\nBcc: dott\.prova@esempio\.it\r\n/.test(eml),
    'D. bozza .eml (X-Unsent): da te, al paziente, copia nascosta a te',
  );
  ok(!/Rossi Mario|Colazione/.test(eml), 'D2. nel file .eml il contenuto del PDF non si legge');
  const m = /filename="([^"]+)"[^\r\n]*\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/.exec(eml);
  const att = m ? Buffer.from(m[2].replace(/\r\n/g, ''), 'base64') : Buffer.alloc(0);
  ok(
    m && /^Documento \d{4}-\d{2}-\d{2}\.pdf$/.test(m[1]),
    'D3. allegato con nome neutro, senza il nome del paziente (' + (m && m[1]) + ')',
  );
  ok(checkPdf(att, pass, 'eml'), 'D4. il PDF allegato è cifrato: senza password non si apre, con la password sì');
  const body = /Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/.exec(eml);
  ok(
    body && /Gentile Mario/.test(Buffer.from(body[1].replace(/\r\n/g, ''), 'base64').toString('utf8')),
    'D5. testo dell’email in UTF-8',
  );
  await page.waitForSelector('[data-mail-done="eml"]');
  ok(
    (await page.locator('[data-mail-done] [data-mail-pass]').innerText()).trim() === pass &&
      /altro canale/.test(await page.locator('[data-mail-done]').innerText()),
    'E. alla fine ricorda di mandare la password per un altro canale',
  );
  await page.click('[data-mail-close]');
  await page.waitForSelector('[data-mail-log]');
  ok(/per email il/.test(await page.locator('[data-doc]').innerText()), 'E2. nella lista il PDF risulta mandato');
  const rec = await page.evaluate(() => JSON.parse(window.__kv.getItem('studio.patients.v1'))[0]);
  ok(
    rec.anam &&
      rec.anam.email === 'mario.rossi@esempio.it' &&
      rec.anam.mailOk === today &&
      rec.anam.mailCheck === today,
    'F. indirizzo, consenso e verifica salvati nell’anamnesi con la data di oggi',
  );
  ok(
    (await page.evaluate(() => JSON.parse(window.__kv.getItem('studio.prac.v1')).mailFrom)) === 'dott.prova@esempio.it',
    'F1. la tua email si salva nel Profilo',
  );
  ok(
    rec.mail &&
      rec.mail.pass === pass &&
      rec.mail.log.length === 1 &&
      rec.mail.log[0].how === 'eml' &&
      rec.mail.log[0].to === 'mario.rossi@esempio.it',
    'F2. password e registro degli invii nella cartella',
  );
  ok(
    !(await page.evaluate(() =>
      ['sd.prot.v1', 'sd.foods.v1', 'schede.v1.protocols', 'studio.prac.v1'].some((k) =>
        /mario\.rossi/.test(window.__kv.getItem(k) || ''),
      ),
    )),
    'F3. l’indirizzo del paziente non finisce in libreria o profilo',
  );
  // seconda volta: tutto già pronto, stessa password; «Solo PDF protetti»
  await page.click('[data-mail-open]');
  await page.waitForSelector('[data-mail]');
  ok(
    (await page.locator('[data-mail-from]').inputValue()) === 'dott.prova@esempio.it' &&
      (await page.locator('[data-mail-to]').inputValue()) === 'mario.rossi@esempio.it' &&
      (await page.locator('[data-mail-check]').isChecked()) &&
      (await page.locator('[data-mail-consent]').isChecked()) &&
      (await page.locator('[data-mail-pass]').innerText()).trim() === pass,
    'G. la volta dopo indirizzo, verifica, consenso e password sono già lì',
  );
  const dl2 = page.waitForEvent('download');
  await page.click('[data-mail-how="pdf"]');
  const d2 = await dl2;
  const p2 = path.join(out, 'email-solo.pdf');
  await d2.saveAs(p2);
  ok(
    checkPdf(fs.readFileSync(p2), pass, 'solo'),
    'G2. «Solo PDF protetti»: il PDF salvato è cifrato con la stessa password',
  );
  await page.click('[data-mail-close]');
  await page.click('[data-tab="anam"]');
  await page.waitForSelector('[data-f="mailOk"]');
  ok(
    (await page.locator('[data-f="mailOk"]').inputValue()) === today &&
      (await page.locator('[data-f="mailCheck"]').inputValue()) === today,
    'H. nell’anamnesi (Consensi) si vedono le due date',
  );
  await page.screenshot({ path: path.join(out, 'studio-email-consensi.png') });
  // nel Profilo resta la tua email, senza bozze
  await page.click('[data-nav-menu]');
  await page.click('[data-go="profile"]');
  await page.waitForSelector('[data-prof="mail"]');
  ok(
    (await page.locator('[data-prof="mail"] [data-f="mailFrom"]').inputValue()) === 'dott.prova@esempio.it' &&
      !(await page.locator('[data-f="tpl-subj"], [data-f="tpl-body"], [data-tpl-tab]').count()) &&
      (await page.locator('[data-mail-drafts-hint]').isVisible()),
    'H2. nel Profilo la tua email c’è, le bozze no (si scelgono quando invii)',
  );
  ok(errors.length === 0, 'I. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();
}

// ---------- dentro Claude: Gmail simulato ----------
{
  const { ctx, page, errors } = await open(true);
  await page.click('[data-doc]');
  await page.click('[data-doc-mail]');
  await page.waitForSelector('[data-mail-how="gmail"]');
  ok(
    await page.locator('[data-mail-how="gmail-bozza"]').isVisible(),
    'J. dentro Claude con Gmail: «Invia con Gmail» e «Bozza in Gmail»',
  );
  await page.fill('[data-mail-from]', 'dott.prova@esempio.it');
  await page.fill('[data-mail-to]', 'mario.rossi@esempio.it');
  await page.check('[data-mail-check]');
  await page.check('[data-mail-consent]');
  await page.check('[data-mail-copy]'); // la copia nascosta a te si accende a mano
  await page.screenshot({ path: path.join(out, 'studio-email.png') });
  const pass = (await page.locator('[data-mail-pass]').innerText()).trim();
  await page.evaluate(() => {
    window.__fail = 'needs_reauth';
  });
  await page.click('[data-mail-how="gmail"]');
  await page.waitForSelector('[data-mail-err]');
  ok(
    /ricollega Gmail/.test(await page.locator('[data-mail-err]').innerText()) &&
      /needs_reauth/.test(await page.locator('[data-mail-det]').innerText()),
    'K. Gmail da ricollegare: lo dice (con il dettaglio tecnico) e non chiude',
  );
  ok(
    (await page.evaluate(() => JSON.parse(window.__kv.getItem('studio.patients.v1'))[0].mail.log.length)) === 0,
    'K2. invio fallito: niente nel registro',
  );
  await page.evaluate(() => {
    window.__fail = null;
  });
  await page.click('[data-mail-how="gmail"]');
  await page.waitForSelector('[data-mail-done="gmail"]');
  const calls = await page.evaluate(() => window.__calls);
  const c = calls[calls.length - 1];
  ok(
    c.server === 'Gmail' &&
      c.tool === 'send_message' &&
      c.input.to[0] === 'mario.rossi@esempio.it' &&
      c.input.bcc &&
      c.input.bcc[0] === 'dott.prova@esempio.it' &&
      /Gentile Mario/.test(c.input.body),
    'L. invio con Gmail: destinatario, copia nascosta a te e testo',
  );
  const a = c.input.attachments || [];
  ok(
    a.length === 1 &&
      a[0].mimeType === 'application/pdf' &&
      checkPdf(Buffer.from(a[0].content, 'base64'), pass, 'gmail'),
    'L2. a Gmail arriva solo il PDF cifrato',
  );
  ok(
    await page.locator('[data-mail-done] a[href^="https://mail.google.com/"]').isVisible(),
    'L3. collegamento al messaggio in Gmail',
  );
  await page.click('[data-mail-close]');
  await page.click('[data-mail-open]');
  await page.click('[data-mail-how="gmail-bozza"]');
  await page.waitForSelector('[data-mail-done="gmail-bozza"]');
  ok(
    (await page.evaluate(() => window.__calls.slice(-1)[0].tool)) === 'create_draft',
    'M. «Bozza in Gmail» crea una bozza',
  );
  await page.click('[data-mail-close]');
  const log = await page.evaluate(() =>
    JSON.parse(window.__kv.getItem('studio.patients.v1'))[0].mail.log.map((x) => x.how),
  );
  ok(
    log.join() === 'gmail,gmail-bozza' && /Inviata con Gmail/.test(await page.locator('[data-mail-log]').textContent()),
    'M2. registro: invio e bozza',
  );
  ok(errors.length === 0, 'N. nessun errore in console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();
}
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
