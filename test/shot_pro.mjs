import { launch, out } from './harness.mjs';
import path from 'node:path';
const h = await launch({ width: 1440, height: 900 });
const { page } = h;
try {
  await page.click('button:has-text("Ho capito")', { timeout: 1500 });
} catch {}
await page.waitForTimeout(300);
const sec = page
  .locator('[data-week-open]')
  .locator('xpath=ancestor::*[contains(@class,"sec") or contains(@class,"section")][1]');
await page.locator('[data-week-open]').scrollIntoViewIfNeeded();
await page.screenshot({ path: path.join(out, 'wk-pro.png') });
await h.close();
