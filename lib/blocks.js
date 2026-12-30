'use strict';
const { esc, sanitizeHtml } = require('./helpers');

const TYPES = [
    { id: 'heading', label: 'Heading' },
    { id: 'text', label: 'Text' },
    { id: 'image', label: 'Image' },
    { id: 'gallery', label: 'Gallery' },
    { id: 'video', label: 'Video' },
    { id: 'columns', label: 'Columns' },
    { id: 'button', label: 'Button' },
    { id: 'quote', label: 'Quote' },
    { id: 'list', label: 'List' },
    { id: 'table', label: 'Table' },
    { id: 'products', label: 'Product grid' },
    { id: 'faq', label: 'FAQ / accordion' },
    { id: 'tabs', label: 'Tabs' },
    { id: 'contact', label: 'Contact form' },
    { id: 'divider', label: 'Divider' },
    { id: 'html', label: 'Custom HTML' }
];

const TYPE_LABEL = TYPES.reduce((acc, t) => Object.assign(acc, { [t.id]: t.label }), {});

function text(value) {
    return esc(String(value == null ? '' : value));
}

function stripScripts(html) {
    return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/ on[a-z]+\s*=\s*"[^"]*"/gi, '');
}

function safeUrl(url) {
    const value = String(url || '').trim();
    if (!value) return '';
    if (/^(https?:|mailto:|tel:|\/|#)/i.test(value)) return value;
    return '';
}

function parseBlocks(raw) {
    if (!raw) return [];
    try {
        const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!Array.isArray(data)) return [];
        return data.filter((b) => b && TYPE_LABEL[b.type]).map((b) => ({
            type: b.type,
            data: b.data && typeof b.data === 'object' ? b.data : {}
        }));
    } catch (error) {
        return [];
    }
}

function mediaSrc(ctx, id) {
    if (!id) return '';
    if (ctx && typeof ctx.mediaUrl === 'function') return ctx.mediaUrl(id) || '';
    return '/media/' + encodeURIComponent(id);
}

function embedUrl(url) {
    const value = String(url || '');
    const yt = value.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
    if (yt) return { kind: 'iframe', src: 'https://www.youtube.com/embed/' + yt[1] };
    const vimeo = value.match(/vimeo\.com\/(\d+)/);
    if (vimeo) return { kind: 'iframe', src: 'https://player.vimeo.com/video/' + vimeo[1] };
    if (/\.(mp4|webm|ogg)(\?|$)/i.test(value)) return { kind: 'video', src: value };
    return { kind: 'none', src: '' };
}

async function renderProductGrid(data, ctx) {
    const limit = Math.min(Math.max(parseInt(data.limit, 10) || 6, 1), 24);
    const query = ctx && ctx.query;
    if (!query) return '';
    let rows = [];
    if (data.category) {
        const found = await query('SELECT * FROM categories WHERE slug = ?', [data.category]);
        const category = Array.isArray(found) ? found[0] : found;
        if (category) {
            rows = await query(
                'SELECT * FROM products WHERE published = 1 AND category_id = ? ORDER BY position LIMIT ' + limit,
                [category.id]
            );
        }
    } else {
        rows = await query('SELECT * FROM products WHERE published = 1 ORDER BY featured DESC, position LIMIT ' + limit);
    }
    if (!rows.length) return '';
    const cards = rows.map((p) => `
      <article class="ng-b-product">
        <a class="ng-b-product-name" href="/product/${encodeURIComponent(p.slug)}">${text(p.name)}</a>
        <p>${text(p.blurb || '')}</p>
        <a class="ng-b-product-link" href="/product/${encodeURIComponent(p.slug)}">Details</a>
      </article>`).join('');
    return `<div class="ng-b"><div class="ng-b-products">${cards}</div></div>`;
}

function renderContact(data, ctx) {
    const csrf = ctx && ctx.csrf ? ctx.csrf : '';
    const notice = (ctx && ctx.settings && ctx.settings.quote_notice) || '';
    return `<div class="ng-b"><form class="ng-b-contact" method="post" action="/contact">
      <input type="hidden" name="_csrf" value="${text(csrf)}">
      <div class="ng-b-contact-row">
        <label><span>Your name</span><input name="name" required></label>
        <label><span>Email</span><input type="email" name="email" required></label>
      </div>
      <div class="ng-b-contact-row">
        <label><span>Company</span><input name="company"></label>
        <label><span>Phone</span><input name="phone"></label>
      </div>
      <label><span>Message</span><textarea name="message" rows="4" required></textarea></label>
      <button type="submit" class="ng-b-btn">${text(data.label || 'Send message')}</button>
      ${notice ? `<p class="ng-b-note">${text(notice)}</p>` : ''}
    </form></div>`;
}

async function renderBlock(block, ctx) {
    const d = block.data || {};
    switch (block.type) {
        case 'heading': {
            const level = ['h1', 'h2', 'h3', 'h4'].includes(d.level) ? d.level : 'h2';
            return `<div class="ng-b"><${level} class="ng-b-heading">${text(d.text)}</${level}></div>`;
        }
        case 'text':
            return `<div class="ng-b"><div class="ng-b-text">${sanitizeHtml(d.html || '')}</div></div>`;
        case 'image': {
            const src = mediaSrc(ctx, d.id);
            if (!src) return '';
            const width = ['narrow', 'wide', 'full'].includes(d.width) ? d.width : 'wide';
            return `<div class="ng-b ng-b-image ng-b-image--${width}">
              <img src="${text(src)}" alt="${text(d.alt || '')}" loading="lazy">
              ${d.caption ? `<figcaption>${text(d.caption)}</figcaption>` : ''}
            </div>`;
        }
        case 'gallery': {
            const ids = Array.isArray(d.ids) ? d.ids : String(d.ids || '').split(/[\s,]+/).filter(Boolean);
            if (!ids.length) return '';
            const items = ids.map((id) => `<img src="${text(mediaSrc(ctx, id))}" alt="${text(d.alt || '')}" loading="lazy">`).join('');
            return `<div class="ng-b ng-b-gallery">${items}</div>`;
        }
        case 'video': {
            const embed = embedUrl(d.url);
            if (!embed.src) return '';
            const frame = embed.kind === 'iframe'
                ? `<iframe src="${text(embed.src)}" title="${text(d.caption || 'Video')}" loading="lazy" allowfullscreen></iframe>`
                : `<video controls src="${text(embed.src)}"></video>`;
            return `<div class="ng-b ng-b-video">${frame}${d.caption ? `<p class="ng-b-note">${text(d.caption)}</p>` : ''}</div>`;
        }
        case 'columns': {
            const items = Array.isArray(d.items) && d.items.length ? d.items : ['', ''];
            const cols = items.map((html) => `<div class="ng-b-col">${sanitizeHtml(html || '')}</div>`).join('');
            return `<div class="ng-b"><div class="ng-b-columns ng-b-columns--${items.length}">${cols}</div></div>`;
        }
        case 'button': {
            const url = safeUrl(d.url);
            if (!url) return '';
            const style = d.style === 'ghost' ? ' ng-b-btn--ghost' : '';
            return `<div class="ng-b ng-b-button"><a class="ng-b-btn${style}" href="${text(url)}">${text(d.label || 'Read more')}</a></div>`;
        }
        case 'quote':
            return `<div class="ng-b"><blockquote class="ng-b-quote">${sanitizeHtml(d.text || '')}${d.cite ? `<cite>${text(d.cite)}</cite>` : ''}</blockquote></div>`;
        case 'list': {
            const items = (Array.isArray(d.items) ? d.items : String(d.items || '').split('\n')).filter((x) => String(x).trim());
            if (!items.length) return '';
            const tag = d.ordered ? 'ol' : 'ul';
            return `<div class="ng-b"><${tag} class="ng-b-list">${items.map((i) => `<li>${text(i)}</li>`).join('')}</${tag}></div>`;
        }
        case 'table': {
            const head = (Array.isArray(d.head) ? d.head : String(d.head || '').split('|')).map((h) => String(h).trim());
            const rows = (Array.isArray(d.rows) ? d.rows : []).map((r) => (Array.isArray(r) ? r : String(r).split('|')));
            if (!head.length && !rows.length) return '';
            const thead = head.length ? `<thead><tr>${head.map((h) => `<th>${text(h)}</th>`).join('')}</tr></thead>` : '';
            const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${text(String(c).trim())}</td>`).join('')}</tr>`).join('')}</tbody>`;
            return `<div class="ng-b ng-b-tablewrap"><table class="ng-b-table">${thead}${tbody}</table></div>`;
        }
        case 'products':
            return renderProductGrid(d, ctx);
        case 'faq': {
            const items = Array.isArray(d.items) ? d.items : [];
            if (!items.length) return '';
            return `<div class="ng-b"><div class="ng-b-faq">${items.map((i) => `
              <details><summary>${text(i.q || '')}</summary><div>${sanitizeHtml(i.a || '')}</div></details>`).join('')}</div></div>`;
        }
        case 'tabs': {
            const items = Array.isArray(d.items) ? d.items.filter((i) => i && (i.label || i.html)) : [];
            if (!items.length) return '';
            const nav = items.map((i, index) => `<button type="button" class="ng-b-tab${index === 0 ? ' is-on' : ''}" data-tab="${index}">${text(i.label || 'Tab')}</button>`).join('');
            const panels = items.map((i, index) => `<div class="ng-b-tabpanel${index === 0 ? ' is-on' : ''}" data-panel="${index}">${sanitizeHtml(i.html || '')}</div>`).join('');
            return `<div class="ng-b ng-b-tabs"><div class="ng-b-tabnav" role="tablist">${nav}</div>${panels}</div>`;
        }
        case 'contact':
            return renderContact(d, ctx);
        case 'divider':
            return '<div class="ng-b ng-b-divider" role="separator"></div>';
        case 'html':
            return `<div class="ng-b ng-b-html">${stripScripts(d.html || '')}</div>`;
        default:
            return '';
    }
}

async function renderBlocks(blocks, ctx) {
    const list = parseBlocks(blocks);
    if (!list.length) return '';
    const out = [];
    for (const block of list) {
        try {
            const html = await renderBlock(block, ctx);
            if (html) out.push(html);
        } catch (error) {
            console.error('[blocks] render failed', block.type, error.message);
        }
    }
    return `<div class="ng-blocks">${out.join('\n')}</div>`;
}

module.exports = { TYPES, TYPE_LABEL, parseBlocks, renderBlocks };
