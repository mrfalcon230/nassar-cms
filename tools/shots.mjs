import puppeteer from 'puppeteer-core';
import Database from 'better-sqlite3';
import fs from 'node:fs';

const db = new Database('/workspace/ngapp/data/app.db', { readonly: true });
const product = db.prepare('SELECT id FROM products ORDER BY position LIMIT 1').get();
const post = db.prepare('SELECT id FROM posts ORDER BY created_at LIMIT 1').get();

const pages = [
  ['admin-dashboard', '/admin'],
  ['admin-products', '/admin/products'],
  ['admin-product-edit', `/admin/products/${product.id}/edit`],
  ['admin-post-editor', `/admin/posts/${post.id}/edit`],
  ['admin-media', '/admin/media'],
  ['admin-quotes', '/admin/quotes'],
  ['admin-settings', '/admin/settings'],
];

fs.mkdirSync('/downloads/admin-shots', { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto('http://localhost:3111/admin/login', { waitUntil: 'networkidle0' });
await page.type('input[name=email]', 'admin@nassar-wire.com');
await page.type('input[name=password]', 'TestAdmin123!');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('button[type=submit]')]);
console.log('logged in:', page.url());

for (const [name, path] of pages) {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto('http://localhost:3111' + path, { waitUntil: 'networkidle0' });
  await page.screenshot({ path: `/downloads/admin-shots/${name}-desktop.png`, fullPage: true });
  await page.setViewport({ width: 390, height: 844 });
  await page.goto('http://localhost:3111' + path, { waitUntil: 'networkidle0' });
  await page.screenshot({ path: `/downloads/admin-shots/${name}-mobile.png`, fullPage: true });
  console.log('shot', name);
}
await browser.close();
