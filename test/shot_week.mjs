import { launch, out } from './harness.mjs';
import path from 'node:path';
const h = await launch({ width: 1440, height: 980 });
const { page } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
const settle = async () => {
  await page.waitForFunction(
    () => !document.querySelector('.wk-wrap.busy') && !document.querySelector('[data-week-create][disabled]'),
  );
  await page.waitForTimeout(150);
};
await page.click('[data-tab-week]');
await page.waitForSelector('[data-week-create]');
await page.screenshot({ path: path.join(out, 'wk-empty.png') });
await page.click('[data-week-create]');
await page.waitForSelector('[data-week-grid]');
await settle();
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: path.join(out, 'wk-grid.png') });
await page.click(
  '[data-cell^="' +
    (await page.evaluate(
      () =>
        document.querySelectorAll('[data-week-grid] tbody tr')[3].querySelector('[data-regen-slot]').dataset.regenSlot,
    )) +
    ':1"]',
);
await page.waitForSelector('.modal');
await page.click('.wk-ln:has([data-line-swap]) [data-line-swap]');
await page.waitForSelector('.menu-pop');
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'wk-modal.png') });
await page.keyboard.press('Escape');
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
await page.setViewportSize({ width: 1100, height: 900 });
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'wk-narrow.png') });
await page.emulateMedia({ colorScheme: 'dark' });
await page.setViewportSize({ width: 1440, height: 980 });
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, 'wk-dark.png') });
await page.click('[data-cell]');
await page.waitForSelector('.modal');
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'wk-dark-modal.png') });
await h.close();
