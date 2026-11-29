// Makes the start-screen pictures: public/templates/<id>.jpg
// 1. npm run build && npx vite preview --port 4173
// 2. node scripts/render-thumbnails.cjs [http://localhost:4173]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://localhost:4173';
const src = fs.readFileSync(path.join(__dirname, '../src/templates/catalog.ts'), 'utf8');
const ids = [...src.matchAll(/\bt\('([a-z-]+)'/g)].map((m) => m[1]);
const out = path.join(__dirname, '../public/templates');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 1.5 });
  for (const id of ids) {
    await page.goto(`${base}/render/${id}`);
    await page.waitForSelector('canvas');
    await page.waitForTimeout(4500);
    await page.screenshot({ path: path.join(out, `${id}.jpg`), type: 'jpeg', quality: 80 });
    console.log('rendered', id);
  }
  await browser.close();
})();
