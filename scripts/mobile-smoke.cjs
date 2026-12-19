// With Playwright and Chromium installed, start Vite and run
// node scripts/mobile-smoke.cjs [http://localhost:5173]
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check(browser) {
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 },
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const tap = selector => page.locator(selector).first().tap();
  await page.goto(process.argv[2] || 'http://localhost:5173');
  await tap('.tier');
  assert.equal(await page.locator('.tier').first().getAttribute('aria-pressed'), 'true');
  await tap('.tcard');
  const total = page.locator('.mbar .total-pill b');
  assert.match(await total.innerText(), /^G\$[1-9]/);
  assert.ok(await total.evaluate(e => e.scrollWidth <= e.clientWidth && e.clientHeight < 24));
  assert.ok(await page.locator('.design-name').evaluate(e => e.clientWidth >= 48));

  await tap('.mbtn-tool');
  assert.ok(await page.locator('.drawer-body').evaluate(e => e.scrollHeight <= e.clientHeight));
  await page.getByRole('tab', { name: 'Furniture' }).tap();
  await tap('.mbtn-tool');
  assert.equal(await page.locator('.drawer').count(), 0);

  await tap('.floor-btn');
  await page.getByText('+ Add a floor', { exact: true }).tap();
  const floor = page.locator('.floor-btn');
  assert.match(await floor.innerText(), /of 2/);
  await tap('[aria-label="Undo"]');
  assert.doesNotMatch(await floor.innerText(), /of 2/);
  await tap('[aria-label="Redo"]');
  assert.match(await floor.innerText(), /of 2/);
  await tap('.total-pill');
  await page.locator('.sheet.open').waitFor();
  await tap('.sheet-close');

  for (const [width, height] of [[844, 390], [390, 844], [430, 932], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => {
      const plan = document.querySelector('.plan').getBoundingClientRect();
      const walls = [...document.querySelectorAll('.plan .wall')];
      return walls.length && walls.every(w => {
        const r = w.getBoundingClientRect();
        return r.top >= plan.top && r.bottom <= plan.bottom && r.left >= plan.left && r.right <= plan.right;
      });
    });
    assert.ok(await page.locator('.mbar').evaluate(e => e.scrollWidth <= e.clientWidth));
  }
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await check(browser);
    console.log('Mobile smoke test passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
