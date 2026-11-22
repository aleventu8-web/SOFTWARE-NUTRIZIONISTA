import { launch, out } from './harness.mjs';
const h = await launch({ width: 1440, height: 1000 });
const { page } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
await page.evaluate(() => document.fonts.ready);
console.log(
  'font',
  await page.evaluate(
    () => getComputedStyle(document.body).fontFamily.slice(0, 30) + ' ' + document.fonts.check('13px Poppins'),
  ),
);
await h.shot('90-main.png');
await page.evaluate(() => window.scrollTo(0, 700));
await h.shot('91-main2.png');
console.log(h.errors);
await h.close();
