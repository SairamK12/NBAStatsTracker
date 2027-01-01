// Browser checks for the home page. Needs the backend and `npm run dev`.
// Usage: node test-home.mjs [base url]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:5173';
mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch();
let failed = 0;

async function run(name, viewport) {
  const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const check = (label, ok) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} [${name}] ${label}`);
    if (!ok) failed++;
  };
  const text = sel => page.locator(sel).allTextContents();
  try {
    const down = r => r.fulfill({ status: 502, json: { error: 'Test outage.' } });
    await page.route('**/api/home', down);
    await page.goto(BASE);
    await page.waitForSelector('[role=alert]');
    await page.waitForSelector('.hi-home-leaders ol');
    check('leaders still show when games fail', true);
    await page.unroute('**/api/home', down);
    const response = page.waitForResponse('**/api/home');
    await page.getByRole('button', { name: 'Try again' }).click();
    const { featured, upcoming } = await (await response).json();
    await page.waitForSelector('.hi-home-top');
    check('recovers after an outage', await page.locator('[role=alert]').count() === 0);

    check('four featured games', featured.length === 4 && await page.locator('.hi-home-card').count() === 3);
    check('top game names all four leaders', (await text('.hi-home-stars em')).join() === 'Points,Rebounds,Assists,Steals');
    const gap = g => Math.abs(g.home.score - g.away.score);
    check('top game is the closest featured', featured.every(g => gap(g) >= gap(featured[0])));
    let right = true;
    for (const g of featured) {
      const box = await (await page.request.get(`${BASE}/api/game/${g.game_id}/boxscore`)).json();
      const players = box.teams.flatMap(t => t.players);
      right &&= g.leaders.length === 4 && g.leaders.every(l => l.value === Math.max(...players.map(p => p[l.stat] || 0))
        && players.find(p => p.PLAYER_ID === l.id)[l.stat] === l.value);
      right &&= box.teams.every(t => t.totals.PTS === g[t.side].score);
    }
    check('leaders and scores match the box scores', right);
    const values = (await text('.hi-home-leaders li strong')).map(Number);
    check('four season lists of five', await page.locator('.hi-home-leaders li').count() === 20 && values.length === 16);
    // The Predict page loads the schedule separately, so the two should agree.
    const ahead = (await (await page.request.get(`${BASE}/api/predict/games`)).json()).upcoming;
    const listed = new Set(upcoming.map(g => g.game_id));
    const expected = ahead.filter(g => g.date === ahead[0].date);
    check(`upcoming games (${upcoming.length})`, expected.every(g => listed.has(g.id)) && await page.locator('.hi-home-next li').count() === upcoming.length);
    check('no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    const photos = page.locator('img.hi-home-photo');
    await page.waitForFunction(() => [...document.querySelectorAll('img.hi-home-photo')].every(i => i.complete && i.naturalWidth));
    check(`all ${await photos.count()} photos load`, await photos.count() === 8);
    await page.screenshot({ path: `screenshots/home-${name}.png`, fullPage: true });

    await page.getByRole('button', { name: /^Box score/ }).first().click();
    await page.getByText(featured[0].leaders[0].name).nth(1).waitFor();
    check('opens the box score', true);
    await page.goto(`${BASE}/#/players`);
    await page.reload();
    await page.locator('.hi-search-bar input').fill(featured[0].leaders[0].name);
    await page.locator('.hi-player-grid').getByText(featured[0].leaders[0].name.split(' ').at(-1)).first().waitFor();
    check('player search works on its own page', true);
    const fav = page.locator('.hi-pcard-fav').first();
    await fav.click();
    check('starring a card stays on the page', /#\/players$/.test(page.url())
      && await fav.getAttribute('aria-label') === 'Remove favourite');
    await page.locator('.hi-pcard').first().click();
    await page.waitForURL(/#\/player\/\d+/);
    check('a card opens the profile', true);
    await page.locator('.hi-brand').click();
    await page.locator('.hi-home-stars a').first().click();
    await page.waitForURL(/#\/player\/\d+/);
    check('a leader opens their profile', page.url().endsWith(`/player/${featured[0].leaders[0].id}`));
  } catch (e) {
    check(e.message.split('\n')[0], false);
    await page.screenshot({ path: `screenshots/home-${name}-failed.png` });
  }
  check(`no console errors ${errors.slice(0, 2).join(' | ').slice(0, 300)}`, errors.length === 0);
}

async function scrolling(name, viewport) {
  const page = await browser.newPage({ viewport });
  const check = (label, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} [motion-${name}] ${label}`); if (!ok) failed++; };
  const opacities = () => page.locator('[data-piece]').evaluateAll(els => els.map(e => +getComputedStyle(e).opacity));
  const counts = () => page.locator('.hi-home-stars strong, .hi-home-leaders section > div strong').allTextContents();
  await page.goto(BASE);
  await page.waitForSelector('.hi-home-leaders li');
  await page.waitForSelector('.hi-home-next li');
  await page.waitForTimeout(1500);
  const start = await opacities();
  check('the top game arrives by itself', start[0] === 1);
  check('pieces further down wait', start.at(-1) === 0);
  const glide = (by, times) => page.evaluate(([y, n]) => new Promise(done => {
    const go = () => { scrollBy(0, y); n-- > 1 ? requestAnimationFrame(go) : done(); };
    requestAnimationFrame(go);
  }), [by, times]);
  const top = await page.locator('.hi-home-leaders').evaluate(e => e.getBoundingClientRect().top);
  await glide((top - viewport.height * 0.72) / 30, 30);
  await page.waitForTimeout(60);
  await page.screenshot({ path: `screenshots/home-motion-${name}.png` });
  const frames = await page.evaluate(() => new Promise(done => {
    const t = performance.now(); let n = 0;
    const go = () => { scrollBy(0, 6); n++; performance.now() - t < 1000 ? requestAnimationFrame(go) : done(n); };
    requestAnimationFrame(go);
  }));
  check(`smooth while scrolling (${frames} frames a second)`, frames >= 40);
  await glide(150, 60);
  await page.waitForTimeout(1500);
  check('everything is in place at the bottom', (await opacities()).every(o => o === 1));
  await glide(-150, 60);
  await page.waitForTimeout(1500);
  check('pieces swing back out when scrolling up', (await opacities()).at(-1) === 0);
  const { featured } = await (await page.request.get(`${BASE}/api/home`)).json();
  check('numbers land on the right values', (await counts()).slice(0, 4).join() === featured[0].leaders.map(l => l.value).join());
  if (name === 'desktop') {
    const card = page.locator('.hi-home-card').first();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    const box = await card.boundingBox();
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.3, { steps: 4 });
    await page.waitForTimeout(500);
    check('cards lean toward the mouse', +(await card.evaluate(e => e.style.getPropertyValue('--x'))) > 0.5);
    await page.screenshot({ path: 'screenshots/home-tilt.png' });
  }
}

// The motion checks time each frame, so they run without the others competing.
await scrolling('desktop', { width: 1280, height: 800 });
await scrolling('phone', { width: 390, height: 844 });
await Promise.all([run('desktop', { width: 1280, height: 900 }), run('phone', { width: 390, height: 844 })]);
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
