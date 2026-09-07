import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setViewportSize({ width: 1440, height: 900 });

const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 80)));

await page.goto('http://localhost:5174/#/player/201939');
await page.waitForFunction(
  () => document.querySelector('.hi-stage-hero') !== null,
  { timeout: 30000 }
);
await sleep(1200);

// 1. Initial hero — full viewport, name fully visible, scroll cue bouncing
await page.screenshot({ path: 'screenshots/anim-01-hero.png' });
console.log('✓ 1. Hero (initial)');

// 2. Scroll 40 % into hero — photo drifting down, name starting to fade
await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 0.4, behavior: 'instant' }));
await sleep(300);
await page.screenshot({ path: 'screenshots/anim-02-midscroll.png' });
console.log('✓ 2. Mid-hero scroll — parallax + name fade starting');

// 3. Just past hero — stats entering from below, hero name gone
await page.evaluate(() => window.scrollTo({ top: window.innerHeight, behavior: 'instant' }));
await sleep(300);
await page.screenshot({ path: 'screenshots/anim-03-entering-stats.png' });
console.log('✓ 3. Stats entering from below');

// 4. Stats fully revealed
await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 1.3, behavior: 'instant' }));
await sleep(300);
await page.screenshot({ path: 'screenshots/anim-04-stats-full.png' });
console.log('✓ 4. Stats fully visible');

// 5. Deep scroll — stat cards exiting upward, bio entering
await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 2.0, behavior: 'instant' }));
await sleep(300);
await page.screenshot({ path: 'screenshots/anim-05-bio.png' });
console.log('✓ 5. Bio section visible, earlier cards fading out');

console.log('Errors:', errs.length ? errs.join(' | ') : 'none');
await browser.close();
