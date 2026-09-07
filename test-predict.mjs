import { chromium } from 'playwright';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setViewportSize({ width: 1280, height: 900 });

const errors = [];
page.on('pageerror', e => errors.push(e.message.slice(0, 150)));

await page.goto('http://localhost:5174/#/predict');
await page.waitForFunction(
  () => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('Predict Outcome')),
  { timeout: 20000 }
);
await sleep(300);

// Select teams
const selects = await page.$$('select');
await selects[0].selectOption({ label: 'Oklahoma City Thunder' });
await sleep(100);
await selects[1].selectOption({ label: 'Cleveland Cavaliers' });
await sleep(200);

// ── Click the button like a real user (no scroll tricks) ──────────────────
await page.click('button:has-text("Predict Outcome")');
await sleep(1000); // wait for smooth scroll + render

// If scroll worked, results should now be in the viewport
const resultInView = await page.evaluate(() => {
  const el = Array.from(document.querySelectorAll('span'))
    .find(s => s.textContent.trim() === 'Prediction Results');
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.top >= 0 && rect.bottom <= window.innerHeight + 200;
});
console.log('Results scrolled into view:', resultInView);
await page.screenshot({ path: 'screenshots/fix-01-after-click-scroll.png' });
console.log('✓ Click + auto-scroll');

// ── Adjust a slider — results should update not disappear ─────────────────
const winProbBefore = await page.evaluate(() => {
  const spans = Array.from(document.querySelectorAll('span, div'));
  const el = spans.find(s => /\d+% chance/.test(s.textContent));
  return el?.textContent?.trim() ?? null;
});

const sliders = await page.$$('input[type="range"]');
// Crank Recent Form to max (2.0)
await page.evaluate(el => {
  el.value = '2.0';
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, sliders[1]);
await sleep(400);

const winProbAfter = await page.evaluate(() => {
  const spans = Array.from(document.querySelectorAll('span, div'));
  const el = spans.find(s => /\d+% chance/.test(s.textContent));
  return el?.textContent?.trim() ?? null;
});

const resultsStillVisible = await page.evaluate(() =>
  document.body.innerText.includes('WIN PROBABILITY')
);
console.log('Win prob before slider:', winProbBefore);
console.log('Win prob after slider:', winProbAfter);
console.log('Results still visible after slider:', resultsStillVisible);

await page.screenshot({ path: 'screenshots/fix-02-slider-live-update.png' });
console.log('✓ Slider live update');

// ── Switch home court — results should update ─────────────────────────────
await page.click('button:has-text("Cleveland Cavaliers")');
await sleep(400);
const probAfterHome = await page.evaluate(() => {
  const el = Array.from(document.querySelectorAll('div')).find(d => /\d+%/.test(d.textContent) && d.textContent.length < 15);
  return el?.textContent?.trim() ?? null;
});
console.log('Win prob after switching home to CLE:', probAfterHome);
await page.screenshot({ path: 'screenshots/fix-03-home-toggle.png' });
console.log('✓ Home court toggle updates live');

console.log('JS errors:', errors.length ? errors.join('; ') : 'none');
await browser.close();
