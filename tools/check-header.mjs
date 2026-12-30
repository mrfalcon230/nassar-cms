import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
const widths = [390, 768, 1280, 1440];
const pages = ['/', '/products', '/products/wire', '/product/galvanized-wire', '/contact', '/blog', '/p/export-packing'];

for (const lang of ['ar', 'en']) {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`https://ngapp-nu.vercel.app/lang/${lang}?next=/`, { waitUntil: 'networkidle0' });
  for (const w of widths) {
    await page.setViewport({ width: w, height: 900 });
    for (const path of pages) {
      await page.goto('https://ngapp-nu.vercel.app' + path, { waitUntil: 'domcontentloaded' });
      await new Promise(r => setTimeout(r, 250));
      const info = await page.evaluate(() => {
        const brand = document.querySelector('.ng-brand');
        const actions = document.querySelector('.ng-bar-actions, .ng-ind-actions, .ng-min-actions, .ng-ed-mail, .ng-ed-burger');
        const nav = document.querySelector('.ng-nav, .ng-ind-nav, .ng-min-nav, .ng-ed-nav');
        const b = brand && brand.getBoundingClientRect();
        const a = actions && actions.getBoundingClientRect();
        const n = nav && nav.getBoundingClientRect();
        return { dir: document.documentElement.dir, brandX: b && Math.round(b.x), brandR: b && Math.round(b.right), actX: a && Math.round(a.x), navX: n && Math.round(n.x), w: window.innerWidth };
      });
      const rtl = info.dir === 'rtl';
      const brandAtEdge = rtl ? (info.brandR >= info.w - 20) : (info.brandX <= 20);
      const overlap = info.actX !== null && info.brandR !== null && (rtl ? info.brandX < info.actX + 10 : info.brandR > info.actX - 10);
      console.log(`${lang} ${w} ${path} dir=${info.dir} brandX=${info.brandX} brandR=${info.brandR} edge=${brandAtEdge} actX=${info.actX} overlap=${overlap}`);
    }
  }
}
await browser.close();
