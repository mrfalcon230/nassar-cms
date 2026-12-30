import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
const widths = [390, 768, 1280, 1440];
const paths = ['/', '/product/galvanized-wire', '/contact', '/blog', '/p/export-packing'];
for (const lang of ['ar', 'en']) {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`https://ngapp-nu.vercel.app/lang/${lang}?next=/`, { waitUntil: 'networkidle0' });
  for (const w of widths) {
    await page.setViewport({ width: w, height: 900 });
    for (const path of paths) {
      await page.goto('https://ngapp-nu.vercel.app' + path, { waitUntil: 'domcontentloaded' });
      await new Promise(r => setTimeout(r, 200));
      const i = await page.evaluate(() => {
        const b = document.querySelector('.ng-brand').getBoundingClientRect();
        const act = document.querySelector('.ng-bar-actions, .ng-ind-actions, .ng-min-actions, .ng-ed-mail, .ng-ed-burger');
        const a = act ? act.getBoundingClientRect() : null;
        return { dir: document.documentElement.dir, x: Math.round(b.x), r: Math.round(b.right), w: innerWidth, ax: a ? Math.round(a.x) : null, ar: a ? Math.round(a.right) : null };
      });
      const rtl = i.dir === 'rtl';
      const edge = rtl ? i.r >= i.w - 24 : i.x <= 24;
      const actionsEdge = i.ax === null ? true : (rtl ? i.ax <= 24 : i.ar >= i.w - 24);
      console.log(`${lang} ${w} ${path} logoEdge=${edge} actionsEdge=${actionsEdge} brand=[${i.x},${i.r}] actions=[${i.ax},${i.ar}]`);
    }
  }
}
await browser.close();
