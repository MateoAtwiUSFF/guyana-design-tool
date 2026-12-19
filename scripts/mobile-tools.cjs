// Run against a local build with Playwright installed (as for mobile-smoke.cjs).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check(browser) {
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 },
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(8000);
  const tap = selector => page.locator(selector).first().tap();
  const text = (name, selector = 'body') => page.locator(selector).getByText(name, { exact: true }).tap();
  const point = (x, y) => page.touchscreen.tap(x, y);
  const cdp = await page.context().newCDPSession(page);
  async function drag(x, y, dx, dy) {
    for (const [type, fraction] of [['touchStart', 0], ['touchMove', .5], ['touchMove', 1], ['touchEnd', null]]) {
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fraction === null ? [] :
        [{ x: x + dx * fraction, y: y + dy * fraction }] });
    }
  }
  async function drawer(tab) {
    await tap('.mbtn-tool');
    await text(tab, '.drawer-tabs');
  }
  async function tool(name, tab = 'Build') {
    await drawer(tab);
    await text(name, '.drawer-grid');
  }
  // Confirm each placement actually survives the editor's debounced save.
  async function saved(path, count) {
    console.log(path, count);
    await page.waitForFunction(([key, n]) => {
      const design = JSON.parse(localStorage.getItem('gdt.design.v1'));
      return key.split('.').reduce((obj, k) => obj?.[k], design)?.length === n;
    }, [path, count]);
    if (await page.locator('.inspector .close').count()) await tap('.inspector .close');
  }
  async function chain(points) {
    for (const [x, y] of points) await point(x, y);
    await text('Done', '.plan-hint');
  }
  await page.goto(process.argv[2] || 'http://localhost:4173');
  await tap('.scratch');
  await tap('[aria-label=Menu]');
  await text('Advanced', '.menu');
  await tool('House');
  await drag(95, 270, 200, 210);
  await saved('stories.0.walls', 4);
  await tool('Window');
  await point(150, 270);
  await saved('stories.0.openings', 1);
  await tool('Door');
  await point(195, 480);
  await saved('stories.0.openings', 2);
  await tool('Select');
  await point(195, 480);
  await page.locator('.door-styles').waitFor();
  for (const style of await page.locator('.door-style').all()) {
    await style.tap();
    assert.equal(await style.getAttribute('aria-checked'), 'true');
  }
  await tap('.inspector .close');
  for (const [name, y, count] of [['Inside wall', 370, 5], ['Outside wall', 560, 6]]) {
    await tool(name);
    await chain([[95, y], [295, y]]);
    await saved('stories.0.walls', count);
  }
  await tool('Gallery');
  await drag(100, 480, 130, 65);
  await saved('stories.0.porches', 1);
  await tool('Carport');
  await drag(295, 280, 75, 150);
  await saved('carports', 1);
  await tool('Stairs');
  await point(145, 440);
  await saved('stairs', 1);
  for (const [name, key] of [['Column', 'columns'], ['Footing', 'footings'], ['Beam', 'beams'], ['Turndown', 'turndowns'], ['Slab', 'slabs']]) {
    await tool(name, 'Concrete');
    if (name === 'Column' || name === 'Footing') await point(95, 270);
    else if (name === 'Slab') await chain([[95, 270], [280, 270], [280, 480], [95, 480]]);
    else await chain([[95, 270], [280, 270]]);
    await saved('concrete.' + key, 1);
  }
  await tool('Land');
  await chain([[52, 230], [340, 230], [340, 560], [52, 560]]);
  await saved('site.boundary', 4);
  await tap('[aria-label=Fit]');
  await drawer('Furniture');
  const groups = await page.locator('.furn-tab').allTextContents();
  assert.equal(groups.length, 6);
  let count = 0;
  for (const group of groups) {
    await text(group, '.furn-tabs');
    const items = await page.locator('.drawer-item').allTextContents();
    assert.ok(items.length);
    for (const item of items) {
      await text(item, '.drawer-grid');
      await point(150 + (count % 5) * 20, 300 + (count % 7) * 20);
      await saved('stories.0.furniture', ++count);
      await drawer('Furniture');
    }
  }
  assert.deepEqual(errors, []);
  console.log('All drawing tools and', count, 'furnishings passed');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
