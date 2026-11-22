import { launch } from './harness.mjs';
const h = await launch({ width: 1440, height: 1000 }); const { page } = h;
await page.click('[data-similar]'); await page.waitForTimeout(400);
await page.locator('[data-spread]').first().scrollIntoViewIfNeeded(); await h.shot('96-alts.png');
await h.close();
