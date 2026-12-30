'use strict';
const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');

const { all, get, run, newId } = require('../lib/db');
const { requireLogin, requireArea, attemptLogin, ROLES } = require('../lib/auth');
const { slugify, sanitizeHtml, checkCsrf, flash, excerptFrom, clearSettingsCache, settings } = require('../lib/helpers');
const { TYPES, parseBlocks, renderBlocks } = require('../lib/blocks');

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 6 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(file.mimetype)) cb(null, true);
        else cb(new Error('Only JPG, PNG, WEBP, GIF or SVG images are allowed.'));
    },
});

/* ------------------------------------------------------------------- auth -- */

router.get('/login', (req, res) => {
    if (req.user) return res.redirect('/admin');
    res.render('admin/login', { title: 'Sign in', error: null, email: '', next: req.query.next || '' });
});

router.post('/login', async (req, res, next) => {
    try {
        if (!checkCsrf(req)) return res.status(400).render('admin/login', { title: 'Sign in', error: 'Session expired. Try again.', email: req.body.email || '', next: req.body.next || '' });
        const result = await attemptLogin(req.body.email, req.body.password);
        if (!result.ok) {
            return res.status(401).render('admin/login', { title: 'Sign in', error: result.reason, email: req.body.email || '', next: req.body.next || '' });
        }
        req.session.userId = result.user.id;
        req.session.csrf = null;
        const next = String(req.body.next || '');
        res.redirect(next.startsWith('/admin') ? next : '/admin');
    } catch (error) {
        next(error);
    }
});

router.post('/logout', (req, res) => {
    req.session = null;
    res.redirect('/admin/login');
});

router.use(requireLogin);

router.use((req, res, next) => {
    if (req.method === 'POST' && !req.is('multipart/form-data') && !checkCsrf(req)) {
        return res.status(400).render('admin/error', { title: 'Session expired', error: { message: 'The form expired. Reload the page and save again.' } });
    }
    next();
});

router.use((req, res, next) => {
    res.locals.section = req.path.split('/')[1] || 'dashboard';
    next();
});

/* -------------------------------------------------------------- dashboard -- */

router.get('/', requireArea('dashboard'), async (req, res, next) => {
    try {
        const count = async (sql, params = []) => {
            const row = await get(sql, params);
            return Number(row?.c ?? 0);
        };
        const stats = {
            products: await count('SELECT COUNT(*) AS c FROM products'),
            publishedProducts: await count('SELECT COUNT(*) AS c FROM products WHERE published = 1'),
            posts: await count('SELECT COUNT(*) AS c FROM posts'),
            publishedPosts: await count("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'"),
            drafts: await count("SELECT COUNT(*) AS c FROM posts WHERE status = 'draft'"),
            pages: await count('SELECT COUNT(*) AS c FROM pages'),
            media: await count('SELECT COUNT(*) AS c FROM media'),
            quotes: await count('SELECT COUNT(*) AS c FROM quotes'),
            newQuotes: await count("SELECT COUNT(*) AS c FROM quotes WHERE status = 'new'"),
        };
        const recentQuotes = await all('SELECT * FROM quotes ORDER BY created_at DESC LIMIT 6');
        const recentPosts = await all('SELECT id, title, status, published_at, updated_at FROM posts ORDER BY updated_at DESC LIMIT 5');
        const since = new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10);
        const rows = await all('SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS c FROM quotes WHERE created_at >= ? GROUP BY day', [since]);
        const byDay = {};
        for (const row of rows) byDay[row.day] = Number(row.c);
        const series = [];
        for (let i = 13; i >= 0; i -= 1) {
            const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
            series.push({ day, count: byDay[day] || 0 });
        }
        res.render('admin/dashboard', { title: 'Dashboard', stats, recentQuotes, recentPosts, series });
    } catch (error) {
        next(error);
    }
});

/* --------------------------------------------------------------- products -- */

router.get('/products', requireArea('products'), async (req, res, next) => {
    try {
        const q = String(req.query.q || '').trim();
        const rows = q
            ? await all(
                  `SELECT p.*, c.name AS category_name FROM products p LEFT JOIN categories c ON c.id = p.category_id
                   WHERE p.name LIKE ? OR p.slug LIKE ? ORDER BY p.position, p.name`,
                  [`%${q}%`, `%${q}%`],
              )
            : await all(
                  `SELECT p.*, c.name AS category_name FROM products p LEFT JOIN categories c ON c.id = p.category_id
                   ORDER BY p.position, p.name`,
              );
        res.render('admin/products', { title: 'Products', products: rows, q });
    } catch (error) {
        next(error);
    }
});

router.get('/products/new', requireArea('products'), async (req, res, next) => {
    try {
        const categories = await all('SELECT * FROM categories ORDER BY position, name');
        res.render('admin/product-form', { title: 'New product', product: null, specs: [], categories });
    } catch (error) {
        next(error);
    }
});

router.get('/products/:id/edit', requireArea('products'), async (req, res, next) => {
    try {
        const product = await get('SELECT * FROM products WHERE id = ?', [req.params.id]);
        if (!product) return next();
        const categories = await all('SELECT * FROM categories ORDER BY position, name');
        let specs = [];
        try {
            specs = JSON.parse(product.specs || '[]');
        } catch (error) {
            specs = [];
        }
        res.render('admin/product-form', { title: `Edit ${product.name}`, product, specs, categories });
    } catch (error) {
        next(error);
    }
});

function specPairs(body) {
    const labels = [].concat(body.spec_label || []);
    const values = [].concat(body.spec_value || []);
    const specs = [];
    for (let i = 0; i < labels.length; i += 1) {
        const label = String(labels[i] || '').trim();
        const value = String(values[i] || '').trim();
        if (label && value) specs.push({ label, value });
    }
    return specs;
}

router.post('/products', requireArea('products'), async (req, res, next) => {
    try {
        const body = req.body;
        const name = String(body.name || '').trim();
        if (!name) return res.redirect('/admin/products/new');
        const now = new Date().toISOString();
        await run(
            `INSERT INTO products (id, slug, name, name_ar, category_id, blurb, blurb_ar, specs, image, featured, published, position, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                newId('prd_'),
                slugify(body.slug || name, 'product'),
                name,
                String(body.name_ar || '').trim(),
                body.category_id || null,
                String(body.blurb || '').trim(),
                String(body.blurb_ar || '').trim(),
                JSON.stringify(specPairs(body)),
                body.image_id || null,
                body.featured ? 1 : 0,
                body.published ? 1 : 0,
                parseInt(body.position, 10) || 0,
                now,
                now,
            ],
        );
        flash(req, 'ok', `Product “${name}” created.`);
        res.redirect('/admin/products');
    } catch (error) {
        next(error);
    }
});

router.post('/products/:id', requireArea('products'), async (req, res, next) => {
    try {
        const body = req.body;
        const existing = await get('SELECT * FROM products WHERE id = ?', [req.params.id]);
        if (!existing) return next();
        const name = String(body.name || '').trim() || existing.name;
        await run(
            `UPDATE products SET slug = ?, name = ?, name_ar = ?, category_id = ?, blurb = ?, blurb_ar = ?, specs = ?, image = ?, featured = ?, published = ?, position = ?, updated_at = ?
             WHERE id = ?`,
            [
                slugify(body.slug || name, 'product'),
                name,
                String(body.name_ar || '').trim(),
                body.category_id || null,
                String(body.blurb || '').trim(),
                String(body.blurb_ar || '').trim(),
                JSON.stringify(specPairs(body)),
                body.image_id || null,
                body.featured ? 1 : 0,
                body.published ? 1 : 0,
                parseInt(body.position, 10) || 0,
                new Date().toISOString(),
                existing.id,
            ],
        );
        flash(req, 'ok', `Product “${name}” saved.`);
        res.redirect('/admin/products');
    } catch (error) {
        next(error);
    }
});

router.post('/products/:id/delete', requireArea('products'), async (req, res, next) => {
    try {
        await run('DELETE FROM products WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'Product deleted.');
        res.redirect('/admin/products');
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------- categories -- */

router.get('/categories', requireArea('products'), async (req, res, next) => {
    try {
        const categories = await all(
            `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
             FROM categories c ORDER BY c.position, c.name`,
        );
        res.render('admin/categories', { title: 'Categories', categories });
    } catch (error) {
        next(error);
    }
});

router.post('/categories', requireArea('products'), async (req, res, next) => {
    try {
        const name = String(req.body.name || '').trim();
        if (!name) return res.redirect('/admin/categories');
        await run('INSERT INTO categories (id, slug, name, name_ar, tagline, blurb, blurb_ar, art, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
            newId('cat_'),
            slugify(req.body.slug || name, 'category'),
            name,
            String(req.body.name_ar || '').trim(),
            String(req.body.tagline || '').trim(),
            String(req.body.blurb || '').trim(),
            String(req.body.blurb_ar || '').trim(),
            String(req.body.art || 'wire'),
            parseInt(req.body.position, 10) || 0,
        ]);
        flash(req, 'ok', 'Category created.');
        res.redirect('/admin/categories');
    } catch (error) {
        next(error);
    }
});

router.post('/categories/:id', requireArea('products'), async (req, res, next) => {
    try {
        const existing = await get('SELECT * FROM categories WHERE id = ?', [req.params.id]);
        if (!existing) return next();
        const name = String(req.body.name || '').trim() || existing.name;
        await run('UPDATE categories SET slug = ?, name = ?, name_ar = ?, tagline = ?, blurb = ?, blurb_ar = ?, art = ?, position = ? WHERE id = ?', [
            slugify(req.body.slug || name, 'category'),
            name,
            String(req.body.name_ar || '').trim(),
            String(req.body.tagline || '').trim(),
            String(req.body.blurb || '').trim(),
            String(req.body.blurb_ar || '').trim(),
            String(req.body.art || 'wire'),
            parseInt(req.body.position, 10) || 0,
            existing.id,
        ]);
        flash(req, 'ok', 'Category saved.');
        res.redirect('/admin/categories');
    } catch (error) {
        next(error);
    }
});

router.post('/categories/:id/delete', requireArea('products'), async (req, res, next) => {
    try {
        await run('UPDATE products SET category_id = NULL WHERE category_id = ?', [req.params.id]);
        await run('DELETE FROM categories WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'Category deleted. Its products are now uncategorised.');
        res.redirect('/admin/categories');
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------------ posts -- */

router.get('/posts', requireArea('posts'), async (req, res, next) => {
    try {
        const status = ['published', 'draft', 'scheduled'].includes(req.query.status) ? req.query.status : null;
        const posts = status
            ? await all('SELECT * FROM posts WHERE status = ? ORDER BY updated_at DESC', [status])
            : await all('SELECT * FROM posts ORDER BY updated_at DESC');
        res.render('admin/posts', { title: 'Blog', posts, status });
    } catch (error) {
        next(error);
    }
});

async function postFormData() {
    const tags = await all('SELECT * FROM tags ORDER BY name');
    const media = await all('SELECT id, original_name, alt FROM media ORDER BY created_at DESC LIMIT 60');
    return { tags, media };
}

router.get('/posts/new', requireArea('posts'), async (req, res, next) => {
    try {
        const { tags, media } = await postFormData();
        res.render('admin/post-form', { title: 'New post', post: null, postTags: [], tags, media });
    } catch (error) {
        next(error);
    }
});

router.get('/posts/:id/edit', requireArea('posts'), async (req, res, next) => {
    try {
        const post = await get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
        if (!post) return next();
        const { tags, media } = await postFormData();
        const rows = await all('SELECT t.* FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ?', [post.id]);
        post.tagsList = rows.map((r) => r.name).join(', ');
        res.render('admin/post-form', { title: `Edit ${post.title}`, post, postTags: rows.map((r) => r.id), tags, media });
    } catch (error) {
        next(error);
    }
});

async function savePostTags(postId, raw) {
    await run('DELETE FROM post_tags WHERE post_id = ?', [postId]);
    const names = String(raw || '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);
    for (const name of names) {
        const slug = slugify(name, 'tag');
        let tag = await get('SELECT * FROM tags WHERE slug = ?', [slug]);
        if (!tag) {
            const id = newId('tag_');
            await run('INSERT INTO tags (id, slug, name) VALUES (?, ?, ?)', [id, slug, name]);
            tag = { id, slug, name };
        }
        await run('INSERT INTO post_tags (post_id, tag_id) VALUES (?, ?)', [postId, tag.id]);
    }
}

function postStatus(body) {
    const status = ['draft', 'published', 'scheduled'].includes(body.status) ? body.status : 'draft';
    let publishedAt = String(body.published_at || '').trim();
    if (publishedAt) {
        const parsed = new Date(publishedAt);
        if (!Number.isNaN(parsed.getTime())) publishedAt = parsed.toISOString();
        else publishedAt = null;
    } else {
        publishedAt = status === 'published' ? new Date().toISOString() : null;
    }
    return { status, publishedAt };
}

router.post('/posts', requireArea('posts'), async (req, res, next) => {
    try {
        const body = req.body;
        const title = String(body.title || '').trim();
        if (!title) return res.redirect('/admin/posts/new');
        const { status, publishedAt } = postStatus(body);
        const id = newId('post_');
        const now = new Date().toISOString();
        const html = sanitizeHtml(body.body || '');
        await run(
            `INSERT INTO posts (id, slug, title, excerpt, body, cover_image, status, published_at, author_id, seo_title, seo_description, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                id,
                slugify(body.slug || title, 'post'),
                title,
                String(body.excerpt || '').trim() || excerptFrom(html),
                html,
                body.cover_image || null,
                status,
                publishedAt,
                req.user.id,
                String(body.seo_title || '').trim() || title,
                String(body.seo_description || '').trim() || excerptFrom(html, 155),
                now,
                now,
            ],
        );
        await savePostTags(id, body.tags);
        flash(req, 'ok', `Post “${title}” created.`);
        res.redirect('/admin/posts');
    } catch (error) {
        next(error);
    }
});

router.post('/posts/:id', requireArea('posts'), async (req, res, next) => {
    try {
        const existing = await get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
        if (!existing) return next();
        const body = req.body;
        const title = String(body.title || '').trim() || existing.title;
        const { status, publishedAt } = postStatus(body);
        const html = sanitizeHtml(body.body || '');
        await run(
            `UPDATE posts SET slug = ?, title = ?, excerpt = ?, body = ?, cover_image = ?, status = ?, published_at = ?, seo_title = ?, seo_description = ?, updated_at = ?
             WHERE id = ?`,
            [
                slugify(body.slug || title, 'post'),
                title,
                String(body.excerpt || '').trim() || excerptFrom(html),
                html,
                body.cover_image || null,
                status,
                publishedAt,
                String(body.seo_title || '').trim() || title,
                String(body.seo_description || '').trim() || excerptFrom(html, 155),
                new Date().toISOString(),
                existing.id,
            ],
        );
        await savePostTags(existing.id, body.tags);
        flash(req, 'ok', `Post “${title}” saved.`);
        res.redirect('/admin/posts');
    } catch (error) {
        next(error);
    }
});

router.post('/posts/:id/delete', requireArea('posts'), async (req, res, next) => {
    try {
        await run('DELETE FROM post_tags WHERE post_id = ?', [req.params.id]);
        await run('DELETE FROM posts WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'Post deleted.');
        res.redirect('/admin/posts');
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------------ pages -- */

router.get('/pages', requireArea('pages'), async (req, res, next) => {
    try {
        const pages = await all('SELECT * FROM pages ORDER BY title');
        res.render('admin/pages', { title: 'Pages', pages });
    } catch (error) {
        next(error);
    }
});

router.get('/pages/new', requireArea('pages'), (req, res) => {
    res.render('admin/page-form', { title: 'New page', page: null });
});

router.get('/pages/:id/edit', requireArea('pages'), async (req, res, next) => {
    try {
        const page = await get('SELECT * FROM pages WHERE id = ?', [req.params.id]);
        if (!page) return next();
        res.render('admin/page-form', { title: `Edit ${page.title}`, page });
    } catch (error) {
        next(error);
    }
});

router.post('/pages', requireArea('pages'), async (req, res, next) => {
    try {
        const title = String(req.body.title || '').trim();
        if (!title) return res.redirect('/admin/pages/new');
        const now = new Date().toISOString();
        await run(
            'INSERT INTO pages (id, slug, title, title_ar, body, body_ar, seo_title, seo_description, published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                newId('pg_'),
                slugify(req.body.slug || title, 'page'),
                title,
                String(req.body.title_ar || '').trim(),
                sanitizeHtml(req.body.body || ''),
                sanitizeHtml(req.body.body_ar || ''),
                String(req.body.seo_title || '').trim() || title,
                String(req.body.seo_description || '').trim(),
                req.body.published ? 1 : 0,
                now,
                now,
            ],
        );
        flash(req, 'ok', `Page “${title}” created.`);
        res.redirect('/admin/pages');
    } catch (error) {
        next(error);
    }
});

router.post('/pages/:id', requireArea('pages'), async (req, res, next) => {
    try {
        const existing = await get('SELECT * FROM pages WHERE id = ?', [req.params.id]);
        if (!existing) return next();
        const title = String(req.body.title || '').trim() || existing.title;
        await run(
            'UPDATE pages SET slug = ?, title = ?, title_ar = ?, body = ?, body_ar = ?, seo_title = ?, seo_description = ?, published = ?, updated_at = ? WHERE id = ?',
            [
                slugify(req.body.slug || title, 'page'),
                title,
                String(req.body.title_ar || '').trim(),
                sanitizeHtml(req.body.body || ''),
                sanitizeHtml(req.body.body_ar || ''),
                String(req.body.seo_title || '').trim() || title,
                String(req.body.seo_description || '').trim(),
                req.body.published ? 1 : 0,
                new Date().toISOString(),
                existing.id,
            ],
        );
        flash(req, 'ok', `Page “${title}” saved.`);
        res.redirect('/admin/pages');
    } catch (error) {
        next(error);
    }
});

router.get('/pages/:id/blocks', requireArea('pages'), async (req, res, next) => {
    try {
        const page = await get('SELECT * FROM pages WHERE id = ?', [req.params.id]);
        if (!page) return next();
        res.render('admin/page-blocks', {
            title: `Blocks — ${page.title}`,
            page,
            blocks: parseBlocks(page.blocks),
            types: TYPES,
            categories: await all('SELECT slug, name FROM categories ORDER BY position'),
        });
    } catch (error) {
        next(error);
    }
});

router.post('/pages/:id/blocks', requireArea('pages'), async (req, res, next) => {
    try {
        if (!checkCsrf(req)) return res.redirect(`/admin/pages/${req.params.id}/blocks`);
        const page = await get('SELECT * FROM pages WHERE id = ?', [req.params.id]);
        if (!page) return next();
        const raw = String(req.body.blocks || '[]');
        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (error) {
            flash(req, 'error', 'The blocks could not be read. Nothing was saved.');
            return res.redirect(`/admin/pages/${page.id}/blocks`);
        }
        const clean = parseBlocks(parsed);
        const title = String(req.body.title || '').trim() || page.title;
        await run(
            'UPDATE pages SET title = ?, slug = ?, blocks = ?, published = ?, updated_at = ? WHERE id = ?',
            [
                title,
                slugify(req.body.slug || title, 'page'),
                JSON.stringify(clean),
                req.body.published ? 1 : 0,
                new Date().toISOString(),
                page.id,
            ],
        );
        clearSettingsCache();
        flash(req, 'ok', `Page “${title}” saved with ${clean.length} block${clean.length === 1 ? '' : 's'}.`);
        res.redirect(`/admin/pages/${page.id}/blocks`);
    } catch (error) {
        next(error);
    }
});

router.post('/pages/:id/preview', requireArea('pages'), async (req, res, next) => {
    try {
        const page = await get('SELECT * FROM pages WHERE id = ?', [req.params.id]);
        if (!page) return next();
        let blocks = parseBlocks(page.blocks);
        if (req.body && typeof req.body.blocks === 'string') {
            try {
                blocks = parseBlocks(JSON.parse(req.body.blocks));
            } catch (error) {
                /* keep the saved blocks */
            }
        }
        const body = await renderBlocks(blocks, {
            mediaUrl: res.locals.mediaUrl,
            query: all,
            csrf: res.locals.csrf,
            settings: res.locals.s,
        });
        res.render('public/page', {
            title: `Preview — ${req.body.title || page.title}`,
            page: Object.assign({}, page, { title: req.body.title || page.title, body }),
            preview: true,
        });
    } catch (error) {
        next(error);
    }
});

router.post('/pages/:id/delete', requireArea('pages'), async (req, res, next) => {
    try {
        await run('DELETE FROM pages WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'Page deleted.');
        res.redirect('/admin/pages');
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------------ media -- */

router.get('/media', requireArea('media'), async (req, res, next) => {
    try {
        const media = await all('SELECT id, filename, original_name, mime, size, alt, created_at FROM media ORDER BY created_at DESC');
        res.render('admin/media', { title: 'Media', media });
    } catch (error) {
        next(error);
    }
});

router.post('/media', requireArea('media'), upload.single('file'), async (req, res, next) => {
    try {
        if (req.body._csrf !== req.session.csrf) {
            return res.status(400).render('admin/error', { title: 'Session expired', error: { message: 'The form expired. Reload the page and upload again.' } });
        }
        if (!req.file) {
            flash(req, 'error', 'Choose an image to upload.');
            return res.redirect('/admin/media');
        }
        await run(
            'INSERT INTO media (id, filename, original_name, mime, size, alt, data, created_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                newId('med_'),
                req.file.originalname,
                req.file.originalname,
                req.file.mimetype,
                req.file.size,
                String(req.body.alt || '').trim(),
                req.file.buffer.toString('base64'),
                new Date().toISOString(),
                req.user.id,
            ],
        );
        flash(req, 'ok', 'Image uploaded.');
        res.redirect('/admin/media');
    } catch (error) {
        next(error);
    }
});

router.post('/media/upload', requireArea('media'), upload.single('file'), async (req, res, next) => {
    try {
        if (req.body._csrf !== req.session.csrf) return res.status(400).json({ ok: false, error: 'Session expired' });
        if (!req.file) return res.status(400).json({ ok: false, error: 'No file' });
        const id = newId('med_');
        await run(
            'INSERT INTO media (id, filename, original_name, mime, size, alt, data, created_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [id, req.file.originalname, req.file.originalname, req.file.mimetype, req.file.size, '', req.file.buffer.toString('base64'), new Date().toISOString(), req.user.id],
        );
        res.json({ ok: true, id, url: `/media/${id}` });
    } catch (error) {
        next(error);
    }
});

router.post('/media/:id', requireArea('media'), async (req, res, next) => {
    try {
        await run('UPDATE media SET alt = ? WHERE id = ?', [String(req.body.alt || '').trim(), req.params.id]);
        flash(req, 'ok', 'Alt text saved.');
        res.redirect('/admin/media');
    } catch (error) {
        next(error);
    }
});

router.post('/media/:id/delete', requireArea('media'), async (req, res, next) => {
    try {
        await run('DELETE FROM media WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'Image deleted.');
        res.redirect('/admin/media');
    } catch (error) {
        next(error);
    }
});

/* ----------------------------------------------------------------- quotes -- */

router.get('/quotes', requireArea('quotes'), async (req, res, next) => {
    try {
        const status = ['new', 'contacted', 'won', 'lost'].includes(req.query.status) ? req.query.status : null;
        const quotes = status
            ? await all('SELECT * FROM quotes WHERE status = ? ORDER BY created_at DESC', [status])
            : await all('SELECT * FROM quotes ORDER BY created_at DESC');
        const counts = await all('SELECT status, COUNT(*) AS c FROM quotes GROUP BY status');
        res.render('admin/quotes', { title: 'Requests', quotes, status, counts });
    } catch (error) {
        next(error);
    }
});

router.get('/quotes/:id', requireArea('quotes'), async (req, res, next) => {
    try {
        const quote = await get('SELECT * FROM quotes WHERE id = ?', [req.params.id]);
        if (!quote) return next();
        const items = await all('SELECT * FROM quote_items WHERE quote_id = ?', [quote.id]);
        res.render('admin/quote', { title: `Request ${quote.ref}`, quote, items });
    } catch (error) {
        next(error);
    }
});

router.post('/quotes/:id/status', requireArea('quotes'), async (req, res, next) => {
    try {
        const status = ['new', 'contacted', 'won', 'lost'].includes(req.body.status) ? req.body.status : 'new';
        await run('UPDATE quotes SET status = ? WHERE id = ?', [status, req.params.id]);
        flash(req, 'ok', 'Status updated.');
        res.redirect(`/admin/quotes/${req.params.id}`);
    } catch (error) {
        next(error);
    }
});

router.post('/quotes/:id/delete', requireArea('quotes'), async (req, res, next) => {
    try {
        await run('DELETE FROM quote_items WHERE quote_id = ?', [req.params.id]);
        await run('DELETE FROM quotes WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'Request deleted.');
        res.redirect('/admin/quotes');
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------- navigation -- */

router.get('/navigation', requireArea('settings'), async (req, res, next) => {
    try {
        const items = await all('SELECT * FROM nav_items ORDER BY location, position, label');
        res.render('admin/navigation', { title: 'Navigation', items });
    } catch (error) {
        next(error);
    }
});

router.post('/navigation', requireArea('settings'), async (req, res, next) => {
    try {
        const ids = [].concat(req.body.id || []);
        for (const id of ids) {
            await run('UPDATE nav_items SET label = ?, label_ar = ?, url = ?, position = ?, visible = ? WHERE id = ?', [
                String(req.body[`label_${id}`] || '').trim(),
                String(req.body[`label_ar_${id}`] || '').trim(),
                String(req.body[`url_${id}`] || '').trim(),
                parseInt(req.body[`position_${id}`], 10) || 0,
                req.body[`visible_${id}`] ? 1 : 0,
                id,
            ]);
        }
        flash(req, 'ok', 'Navigation saved.');
        res.redirect('/admin/navigation');
    } catch (error) {
        next(error);
    }
});

router.post('/navigation/add', requireArea('settings'), async (req, res, next) => {
    try {
        const label = String(req.body.label || '').trim();
        const url = String(req.body.url || '').trim();
        if (label && url) {
            await run('INSERT INTO nav_items (id, label, label_ar, url, location, position, visible) VALUES (?, ?, ?, ?, ?, ?, 1)', [
                newId('nav_'),
                label,
                String(req.body.label_ar || '').trim(),
                url,
                String(req.body.location || 'header'),
                parseInt(req.body.position, 10) || 99,
            ]);
            flash(req, 'ok', 'Link added.');
        }
        res.redirect('/admin/navigation');
    } catch (error) {
        next(error);
    }
});

router.post('/navigation/:id/delete', requireArea('settings'), async (req, res, next) => {
    try {
        await run('DELETE FROM nav_items WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'Link removed.');
        res.redirect('/admin/navigation');
    } catch (error) {
        next(error);
    }
});

/* --------------------------------------------------------------- settings -- */

const SETTING_FIELDS = [
    ['site_name', 'Site name'],
    ['site_legal', 'Legal name'],
    ['tagline', 'Tagline'],
    ['site_description', 'Short description'],
    ['hotline', 'Hotline'],
    ['phone', 'Phone'],
    ['email', 'Email'],
    ['sales_email', 'Sales email'],
    ['address', 'Address'],
    ['hours', 'Working hours'],
    ['footer_note', 'Footer note'],
    ['seo_title', 'Default SEO title'],
    ['seo_description', 'Default SEO description'],
    ['quote_notice', 'Quote page notice'],
    ['whatsapp_number', 'WhatsApp number (with country code)'],
    ['hero_video', 'Hero video URL (mp4, leave empty to use images)'],
    ['hero_poster', 'Hero video poster (media ID)'],
    ['hero_slides', 'Hero slides (media IDs or image URLs, comma separated)'],
    ['hero_animation', 'Hero animation (kenburns or fade)'],
    ['site_name_ar', 'Site name (Arabic)'],
    ['tagline_ar', 'Tagline (Arabic)'],
    ['site_description_ar', 'Short description (Arabic)'],
    ['footer_note_ar', 'Footer note (Arabic)'],
    ['quote_notice_ar', 'Quote page notice (Arabic)'],
];

const THEME_FIELD = 'theme';

router.get('/settings', requireArea('settings'), async (req, res, next) => {
    try {
        const current = await settings();
        const { THEMES } = require('../lib/themes');
        res.render('admin/settings', { title: 'Settings', current, fields: SETTING_FIELDS, themes: THEMES });
    } catch (error) {
        next(error);
    }
});

router.post('/settings', requireArea('settings'), async (req, res, next) => {
    try {
        const { setSetting } = require('../lib/schema');
        for (const [key] of SETTING_FIELDS) {
            await setSetting(key, String(req.body[key] ?? '').trim());
        }
        const { IDS } = require('../lib/themes');
        if (IDS.includes(String(req.body.theme || ''))) await setSetting(THEME_FIELD, String(req.body.theme));
        clearSettingsCache();
        flash(req, 'ok', 'Settings saved.');
        res.redirect('/admin/settings');
    } catch (error) {
        next(error);
    }
});

/* ------------------------------------------------------------------ users -- */

router.get('/users', requireArea('users'), async (req, res, next) => {
    try {
        const users = await all('SELECT id, name, email, role, active, created_at, last_login_at FROM users ORDER BY created_at');
        res.render('admin/users', { title: 'Users', users, roles: ROLES });
    } catch (error) {
        next(error);
    }
});

router.get('/users/new', requireArea('users'), (req, res) => {
    res.render('admin/user-form', { title: 'New user', user: null, roles: ROLES });
});

router.get('/users/:id/edit', requireArea('users'), async (req, res, next) => {
    try {
        const user = await get('SELECT id, name, email, role, active FROM users WHERE id = ?', [req.params.id]);
        if (!user) return next();
        res.render('admin/user-form', { title: `Edit ${user.name}`, user, roles: ROLES });
    } catch (error) {
        next(error);
    }
});

router.post('/users', requireArea('users'), async (req, res, next) => {
    try {
        const { name, email, password, role } = req.body;
        if (!name || !email || !password) {
            flash(req, 'error', 'Name, email and password are required.');
            return res.redirect('/admin/users/new');
        }
        const existing = await get('SELECT id FROM users WHERE lower(email) = lower(?)', [email]);
        if (existing) {
            flash(req, 'error', 'That email is already in use.');
            return res.redirect('/admin/users/new');
        }
        await run('INSERT INTO users (id, name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
            newId('usr_'),
            String(name).trim(),
            String(email).trim(),
            bcrypt.hashSync(String(password), 10),
            ROLES.includes(role) ? role : 'editor',
            req.body.active ? 1 : 0,
            new Date().toISOString(),
        ]);
        flash(req, 'ok', 'User created.');
        res.redirect('/admin/users');
    } catch (error) {
        next(error);
    }
});

router.post('/users/:id', requireArea('users'), async (req, res, next) => {
    try {
        const existing = await get('SELECT * FROM users WHERE id = ?', [req.params.id]);
        if (!existing) return next();
        const role = ROLES.includes(req.body.role) ? req.body.role : existing.role;
        const active = req.body.active ? 1 : 0;
        if (existing.id === req.user.id && (role !== 'admin' || active === 0)) {
            flash(req, 'error', 'You cannot remove your own admin access.');
            return res.redirect(`/admin/users/${existing.id}/edit`);
        }
        await run('UPDATE users SET name = ?, email = ?, role = ?, active = ? WHERE id = ?', [
            String(req.body.name || existing.name).trim(),
            String(req.body.email || existing.email).trim(),
            role,
            active,
            existing.id,
        ]);
        if (req.body.password) {
            await run('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(String(req.body.password), 10), existing.id]);
        }
        flash(req, 'ok', 'User saved.');
        res.redirect('/admin/users');
    } catch (error) {
        next(error);
    }
});

router.post('/users/:id/delete', requireArea('users'), async (req, res, next) => {
    try {
        if (req.params.id === req.user.id) {
            flash(req, 'error', 'You cannot delete your own account.');
            return res.redirect('/admin/users');
        }
        await run('DELETE FROM users WHERE id = ?', [req.params.id]);
        flash(req, 'ok', 'User deleted.');
        res.redirect('/admin/users');
    } catch (error) {
        next(error);
    }
});

module.exports = router;
