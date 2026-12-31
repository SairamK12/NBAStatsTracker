// Browser checks for the Predict page. Needs the backend and `npm run dev`.
// Usage: node test-predict.mjs [base url]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:5173';
mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch();
const failures = [];

async function scenario(name, viewport, run) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(40000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const check = (label, ok) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} [${name}] ${label}`);
    if (!ok) failures.push(`${name}: ${label}`);
  };
  const fits = async label => check(`${label}: no sideways scroll`, await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1));
  try {
    await run(page, check, fits);
  } catch (e) {
    check(e.message.split('\n')[0], false);
    await page.screenshot({ path: `screenshots/predict-${name}-failed.png` });
  }
  check(`no console errors ${errors.slice(0, 2).join(' | ').slice(0, 300)}`, errors.length === 0);
  await context.close();
}

const odds = page => page.locator('.hi-cand').evaluateAll(rows => rows.map(r =>
  `${r.querySelector('.hi-cand-main p :is(a,b)').textContent} ${r.querySelector('strong').textContent}`));

const awards = async (page, check, fits) => {
  const name = page.viewportSize().width < 600 ? 'phone' : 'desktop';
  await page.goto(`${BASE}/#/predict`);
  await page.waitForSelector('.hi-award-card');
  check('eight awards', await page.locator('.hi-award-card').count() === 8);
  await fits('awards');
  await page.screenshot({ path: `screenshots/predict-awards-${name}.png`, fullPage: true });

  const cardPicks = page.locator('.hi-award-card');
  for (let i = 0; i < 8; i++) await cardPicks.nth(i).locator('.hi-btn').first().click();
  check('all eight can be picked from the main screen',
    (await page.locator('.hi-ballot').textContent()).includes('8 of 8'));
  await page.screenshot({ path: `screenshots/predict-picked-${name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Clear all' }).click();

  await page.locator('.hi-award-card .hi-link').first().click();
  for (const label of ['Most Valuable Player', 'Defensive Player', 'Offensive Player', 'Rookie',
    'Sixth Man', 'Most Improved', 'Coach', 'Finals MVP']) {
    await page.locator('.hi-pills button', { hasText: label }).click();
    await page.waitForFunction(l => document.querySelector('.hi-section-title').textContent.includes(l), label);
    check(`${label}: ten candidates`, await page.locator('.hi-cand').count() === 10);
    if (label !== 'Offensive Player') await page.waitForSelector('.hi-history tbody tr');
  }

  await page.locator('.hi-pills button', { hasText: 'Most Valuable' }).click();
  await page.waitForSelector('.hi-history tbody tr');
  await fits('award detail');
  await page.screenshot({ path: `screenshots/predict-mvp-${name}.png`, fullPage: true });

  const before = await odds(page);
  await page.locator('.hi-adjust summary').click();
  await page.locator('.hi-slider', { hasText: 'Team wins' }).locator('input').fill('0');
  check('slider changes the odds', (await odds(page)).join() !== before.join());
  await page.getByRole('button', { name: 'Reset' }).click();
  check('reset restores the odds', (await odds(page)).join() === before.join());

  await page.locator('.hi-cand .hi-btn').nth(1).click();
  const mine = await page.locator('.hi-cand.picked .hi-cand-main p :is(a,b)').textContent();
  await page.reload();
  await page.waitForSelector('.hi-cand.picked');
  check('pick survives a reload',
    await page.locator('.hi-cand.picked .hi-cand-main p :is(a,b)').textContent() === mine);

  await page.locator('.hi-pick-search input').fill('curry');
  await page.locator('.hi-pick-search li button', { hasText: 'Stephen Curry' }).click();
  await page.getByRole('button', { name: '← All awards' }).click();
  check('searched pick replaces the first one on the ballot',
    (await page.locator('.hi-ballot').textContent()).includes('Stephen Curry')
    && (await page.locator('.hi-ballot').textContent()).includes('1 of 8'));
  check('searched pick also shows on its card', await page.locator('.hi-award-card li.picked').count() === 1);
  await page.getByRole('button', { name: 'Clear all' }).click();
  check('ballot clears', (await page.locator('.hi-ballot').textContent()).includes('0 of 8'));
};

const games = async (page, check, fits) => {
  const name = page.viewportSize().width < 600 ? 'phone' : 'desktop';
  await page.goto(`${BASE}/#/predict?tab=games`);
  await page.waitForSelector('.hi-title-odds tbody tr');
  check('title odds listed', await page.locator('.hi-title-odds tbody tr').count() === 10);
  if (await page.locator('.hi-game').count()) {
    const card = await page.locator('.hi-game').first().locator('strong').allTextContents();
    await page.locator('.hi-game').first().click();
    await page.waitForSelector('.hi-winbar');
    check('game card and detail agree',
      (await page.locator('.hi-winbar strong').allTextContents()).join() === card.join());
  } else console.log('--   no upcoming games to open');

  const [a, b] = [page.locator('.hi-field select').nth(0), page.locator('.hi-field select').nth(1)];
  await a.selectOption('');
  await b.selectOption('BOS');
  await a.selectOption('OKC');
  const chance = () => page.locator('.hi-winbar strong').first().textContent().then(t => parseInt(t.replace(/\D/g, ''), 10));
  const single = await chance();
  check('result shows without a button', single > 0);
  await page.getByRole('button', { name: 'BOS', exact: true }).click();
  check('home court matters', await chance() < single);
  await page.getByRole('button', { name: 'OKC', exact: true }).click();

  if (!await page.locator('.hi-squads').isVisible()) await page.locator('.hi-adjust summary').first().click();
  await page.locator('.hi-squads > div').first().locator('input:checked').first().click();
  check('sitting a player lowers the chance', await chance() < single);
  await page.getByRole('button', { name: 'Back to the injury report' }).click();
  check('injury report restores it', await chance() === single);
  await page.screenshot({ path: `screenshots/predict-game-${name}.png`, fullPage: true });

  await page.getByRole('button', { name: 'Best of 7' }).click();
  check('series lengths shown', await page.locator('.hi-series tbody td').count() === 10);
  await page.getByText('Advanced: change what counts').click();
  await page.locator('.hi-slider', { hasText: 'Defense' }).locator('input').fill('2');
  check('advanced slider works', (await page.locator('.hi-slider', { hasText: 'Defense' }).textContent()).includes('200%'));
  check('both charts drawn', await page.locator('.hi-charts svg.recharts-surface').count() >= 2);
  await fits('games');
};

const playoffs = async (page, check, fits) => {
  const small = page.viewportSize().width < 600;
  const name = small ? 'phone' : 'desktop';
  await page.goto(`${BASE}/#/predict?tab=games`);
  const sim = page.locator('.hi-po');
  await sim.waitFor();
  const series = id => sim.locator(`[data-series="${id}"]`);
  const played = () => sim.locator('.hi-po-series.played').count();
  const press = text => sim.locator('.hi-po-bar').getByRole('button', { name: text, exact: true }).click();
  const show = async v => { if (small) await sim.locator('.hi-po-views').getByRole('button', { name: v }).click(); };

  check('separate East and West brackets', await sim.locator('.hi-po-conf.east .hi-po-series').count() === 10
    && await sim.locator('.hi-po-conf.west .hi-po-series').count() === 10);

  await series('East-r1').getByRole('button', { name: /Sim game/ }).click();
  await series('East-r1').locator('summary').click();
  check('sim one game', await series('East-r1').locator('li').count() === 1 && await played() === 0);
  await series('East-r1').getByRole('button', { name: /Sim series/ }).click();
  const n = await series('East-r1').locator('li').count();
  check('sim one series', n >= 4 && n <= 7 && await played() === 1);
  await show('West');
  check('West is untouched', await sim.locator('.hi-po-conf.west .played').count() === 0);
  await page.reload();
  await sim.waitFor();
  check('progress survives a reload', await played() === 1);

  await press('Sim round');
  check('sim round finishes the play-in', await sim.locator('.r0 .played').count() === 6);
  check('first round is set', await sim.locator('.r1 .tbd').count() === 0);
  await press('Sim next games');
  check('sim next games plays one in each open series',
    await sim.locator('.r1 .hi-po-series:not(.played) li').count() === 7);
  await fits('mid-playoffs');
  await sim.screenshot({ path: `screenshots/predict-playoffs-mid-${name}.png` });
  await press('Sim round');
  check('sim round finishes the first round', await sim.locator('.r1 .played').count() === 8);
  await press('Sim playoffs');
  check('sim playoffs finishes everything', await played() === 21);
  const champ = await sim.locator('.hi-po-champ b').textContent();
  check(`champion matches the Finals winner (${champ})`,
    await series('finals').locator('.won b').getAttribute('title') === champ);
  await series('finals').locator('summary').click();
  await fits('finished playoffs');
  await sim.screenshot({ path: `screenshots/predict-playoffs-${name}.png` });
  await press('Sim again');
  check('runs again', await played() === 21);
  await press('Start over');
  check('starts over', await played() === 0);
  await page.waitForSelector('.hi-title-odds tbody tr');
  await page.getByRole('button', { name: 'Show all 30 teams' }).click();
  check('title odds still cover all 30 teams', await page.locator('.hi-title-odds tbody tr').count() === 30);
};

const failure = async (page, check) => {
  await page.route('**/api/predict/**', r => r.fulfill({ status: 502, json: { error: 'Test outage.' } }));
  await page.goto(`${BASE}/#/predict`);
  await page.waitForSelector('[role=alert]');
  await page.unroute('**/api/predict/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.waitForSelector('.hi-award-card');
  check('recovers after an outage', true);
};

const wide = { width: 1280, height: 900 };
const phone = { width: 390, height: 844 };
await Promise.all([
  scenario('awards', wide, awards), scenario('awards-phone', phone, awards),
  scenario('games', wide, games), scenario('games-phone', phone, games),
  scenario('playoffs', wide, playoffs), scenario('playoffs-phone', phone, playoffs),
  scenario('outage', wide, failure),
]);
await browser.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nAll passed');
process.exit(failures.length ? 1 : 0);
