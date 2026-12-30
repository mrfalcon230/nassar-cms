import puppeteer from 'puppeteer-core';
import Database from 'better-sqlite3';
const db = new Database('/workspace/ngapp/data/app.db');
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844 });
for (const theme of ['classic','editorial','industrial','minimal']) {
  db.prepare("INSERT INTO settings (key, value) VALUES ('theme', @v) ON CONFLICT(key) DO UPDATE SET value = @v").run({ v: theme });
  await new Promise(r => setTimeout(r, 3500));
  await page.goto('http://localhost:3000/?t=' + Date.now(), { waitUntil: 'networkidle0' });
  await page.screenshot({ path: `/downloads/theme-${theme}.png`, fullPage: false });
  console.log('shot', theme);
}
db.prepare("INSERT INTO settings (key, value) VALUES ('theme', @v) ON CONFLICT(key) DO UPDATE SET value = @v").run({ v: 'classic' });
await browser.close();
