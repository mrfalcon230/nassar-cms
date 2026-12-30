import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto('https://ngapp-nu.vercel.app/', { waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 900));
await page.screenshot({ path: '/downloads/ng-en-home.png' });
console.log('EN dir:', await page.$eval('html', el => el.getAttribute('dir')));
console.log('EN whatsapp visible:', await page.$$eval('a[href*="wa.me"]', els => els.length));

// real click on the Arabic switcher
const arLink = await page.$('a[hreflang="ar"]');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), arLink.click()]);
await new Promise(r => setTimeout(r, 900));
console.log('AR url:', page.url(), 'dir:', await page.$eval('html', el => el.getAttribute('dir')));
const h1 = await page.$eval('h1', el => el.textContent.trim());
console.log('AR h1:', h1);
await page.screenshot({ path: '/downloads/ng-ar-home.png' });
await page.goto('https://ngapp-nu.vercel.app/product/galvanized-wire', { waitUntil: 'networkidle0' });
console.log('AR product title:', await page.$eval('h1', el => el.textContent.trim()));
await page.screenshot({ path: '/downloads/ng-ar-product.png' });
await page.setViewport({ width: 390, height: 844 });
await page.goto('https://ngapp-nu.vercel.app/', { waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 700));
await page.screenshot({ path: '/downloads/ng-ar-home-mobile.png' });
await browser.close();
