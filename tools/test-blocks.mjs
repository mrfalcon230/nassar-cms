import puppeteer from 'puppeteer-core';

const base = 'http://127.0.0.1:3141';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 950 });
await page.goto(base + '/admin/login', { waitUntil: 'networkidle0' });
await page.type('input[name=email]', 'admin@nassar-wire.com');
await page.type('input[name=password]', 'Smoke!12345');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('button[type=submit]')]);
console.log('login ->', page.url());

// open first page blocks editor
await page.goto(base + '/admin/pages', { waitUntil: 'networkidle0' });
const href = await page.$eval('a[href$="/blocks"]', (a) => a.getAttribute('href'));
await page.goto(base + href, { waitUntil: 'networkidle0' });
console.log('editor ->', page.url(), 'palette buttons:', await page.$$eval('[data-add]', (b) => b.length));

// add blocks: heading, text, product grid, faq
for (const type of ['heading', 'text', 'products', 'faq']) {
  await page.click(`[data-add="${type}"]`);
  await page.waitForSelector('.ad-block');
}
const blocks = await page.$$('.ad-block');
console.log('blocks in canvas:', blocks.length);
// fill the heading text
await page.type('.ad-block:nth-child(1) .ad-block-fields input[type=text]', 'Export packing that survives the port');
await page.type('.ad-block:nth-child(2) .ad-block-fields textarea', '<p>Every coil is strapped, wrapped and marked before it leaves Qalyubia. We pack to the mill certificate so the buyer can match the heat number on arrival.</p>');
await page.select('.ad-block:nth-child(3) .ad-block-fields select', 'wire');
await page.click('.ad-block:nth-child(4) .ad-block-fields button.ad-btn--sm'); // add faq item
await page.type('.ad-block:nth-child(4) .ad-repeater-row:nth-child(1) input[type=text]', 'Do you pack for sea freight?');
await page.type('.ad-block:nth-child(4) .ad-repeater-row:nth-child(1) textarea', 'Yes. Coils are strapped, wrapped and container-loaded with desiccant.');
await page.screenshot({ path: '/downloads/blocks-editor-local.png', fullPage: true });
const json = await page.$eval('#blocksInput', (i) => i.value);
console.log('blocks json length', json.length);

await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('button.ad-btn--primary')]);
console.log('after save ->', page.url(), await page.$eval('.ad-flash', (f) => f.textContent).catch(() => 'no flash'));

// public render
const slug = await page.$eval('input[name=slug]', (i) => i.value);
const pub = await browser.newPage();
await pub.goto(base + '/p/' + slug, { waitUntil: 'networkidle0' });
const html = await pub.content();
console.log('public has heading:', html.includes('Export packing that survives the port'));
console.log('public has product grid:', html.includes('ng-b-products'));
console.log('public has faq:', html.includes('Do you pack for sea freight?'));
// preview endpoint (unsaved state) 
const preview = await browser.newPage();
await preview.setViewport({ width: 1280, height: 900 });
await preview.goto(base + '/admin/pages', { waitUntil: 'networkidle0' });
await preview.goto(base + href, { waitUntil: 'networkidle0' });
const previewHtml = await preview.evaluate(async () => {
  const f = document.getElementById('blockForm');
  const action = f.getAttribute('action').replace('/blocks', '/preview');
  const res = await fetch(action, { method: 'POST', body: new FormData(f), credentials: 'same-origin' });
  return res.text();
});
console.log('preview banner:', previewHtml.includes('ng-previewbar'), 'preview blocks:', previewHtml.includes('ng-b-products'), 'status ok:', previewHtml.includes('Preview —'));
await pub.setViewport({ width: 390, height: 844 });
await pub.screenshot({ path: '/downloads/blocks-page-mobile.png', fullPage: false });
await browser.close();
