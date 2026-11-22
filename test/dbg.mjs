import { launch } from './harness.mjs';
const h = await launch({ width: 1440, height: 1000 });
const r = await h.page.evaluate(() =>
  [...document.querySelectorAll('.b-text')]
    .slice(0, 3)
    .map((b) => ({
      h: b.offsetHeight,
      head: b.querySelector('.block-head').offsetHeight,
      ta: [...b.querySelectorAll('textarea')].map((t) => [
        t.offsetHeight,
        t.scrollHeight,
        t.className,
        t.value.slice(0, 20),
      ]),
    })),
);
console.log(JSON.stringify(r));
await h.close();
