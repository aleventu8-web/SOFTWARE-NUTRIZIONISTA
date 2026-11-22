import { launch } from './harness.mjs';
const h = await launch({ width: 1300, height: 900 }); const { page } = h;
await page.click('[data-home]');
await page.locator('[data-proto="med-1300"] button:has-text("Duplica")').click();
await page.fill('.modal input', 'Reflusso'); await page.click('.modal button:has-text("Crea e modifica")');
await page.waitForSelector('.proto-banner'); await h.shot('95-edit.png');
await page.click('.proto-banner button:has-text("Salva protocollo")'); await page.click('.proto-banner button:has-text("Chiudi")');
await page.waitForSelector('.pcard.mine'); await h.shot('94-home.png');
await h.close();
