import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();

async function setLang(lang) {
  await page.goto('https://ngapp-nu.vercel.app/lang/' + lang + '?next=/', { waitUntil: 'networkidle0' });
}

await page.setViewport({ width: 390, height: 844 });
await setLang('ar');
await new Promise(r => setTimeout(r, 800));
await page.screenshot({ path: '/downloads/hdr-ar-mobile.png' });
const waHeader = await page.$$eval('header a[href*="wa.me"]', els => els.length);
const floatBtn = await page.$$eval('.ng-wa-float', els => els.length);
console.log('AR mobile header wa:', waHeader, 'floating:', floatBtn);

await page.setViewport({ width: 1280, height: 900 });
await page.reload({ waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 800));
await page.screenshot({ path: '/downloads/hdr-ar-desktop.png' });
const navLines = await page.$$eval('.ng-nav a, .ng-ind-nav a', els => els.map(e => e.getBoundingClientRect().top));
console.log('AR desktop nav tops (should be one line):', JSON.stringify([...new Set(navLines.map(Math.round))]));

await setLang('en');
await page.setViewport({ width: 390, height: 844 });
await page.reload({ waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 700));
await page.screenshot({ path: '/downloads/hdr-en-mobile.png' });
await page.setViewport({ width: 1280, height: 900 });
await page.reload({ waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 700));
await page.screenshot({ path: '/downloads/hdr-en-desktop.png' });
await browser.close();
