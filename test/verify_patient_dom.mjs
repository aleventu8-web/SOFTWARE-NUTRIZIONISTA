import { launch } from './harness.mjs';
const h = await launch();
const { page } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 2000 });
} catch {}
const names = ['Mediterranea 1300', 'Bodybuilding 1', 'Chetogenica · fase 1', 'Endurance'];
for (const n of names) {
  await page.getByRole('button', { name: /Protocollo/ }).click();
  await page.locator('.menu-pop .menu-item', { hasText: n }).first().click();
  await page.waitForTimeout(250);
  await page.getByRole('tab', { name: 'Paziente' }).click();
  await page.waitForSelector('.paper');
  const r = await page.evaluate(() => {
    const el = document.querySelector('.paper');
    const html = el.innerHTML,
      txt = el.textContent;
    const hiddenEls = [...el.querySelectorAll('*')].filter((e) => getComputedStyle(e).display === 'none').length;
    return {
      htmlLen: html.length,
      kcalInHtml: (html.match(/kcal/gi) || []).length,
      macroNums: (txt.match(/\b[PGC]\s\d+[.,]?\d*\b/g) || []).length,
      hiddenEls,
      dataAttrs: (html.match(/data-(kcal|pro|fat|cho|nutri)[a-z-]*/gi) || []).length,
    };
  });
  console.log(n.padEnd(22), JSON.stringify(r));
  await page.getByRole('tab', { name: 'Professionista' }).click();
  await page.waitForSelector('.docmeta');
}
await h.close();
