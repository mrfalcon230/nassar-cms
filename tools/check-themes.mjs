import puppeteer from 'puppeteer-core';
import Database from 'better-sqlite3';
const db = new Database('/tmp/th5.db');
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
for (const theme of ['classic', 'editorial', 'industrial', 'minimal']) {
  db.prepare("UPDATE settings SET value = ? WHERE key = 'theme'").run(theme);
  for (const lang of ['en', 'ar']) {
    for (const w of [360, 390, 768, 1280]) {
      await page.setViewport({ width: w, height: 900 });
      await page.goto(`http://127.0.0.1:3244/lang/${lang}?next=/`, { waitUntil: 'networkidle0' });
      await new Promise(r => setTimeout(r, 300));
      const i = await page.evaluate(() => {
        const b = document.querySelector('.ng-brand');
        if (!b) return null;
        const r = b.getBoundingClientRect();
        const act = document.querySelector('.ng-bar-actions, .ng-ind-actions, .ng-min-actions, .ng-ed-mail, .ng-ed-burger');
        const a = act ? act.getBoundingClientRect() : null;
        const header = document.querySelector('header').getBoundingClientRect();
        return { dir: document.documentElement.dir, x: Math.round(r.x), right: Math.round(r.right), ax: a ? Math.round(a.x) : null, ar: a ? Math.round(a.right) : null, hh: Math.round(header.height), w: innerWidth };
      });
      const rtl = i.dir === 'rtl';
      const edge = rtl ? i.right >= i.w - 90 : i.x <= 90;
      console.log(`${theme} ${lang} ${w} logoEdge=${edge} headerH=${i.hh} brand=[${i.x},${i.right}] act=[${i.ax},${i.ar}]`);
      if (w === 390 && lang === 'ar') await page.screenshot({ path: `/downloads/theme-${theme}-ar-mobile.png` });
    }
  }
}
await browser.close();
