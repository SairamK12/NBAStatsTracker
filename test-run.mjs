import { chromium } from 'playwright';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setViewportSize({ width: 1280, height: 800 });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

// 1. Home page — no API key
await page.goto('http://localhost:5173');
await page.waitForLoadState('networkidle');
await page.screenshot({ path: 'screenshots/01-home.png' });
console.log('✓ Screenshot 1: Home page');

// 2. Open API key modal via banner
await page.click('button:has-text("Add Key")');
await sleep(300);
await page.screenshot({ path: 'screenshots/02-api-modal.png' });
console.log('✓ Screenshot 2: API key modal');

// 3. Close via Cancel button
await page.click('button:has-text("Cancel")');
await sleep(300);

// 4. Search bar interaction — no key, shows inline error
const input = page.locator('input[type="text"]');
await input.fill('LeBron James');
await sleep(700);
await page.screenshot({ path: 'screenshots/03-search-no-key.png' });
console.log('✓ Screenshot 3: Search with no API key (error state)');

// 5. Favourites page (empty state)
await page.click('a:has-text("Favourites")');
await sleep(300);
await page.screenshot({ path: 'screenshots/04-favourites-empty.png' });
console.log('✓ Screenshot 4: Favourites page (empty)');

// 6. Navigate back to search, clear the field
await page.click('a:has-text("Search")');
await sleep(200);
await page.screenshot({ path: 'screenshots/05-home-clean.png' });
console.log('✓ Screenshot 5: Home page (cleared)');

console.log('\nConsole errors:', errors.length === 0 ? 'none' : errors.join('\n  '));
console.log('\nDone. Screenshots in ./screenshots/');
await browser.close();
