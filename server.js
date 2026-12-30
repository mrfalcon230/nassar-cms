'use strict';
const path = require('node:path');
const express = require('express');
const cookieSession = require('cookie-session');
const multer = require('multer');

const { migrate } = require('./lib/schema');
const { loadUser } = require('./lib/auth');
const helpers = require('./lib/helpers');
const { all } = require('./lib/db');
const i18n = require('./lib/i18n');
const fs = require('node:fs');
const crypto = require('node:crypto');

function assetVersion() {
    try {
        const parts = ['public/css/site.css', 'public/css/admin.css', 'public/js/site.js', 'public/js/admin.js', 'public/js/blocks-editor.js']
            .map((file) => {
                try {
                    const stat = fs.statSync(path.join(__dirname, file));
                    return file + ':' + stat.size;
                } catch (error) {
                    return file + ':0';
                }
            });
        return crypto.createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 10);
    } catch (error) {
        return String(Date.now());
    }
}
const ASSET_VERSION = assetVersion();

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(
    cookieSession({
        name: 'ng.sid',
        keys: [process.env.SESSION_SECRET || 'nassar-group-dev-secret-change-me'],
        maxAge: 7 * 24 * 60 * 60 * 1000,
        sameSite: 'lax',
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
    }),
);
app.use(express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, filePath) => {
        if (/\.(css|js|svg|woff2?|png|jpe?g|webp|gif)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
    },
}));

app.use(loadUser);

// language: cookie-driven, English by default
app.use((req, res, next) => {
    const lang = i18n.normalize(req.session && req.session.lang);
    res.locals.lang = lang;
    res.locals.dir = lang === 'ar' ? 'rtl' : 'ltr';
    res.locals.t = (key) => i18n.t(lang, key);
    res.locals.pick = (row, field) => i18n.pick(row, field, lang);
    res.locals.tstr = (text) => i18n.tstr(lang, text);
    res.locals.whatsappLink = i18n.whatsappLink;
    res.locals.langSwitchUrl = (code) => '/lang/' + code + '?next=' + encodeURIComponent(req.originalUrl || '/');
    res.locals.asset = ASSET_VERSION;
    if (!req.path.startsWith('/css') && !req.path.startsWith('/js') && !req.path.startsWith('/media')) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
    next();
});

let ready = null;
function ensureReady() {
    if (!ready) {
        ready = migrate().catch((error) => {
            console.error('[boot] migration failed', error);
            ready = null;
            throw error;
        });
    }
    return ready;
}

app.use(async (req, res, next) => {
    try {
        await ensureReady();
        next();
    } catch (error) {
        next(error);
    }
});

app.use(async (req, res, next) => {
    try {
        const settings = await helpers.settings();
        const nav = await all('SELECT * FROM nav_items WHERE visible = 1 ORDER BY position, label');
        res.locals.s = settings;
        const { themeOf } = require('./lib/themes');
        res.locals.theme = themeOf(settings.theme);
        res.locals.nav = {
            header: nav.filter((item) => item.location === 'header'),
            footer_company: nav.filter((item) => item.location === 'footer_company'),
            footer_products: nav.filter((item) => item.location === 'footer_products'),
        };
        res.locals.csrf = helpers.csrf(req);
        res.locals.flash = helpers.takeFlash(req);
        res.locals.h = helpers;
        res.locals.path = req.path;
        res.locals.year = new Date().getFullYear();
        res.locals.mediaUrl = (id) => (id ? `/media/${id}` : null);
        next();
    } catch (error) {
        next(error);
    }
});

app.use('/admin', require('./routes/admin'));
app.use('/', require('./routes/public'));

app.use((req, res) => {
    res.status(404).render('public/404', { title: 'Page not found' });
});

app.use((error, req, res, next) => {
    console.error('[error]', error);
    if (res.headersSent) return next(error);
    const status = error.status || 500;
    if (req.path.startsWith('/admin')) {
        return res.status(status).render('admin/error', { title: 'Something went wrong', error });
    }
    res.status(status).render('public/error', { title: 'Something went wrong', error });
});

if (!process.env.VERCEL) {
    ensureReady()
        .then(() => {
            app.listen(PORT, () => console.log(`[nassar-cms] listening on :${PORT}`));
        })
        .catch(() => process.exit(1));
}

module.exports = app;
