// Browser checks for the Players and Schedule pages. Needs the backend and `npm run dev`.
// Usage: node test-browse.mjs [base url]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:5173';
mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch();
let failed = 0;

async function run(name, options, steps) {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const check = (label, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} [${name}] ${label}`); if (!ok) failed++; };
  const fits = async () => check('no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const api = async path => (await page.request.get(`${BASE}/api/${path}`)).json();
  try {
    await steps(page, check, fits, api);
  } catch (e) {
    check(e.message.split('\n')[0], false);
    await page.screenshot({ path: `screenshots/${name}-failed.png` });
  }
  check(`no console errors ${errors.slice(0, 2).join(' | ').slice(0, 300)}`, errors.length === 0);
}

const players = touch => async (page, check, fits, api) => {
  await page.goto(`${BASE}/#/players`);
  await page.locator('.hi-pcard-season').first().waitFor({ state: 'attached' });
  const { top, seasons } = await api('players/season');
  const cards = page.locator('.hi-pcard');
  check('20 top players', top.length === 20 && await cards.count() === 20);
  const card = cards.first();
  const panel = card.locator('.hi-pcard-season');
  const shown = () => panel.evaluate(e => getComputedStyle(e).opacity === '1');
  check('names match the ranking', (await page.locator('.hi-pcard-name').allTextContents()).join() === top.map(p => p.name).join());
  const season = seasons[top[0].id];
  check('season stats are on the card', (await panel.locator('dd').allTextContents()).join()
    === ['pts', 'reb', 'ast', 'stl', 'blk', 'fg'].map(k => season[k].toFixed(1)).join());
  const box = (await api(`player/${top[0].id}/career`)).seasons.at(-1);
  check(`averages agree with the profile (${top[0].name}, ${season.pts})`, Math.abs((box.PTS ?? box.pts) - season.pts) < 0.11);
  if (touch) check('stats always show on touch screens', await shown());
  else {
    check('stats wait for a hover', !(await shown()));
    await card.hover();
    await page.waitForTimeout(400);
    check('hovering shows the stats', await shown());
  }
  await fits();
  await page.screenshot({ path: `screenshots/players-${touch ? 'phone' : 'desktop'}.png` });
  await card.locator('.hi-pcard-fav').click();
  await page.getByRole('heading', { name: 'Your favourites' }).waitFor();
  check('starring adds a favourite', await cards.count() === 21);
  await card.click();
  await page.waitForURL(/#\/player\//);
  check('clicking opens the player', page.url().endsWith(`/player/${top[0].id}`));

  const team = (await api('standings')).find(t => t.abbreviation === top[0].team);
  const [next] = (await api(`team/${team.id}/schedule`)).upcoming;
  const down = r => r.fulfill({ status: 502, json: { error: 'Test outage.' } });
  await page.route('**/api/team/*/schedule', down);
  await page.getByRole('button', { name: 'Next Game' }).click();
  await page.locator('.hi-gc-next [role=alert]').waitFor();
  await page.unroute('**/api/team/*/schedule', down);
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator('.hi-gc-next .hi-gc-final, .hi-gc-next .no-game:not([role])').waitFor();
  const shownNext = await page.locator('.hi-gc-next').innerText();
  check(`next game recovers and matches the schedule (${next ? `${next.away_abbr} @ ${next.home_abbr}, ${next.date}` : 'none left'})`,
    next ? shownNext.includes(`${next.away_abbr} @ ${next.home_abbr}`) : shownNext.includes('No games left'));
  await page.locator('.hi-gamecard').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.locator('.hi-gamecard').screenshot({ path: `screenshots/next-game-${touch ? 'phone' : 'desktop'}.png` });
  if (next) {
    await page.getByRole('link', { name: 'Full team schedule' }).click();
    await page.waitForURL(/#\/schedule\//);
    check('links to the team schedule', page.url().endsWith(`/schedule/${top[0].team}`));
  }
};

const schedule = name => async (page, check, fits, api) => {
  await page.goto(`${BASE}/#/schedule`);
  const teams = page.locator('.hi-sched-confs a');
  await teams.first().waitFor();
  await page.locator('.hi-sched-foot').waitFor();
  check('all 30 teams listed', await teams.count() === 30);
  if (name === 'desktop') {
    const [list, side] = await Promise.all(['.hi-sched-list', '.hi-sched-teams'].map(s => page.locator(s).boundingBox()));
    check('teams are on the right', side.x > list.x + list.width);
  }
  await fits();
  await page.screenshot({ path: `screenshots/schedule-${name}.png` });

  const every = await api('standings');
  for (const abbr of ['BOS', 'GSW', 'UTA']) {
    const team = every.find(t => t.abbreviation === abbr);
    await page.locator('.hi-sched-confs').getByText(team.name, { exact: true }).click();
    await page.getByRole('heading', { name: `${team.city} ${team.name}` }).waitFor();
    await page.locator('.hi-sched-foot').waitFor();
    const { upcoming, results } = await api(`team/${team.id}/schedule`);
    const mine = [...upcoming, ...results].every(g => [g.home_abbr, g.away_abbr].includes(abbr));
    const wins = results.filter(g => (g.home_abbr === abbr) === (g.home_score > g.away_score)).length;
    check(`${abbr}: ${results.length} played, ${upcoming.length} to come`, mine && page.url().endsWith(`/schedule/${abbr}`)
      && results.length + upcoming.length >= 80 && Math.abs(wins - team.wins) <= 1);
    check(`${abbr}: soonest game first`, upcoming.every((g, i) => !i || g.date >= upcoming[i - 1].date));
  }
  await fits();
  await page.screenshot({ path: `screenshots/schedule-team-${name}.png` });
  await page.getByRole('button', { name: /^Results/ }).click();
  await page.locator('.hi-sched-list').getByText('FINAL').first().click();
  await page.getByText('PTS', { exact: true }).first().waitFor();
  check('a result opens its box score', true);
  await page.goto(`${BASE}/#/schedule/XYZ`);
  await page.getByText('no team called').waitFor();
  check('an unknown team explains itself', true);
};

const wide = { viewport: { width: 1280, height: 900 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
await Promise.all([
  run('players', wide, players(false)), run('players-phone', phone, players(true)),
  run('schedule', wide, schedule('desktop')), run('schedule-phone', phone, schedule('phone')),
]);
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
