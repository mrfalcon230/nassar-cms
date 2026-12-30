import puppeteer from 'puppeteer-core';
const BASE = 'http://localhost:3000';
const log = (...a) => console.log('•', ...a);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
page.on('pageerror', e => console.log('PAGEERROR', e.message));

// login
await page.goto(BASE + '/admin/login', { waitUntil: 'networkidle0' });
await page.type('input[name=email]', 'admin@nassar-wire.com');
await page.type('input[name=password]', 'TestAdmin123!');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('button[type=submit]')]);
log('login ->', page.url());
const dash = await page.$eval('.ad-stat-num', el => el.textContent.trim()).catch(() => null);
log('dashboard first stat:', dash);

// product edit
await page.goto(BASE + '/admin/products', { waitUntil: 'networkidle0' });
const editHref = await page.$eval('table a[href*="/admin/products/"][href$="/edit"]', a => a.getAttribute('href'));
await page.goto(BASE + editHref, { waitUntil: 'networkidle0' });
const blurb = await page.$eval('textarea[name=blurb]', t => t.value);
await page.$eval('textarea[name=blurb]', (t) => { t.value = t.value + ' Tested edit.'; });
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('.ad-form-actions button[type=submit]')]);
log('after product save ->', page.url());
log('product save flash:', await page.$eval('.ad-flash', e => e.textContent.trim()).catch(()=> 'none'));
const saved = await page.goto(BASE + '/products', { waitUntil: 'networkidle0' }).then(() => page.content()).then(h => h.includes('Tested edit.'));
log('edit visible on site:', saved);
await page.goto(BASE + '/admin/products', { waitUntil: 'networkidle0' });

// media upload
await page.goto(BASE + '/admin/media', { waitUntil: 'networkidle0' });
await page.waitForSelector('input[type=file]', { timeout: 8000 });
const input = await page.$('input[type=file]');
await input.uploadFile('/tmp/test-upload.png');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('form[enctype] button[type=submit]')]);
log('media flash:', await page.$eval('.ad-flash', e => e.textContent.trim()).catch(()=> 'none'));
log('media count:', await page.$$eval('.ad-media-item', els => els.length));
const mediaSrc = await page.$eval('.ad-media-item img', img => img.getAttribute('src'));
const mediaRes = await page.goto(BASE + mediaSrc);
log('media serve status:', mediaRes.status(), mediaRes.headers()['content-type']);

// new post with editor
await page.goto(BASE + '/admin/posts/new', { waitUntil: 'networkidle0' });
await page.type('input[name=title]', 'Test post from the admin');
await page.click('[data-editor-area]');
await page.type('[data-editor-area]', 'This paragraph was typed into the rich text editor.');
await page.select('select[name=status]', 'published');
await page.type('input[name=tags]', 'Industry');
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('.ad-form-actions button[type=submit]')]);
log('after post save ->', page.url());
const postRow = await page.$eval('table tbody tr td a', a => a.textContent.trim()).catch(()=>null);
log('first post in list:', postRow);

// public blog shows it
await page.goto(BASE + '/blog', { waitUntil: 'networkidle0' });
const blogTitles = await page.$$eval('.ng-postcard-title', els => els.map(e => e.textContent.trim()));
log('blog titles:', blogTitles.length, blogTitles[0]);

// cart flow
await page.goto(BASE + '/product/galvanized-wire', { waitUntil: 'networkidle0' });
await page.click('[data-add]');
await page.click('[data-qty-up]');
await page.click('[data-add]');
await page.goto(BASE + '/cart', { waitUntil: 'networkidle0' });
const count = await page.$eval('[data-cart-count]', e => e.textContent.trim());
log('cart count after adds:', count);
await page.type('input[name=name]', 'Test Buyer');
await page.type('input[name=email]', 'buyer@example.com');
await page.type('textarea[name=message]', 'Need 500 kg, delivery next week.');
await page.click('[data-quote-form] button[type=submit]');
await page.waitForFunction(() => !document.querySelector('[data-quote-done]').hidden, { timeout: 8000 });
const ref = await page.$eval('[data-quote-ref]', e => e.textContent.trim());
log('quote ref:', ref);

// admin sees the request
await page.goto(BASE + '/admin/quotes', { waitUntil: 'networkidle0' });
const quotes = await page.$$eval('table tbody tr', rows => rows.length);
log('admin quotes rows:', quotes);
const firstRef = await page.$eval('table tbody tr td a', a => a.textContent.trim());
await page.goto(BASE + '/admin/quotes/' + (await page.$eval('table tbody tr td a', a => a.getAttribute('href'))).split('/').pop(), { waitUntil: 'networkidle0' });
log('quote detail items:', await page.$$eval('.ad-list li', els => els.length).catch(()=>0));

// settings save
await page.goto(BASE + '/admin/settings', { waitUntil: 'networkidle0' });
await page.$eval('input[name=hotline]', i => { i.value = '19 111'; });
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('.ad-form-actions button[type=submit]')]);
log('settings flash:', await page.$eval('.ad-flash', e => e.textContent.trim()).catch(()=> 'none'));
await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
log('site shows new hotline:', await page.content().then(h => h.includes('19 111')));

// logout guard
await page.goto(BASE + '/admin/products/new', { waitUntil: 'networkidle0' });
log('admin page reachable while signed in:', page.url().includes('/admin/products/new'));
await browser.close();
