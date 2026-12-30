'use strict';
const express = require('express');
const { all, get, run, newId } = require('../lib/db');
const { esc, sanitizeHtml, excerptFrom, fmtDate } = require('../lib/helpers');

const router = express.Router();

const PUBLISHED = `(status = 'published' OR (status = 'scheduled' AND published_at IS NOT NULL AND published_at <= ?))`;

async function postsQuery(where = '', params = [], limit = 9, offset = 0) {
    const now = new Date().toISOString();
    const rows = await all(
        `SELECT * FROM posts WHERE ${PUBLISHED} ${where} ORDER BY published_at DESC LIMIT ? OFFSET ?`,
        [now, ...params, limit, offset],
    );
    return rows;
}

async function countPosts(where = '', params = []) {
    const now = new Date().toISOString();
    const row = await get(`SELECT COUNT(*) AS c FROM posts WHERE ${PUBLISHED} ${where}`, [now, ...params]);
    return Number(row?.c ?? 0);
}

async function tagsForPosts(postIds) {
    if (!postIds.length) return {};
    const placeholders = postIds.map(() => '?').join(',');
    const rows = await all(
        `SELECT pt.post_id, t.name, t.slug FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id IN (${placeholders}) ORDER BY t.name`,
        postIds,
    );
    const map = {};
    for (const row of rows) {
        map[row.post_id] = map[row.post_id] || [];
        map[row.post_id].push({ name: row.name, slug: row.slug });
    }
    return map;
}

/* ------------------------------------------------------------------- home -- */

router.get('/', async (req, res, next) => {
    try {
        const categories = await all(
            `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.published = 1) AS product_count
             FROM categories c ORDER BY c.position, c.name`,
        );
        const featured = await all(
            `SELECT p.*, c.name AS category_name, c.name_ar AS category_name_ar, c.slug AS category_slug, c.art AS category_art
             FROM products p LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.published = 1 AND p.featured = 1 ORDER BY p.position LIMIT 3`,
        );
        const posts = await postsQuery('', [], 3, 0);
        const tags = await tagsForPosts(posts.map((p) => p.id));
        res.render('public/home', { title: null, categories, featured, posts, tags });
    } catch (error) {
        next(error);
    }
});

/* --------------------------------------------------------------- products -- */

router.get('/products', async (req, res, next) => {
    try {
        const categories = await all('SELECT * FROM categories ORDER BY position, name');
        const products = await all(
            `SELECT p.*, c.name AS category_name, c.name_ar AS category_name_ar, c.slug AS category_slug, c.art AS category_art
             FROM products p LEFT JOIN categories c ON c.id = p.category_id
             WHERE p.published = 1 ORDER BY p.position, p.name`,
        );
        res.render('public/products', { title: 'Products', categories, products });
    } catch (error) {
        next(error);
    }
});

router.get('/products/:slug', async (req, res, next) => {
    try {
        const category = await get('SELECT * FROM categories WHERE slug = ?', [req.params.slug]);
        if (!category) return next();
        const products = await all('SELECT * FROM products WHERE category_id = ? AND published = 1 ORDER BY position, name', [category.id]);
        const categories = await all('SELECT * FROM categories ORDER BY position, name');
        res.render('public/category', { title: category.name, category, products, categories });
    } catch (error) {
        next(error);
    }
});

router.get('/product/:slug', async (req, res, next) => {
    try {
        const product = await get(
            `SELECT p.*, c.name AS category_name, c.name_ar AS category_name_ar, c.slug AS category_slug, c.art AS category_art
             FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.slug = ?`,
            [req.params.slug],
        );
        if (!product || Number(product.published) !== 1) return next();
        let specs = [];
        try {
            specs = JSON.parse(product.specs || '[]');
        } catch (error) {
            specs = [];
        }
        const related = await all(
            'SELECT * FROM products WHERE category_id = ? AND id <> ? AND published = 1 ORDER BY position LIMIT 3',
            [product.category_id, product.id],
        );
        res.render('public/product', { title: product.name, product, specs, related });
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------------- blog -- */

router.get('/blog', async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const perPage = 6;
        const posts = await postsQuery('', [], perPage, (page - 1) * perPage);
        const total = await countPosts();
        const tags = await tagsForPosts(posts.map((p) => p.id));
        const allTags = await all('SELECT t.*, (SELECT COUNT(*) FROM post_tags pt WHERE pt.tag_id = t.id) AS uses FROM tags t ORDER BY uses DESC, name');
        res.render('public/blog', {
            title: 'Blog',
            posts,
            tags,
            allTags,
            page,
            pages: Math.max(1, Math.ceil(total / perPage)),
            total,
        });
    } catch (error) {
        next(error);
    }
});

router.get('/blog/tag/:slug', async (req, res, next) => {
    try {
        const tag = await get('SELECT * FROM tags WHERE slug = ?', [req.params.slug]);
        if (!tag) return next();
        const posts = await all(
            `SELECT p.* FROM posts p JOIN post_tags pt ON pt.post_id = p.id WHERE pt.tag_id = ? AND ${PUBLISHED} ORDER BY published_at DESC`,
            [tag.id, new Date().toISOString()],
        );
        const tags = await tagsForPosts(posts.map((p) => p.id));
        const allTags = await all('SELECT t.*, (SELECT COUNT(*) FROM post_tags pt WHERE pt.tag_id = t.id) AS uses FROM tags t ORDER BY uses DESC, name');
        res.render('public/blog', {
            title: `Posts tagged ${tag.name}`,
            posts,
            tags,
            allTags,
            tag,
            page: 1,
            pages: 1,
            total: posts.length,
        });
    } catch (error) {
        next(error);
    }
});

router.get('/blog/:slug', async (req, res, next) => {
    try {
        const post = await get('SELECT * FROM posts WHERE slug = ?', [req.params.slug]);
        if (!post) return next();
        const now = new Date().toISOString();
        const live = post.status === 'published' || (post.status === 'scheduled' && post.published_at && post.published_at <= now);
        if (!live) return next();
        const tagRows = await all(
            'SELECT t.name, t.slug FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.name',
            [post.id],
        );
        const related = await all(
            `SELECT * FROM posts WHERE id <> ? AND ${PUBLISHED} ORDER BY published_at DESC LIMIT 3`,
            [post.id, now],
        );
        res.render('public/post', { title: post.title, post, postTags: tagRows, related });
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------- language -- */

router.get('/lang/:code', (req, res) => {
    const code = req.params.code === 'ar' ? 'ar' : 'en';
    if (req.session) req.session.lang = code;
    const next = String(req.query.next || '/');
    res.redirect(next.startsWith('/') ? next : '/');
});

/* ------------------------------------------------------------------ pages -- */

router.get('/p/:slug', async (req, res, next) => {
    try {
        const page = await get('SELECT * FROM pages WHERE slug = ? AND published = 1', [req.params.slug]);
        if (!page) return next();
        const { renderBlocks } = require('../lib/blocks');
        const body = page.blocks
            ? await renderBlocks(page.blocks, { mediaUrl: res.locals.mediaUrl, query: all, csrf: res.locals.csrf, settings: res.locals.s })
            : (res.locals.lang === 'ar' && page.body_ar ? page.body_ar : page.body);
        res.render('public/page', { title: page.title, page: Object.assign({}, page, { body }) });
    } catch (error) {
        next(error);
    }
});

/* ---------------------------------------------------------------- contact -- */

router.get('/contact', (req, res) => {
    res.render('public/contact', { title: 'Contact', sent: req.query.sent === '1', ref: req.query.ref || null });
});

router.post('/contact', async (req, res, next) => {
    try {
        const { name = '', company = '', email = '', phone = '', message = '' } = req.body;
        if (!name.trim() || !message.trim() || !email.trim()) {
            return res.status(400).render('public/contact', { title: 'Contact', sent: false, ref: null, error: 'Name, email and a message are required.' });
        }
        const id = newId('qt_');
        const ref = `NG-${Date.now().toString(36).toUpperCase().slice(-6)}`;
        await run(
            `INSERT INTO quotes (id, ref, kind, name, company, email, phone, message, status, created_at)
             VALUES (?, ?, 'contact', ?, ?, ?, ?, ?, 'new', ?)`,
            [id, ref, name.trim(), company.trim(), email.trim(), phone.trim(), message.trim(), new Date().toISOString()],
        );
        res.redirect(`/contact?sent=1&ref=${ref}`);
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------------- cart -- */

router.get('/cart', (req, res) => {
    res.render('public/cart', { title: 'Quote request' });
});

router.post('/quote', async (req, res, next) => {
    try {
        const body = req.body || {};
        const items = Array.isArray(body.items) ? body.items.slice(0, 60) : [];
        if (!items.length) return res.status(400).json({ ok: false, error: 'Your list is empty.' });
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim();
        if (!name || !email) return res.status(400).json({ ok: false, error: 'Name and email are required.' });

        const id = newId('qt_');
        const ref = `NG-${Date.now().toString(36).toUpperCase().slice(-6)}`;
        await run(
            `INSERT INTO quotes (id, ref, kind, name, company, email, phone, message, status, created_at)
             VALUES (?, ?, 'quote', ?, ?, ?, ?, ?, 'new', ?)`,
            [id, ref, name, String(body.company || '').trim(), email, String(body.phone || '').trim(), String(body.message || '').trim(), new Date().toISOString()],
        );
        for (const item of items) {
            const slug = String(item.slug || '');
            const product = slug ? await get('SELECT id, name FROM products WHERE slug = ?', [slug]) : null;
            await run('INSERT INTO quote_items (id, quote_id, product_id, product_name, quantity) VALUES (?, ?, ?, ?, ?)', [
                newId('qi_'),
                id,
                product?.id ?? null,
                product?.name ?? String(item.name || 'Item'),
                Math.max(1, Math.min(999, parseInt(item.quantity, 10) || 1)),
            ]);
        }
        res.json({ ok: true, ref });
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------------ media -- */

router.get('/media/:id', async (req, res, next) => {
    try {
        const row = await get('SELECT mime, data FROM media WHERE id = ?', [req.params.id]);
        if (!row || !row.data) return next();
        const buffer = Buffer.from(row.data, 'base64');
        res.setHeader('Content-Type', row.mime || 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(buffer);
    } catch (error) {
        next(error);
    }
});

module.exports = router;
