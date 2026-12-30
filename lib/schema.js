'use strict';
const bcrypt = require('bcryptjs');
const fs = require('node:fs');
const path = require('node:path');
const { all, get, run, exec, transaction, newId } = require('./db');

const DDL = [
    `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'editor',
        active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_login_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, tagline TEXT,
        blurb TEXT, art TEXT, position INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category_id TEXT,
        blurb TEXT, specs TEXT, image TEXT, featured INTEGER NOT NULL DEFAULT 0,
        published INTEGER NOT NULL DEFAULT 1, position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, excerpt TEXT,
        body TEXT, cover_image TEXT, status TEXT NOT NULL DEFAULT 'draft',
        published_at TEXT, author_id TEXT, seo_title TEXT, seo_description TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS tags (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS post_tags (post_id TEXT NOT NULL, tag_id TEXT NOT NULL, PRIMARY KEY (post_id, tag_id))`,
    `CREATE TABLE IF NOT EXISTS pages (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, body TEXT,
        blocks TEXT, seo_title TEXT, seo_description TEXT, published INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS media (
        id TEXT PRIMARY KEY, filename TEXT NOT NULL, original_name TEXT, mime TEXT, size INTEGER,
        alt TEXT, data TEXT, created_at TEXT NOT NULL, uploaded_by TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS quotes (
        id TEXT PRIMARY KEY, ref TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'quote',
        name TEXT, company TEXT, email TEXT, phone TEXT, message TEXT,
        status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS quote_items (
        id TEXT PRIMARY KEY, quote_id TEXT NOT NULL, product_id TEXT, product_name TEXT,
        quantity INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
    `CREATE TABLE IF NOT EXISTS nav_items (
        id TEXT PRIMARY KEY, label TEXT NOT NULL, url TEXT NOT NULL,
        location TEXT NOT NULL DEFAULT 'header', position INTEGER NOT NULL DEFAULT 0,
        visible INTEGER NOT NULL DEFAULT 1
    )`,
];

const DEFAULT_SETTINGS = {
    site_name: 'Nassar Group',
    whatsapp_number: '+201060685176',
    hero_video: '',
    hero_poster: '',
    hero_slides: '',
    hero_animation: 'kenburns',
    site_legal: 'Nassar Group for Wire & Steel Manufacturing',
    tagline: 'Built for strength',
    site_description:
        'Wire, mesh, fasteners and welding consumables made in Egypt for construction and industry, since 1971.',
    hotline: '19 000',
    phone: '+20 2 4476 1200',
    email: 'info@nassar-wire.com',
    sales_email: 'sales@nassar-wire.com',
    address: 'Industrial Zone, Kafr Salem, Qanater El Khayreya, Qalyubia, Egypt',
    hours: 'Sun to Thu, 8:00 – 17:00',
    footer_note: 'Prices on request · Made in Egypt',
    seo_title: 'Nassar Group — wire, mesh and fasteners since 1971',
    seo_description:
        'Nassar Group manufactures drawn and galvanized wire, expanded metal mesh, concrete fibers, fasteners and welding consumables in Egypt.',
    theme: 'classic',
    quote_notice: 'Nothing is ordered from this page. Add what you need and send the list, or take it to your own email.',
};

function nowIso() {
    return new Date().toISOString();
}

const ALTERS = [
    'ALTER TABLE pages ADD COLUMN blocks TEXT',
    'ALTER TABLE pages ADD COLUMN title_ar TEXT',
    'ALTER TABLE pages ADD COLUMN body_ar TEXT',
    'ALTER TABLE products ADD COLUMN name_ar TEXT',
    'ALTER TABLE products ADD COLUMN blurb_ar TEXT',
    'ALTER TABLE categories ADD COLUMN name_ar TEXT',
    'ALTER TABLE categories ADD COLUMN blurb_ar TEXT',
    'ALTER TABLE posts ADD COLUMN title_ar TEXT',
    'ALTER TABLE posts ADD COLUMN excerpt_ar TEXT',
    'ALTER TABLE posts ADD COLUMN body_ar TEXT',
    'ALTER TABLE nav_items ADD COLUMN label_ar TEXT',
];

async function migrate() {
    for (const statement of DDL) await exec(statement);
    for (const statement of ALTERS) {
        try {
            await exec(statement);
        } catch (error) {
            // column already exists
        }
    }
    const userCount = await get('SELECT COUNT(*) AS c FROM users');
    const total = Number(userCount?.c ?? userCount?.C ?? 0);
    if (total === 0) await seed();
}

async function setSetting(key, value) {
    const existing = await get('SELECT key FROM settings WHERE key = ?', [key]);
    if (existing) await run('UPDATE settings SET value = ? WHERE key = ?', [value, key]);
    else await run('INSERT INTO settings (key, value) VALUES (?, ?)', [key, value]);
}

async function seed() {
    const content = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'content.json'), 'utf8'));
    const created = nowIso();

    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) await setSetting(key, value);

    const password = process.env.SEED_ADMIN_PASSWORD || 'Admin!' + Math.random().toString(36).slice(2, 10);
    const email = process.env.SEED_ADMIN_EMAIL || 'admin@nassar-wire.com';
    await run(
        'INSERT INTO users (id, name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [newId('usr_'), 'Site administrator', email, bcrypt.hashSync(password, 10), 'admin', 1, created],
    );

    const catIds = {};
    let position = 0;
    for (const category of content.categories) {
        const id = newId('cat_');
        catIds[category.slug] = id;
        await run(
            'INSERT INTO categories (id, slug, name, tagline, blurb, art, position) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [id, category.slug, category.name, category.tagline, category.blurb, category.art, position++],
        );
    }

    position = 0;
    for (const product of content.products) {
        await run(
            `INSERT INTO products (id, slug, name, category_id, blurb, specs, image, featured, published, position, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                newId('prd_'),
                product.slug,
                product.name,
                catIds[product.category] || null,
                product.blurb,
                JSON.stringify(product.specs || []),
                null,
                position < 3 ? 1 : 0,
                1,
                position++,
                created,
                created,
            ],
        );
    }

    const nav = [
        ['Home', '/', 'header', 0],
        ['About', '/p/about', 'header', 1],
        ['Products', '/products', 'header', 2],
        ['Business', '/p/business', 'header', 3],
        ['Export', '/p/export', 'header', 4],
        ['Projects', '/p/projects', 'header', 5],
        ['Blog', '/blog', 'header', 6],
        ['Contact', '/contact', 'header', 7],
        ['About the group', '/p/about', 'footer_company', 0],
        ['Mission & vision', '/p/mission-vision', 'footer_company', 1],
        ['Strategic goals', '/p/strategic-goals', 'footer_company', 2],
        ['The founders', '/p/founders', 'footer_company', 3],
        ["Chairman's message", '/p/chairman', 'footer_company', 4],
        ['Export', '/p/export', 'footer_company', 5],
        ['All products', '/products', 'footer_products', 0],
        ['Blog', '/blog', 'footer_products', 1],
        ['Contact', '/contact', 'footer_products', 2],
        ['Quote list', '/cart', 'footer_products', 3],
    ];
    for (const [label, url, location, pos] of nav) {
        await run('INSERT INTO nav_items (id, label, url, location, position, visible) VALUES (?, ?, ?, ?, ?, 1)', [
            newId('nav_'),
            label,
            url,
            location,
            pos,
        ]);
    }

    // CMS pages seeded from the same copy as the static build.
    const pages = [
        {
            slug: 'about',
            title: 'About the group',
            body: `<p class="lead">In 1971 the first plant drew black annealed wire for the construction market. Wire was in short supply and contractors were importing it, so the business was built on one idea: make it here, to a gauge you can rely on.</p>
<p>Galvanizing followed, then nails and screws, welding consumables, and finally expanded metal for facades and ceilings. Each line was added when a customer asked for something we could not buy locally at the quality we wanted to sell.</p>
<h2>Milestones</h2>
<ul class="timeline">${content.milestones.map((m) => `<li><strong>${m.year}</strong><span>${m.text}</span></li>`).join('')}</ul>`,
        },
        {
            slug: 'mission-vision',
            title: 'Mission and vision',
            body: `<h2>Our mission</h2><p>To exceed our customers' expectations on quality, delivery and cost through continuous improvement and close contact with the people using the product, and to give our employees the conditions to reach their potential.</p>
<h2>Our vision</h2><p>To be the leading manufacturer and supplier of wire products in each region where we operate: the supplier a buyer calls first when a gauge, a coating or a delivery date has to be right.</p>`,
        },
        {
            slug: 'strategic-goals',
            title: 'Strategic goals and core values',
            body: `<div class="values">${content.values
                .map((v, i) => `<article class="value"><span class="num">${String(i + 1).padStart(2, '0')}</span><h3>${v.title}</h3><p>${v.body}</p></article>`)
                .join('')}</div>
<h2>Where the investment goes</h2><ul><li>Raise drawing and galvanizing capacity to keep lead times under three weeks for standard items.</li><li>Extend the export desk across North Africa, the Gulf and East Africa, with documentation ready at the port.</li><li>Add laboratory capacity so every incoming rod and every finished batch is tested in house.</li><li>Grow architectural mesh as a design-led line for facades, ceilings and cladding.</li></ul>`,
        },
        {
            slug: 'founders',
            title: 'The founders and the board',
            body: `<div class="people">${content.board
                .map((p) => `<article class="person"><h3>${p.name}</h3><p class="role">${p.role}</p><p>${p.note}</p></article>`)
                .join('')}</div>`,
        },
        {
            slug: 'chairman',
            title: "Chairman's message",
            body: `<p class="lead">When the company was established in 1971 we had one goal: to lead the manufacture of steel wire and nails in the Middle East.</p>
<p>It was a small factory producing drawn wire, but with a clear plan, a clear vision and a strategy that we kept revising, it grew into a position that is recognised well beyond the region.</p>
<p>I am confident that with continuous effort the group will reach the top of this field worldwide. We set ourselves difficult targets and we work on absorbing, improving and repeating: one team, working for the customer, committed to products that carry "Made in Egypt" and stand behind it.</p>
<p>I give you my word that the group will keep strengthening its competitiveness and supporting innovation, and I believe your trust in us will keep paying back at every level.</p>
<p class="sign"><strong>Megahed Nassar</strong><br>Chairman and Chief Executive Officer</p>`,
        },
        {
            slug: 'md-word',
            title: "Managing director's word",
            body: `<p class="lead">Since the group was established it has grown quickly into one of the largest integrated producers of wire and steel nails in the Middle East, and an active supplier in export markets.</p>
<p>Throughout its history the group has worked to be among the first to use the technologies available in this industry, and to keep investing in new plants. That is what raised our capacity and improved the quality of what leaves the gate.</p>
<p>Holding the position we have is not easy, so we keep developing: products made to standard specifications, tested in the laboratory before they are packed, and improved on the feedback of the people who use them.</p>
<p class="sign"><strong>Fathy Ellaw</strong><br>Managing Director</p>`,
        },
        {
            slug: 'business',
            title: 'How we do business',
            body: `<h2>Commercial vision</h2><p>To build an enduring competitive advantage by being unique, sustainable and difficult to substitute: a supplier whose gauge, coating and delivery date others have to match.</p>
<h2>Marketing strategy</h2><ul><li><strong>Awareness</strong> — familiarity comes first. Buyers who know the range call us before they write a specification.</li><li><strong>Availability</strong> — the right product, at the right time, to the right specification.</li><li><strong>Differentiation</strong> — customers stay because the offer is not the same as everyone else's: cut to order, tested, documented.</li></ul>
<h2>Sales strategy</h2><p>We aim to win new customers while keeping the ones we have, through better service rather than a lower price: technical support at specification stage, stock held for repeat items, and a named contact who answers.</p>`,
        },
        {
            slug: 'export',
            title: 'Export',
            body: `<p class="lead">Nails, wire and mesh shipped to North Africa, the Gulf and East Africa, packed for the sea.</p>
<h2>Neighbouring markets first</h2><p>The Middle East and North Africa is our main export region. Steady construction growth there keeps demand rising, and our plants sit close to the main sea and land routes, which shortens the run to the port.</p>
<p>Export packing, certificates of origin and test reports are prepared before the container is sealed, so nothing waits at the gate for paperwork.</p>
<h2>Loading and shipping</h2><ul><li>Covered storage keeps galvanized coils dry until loading.</li><li>Loading bays sized for containers, with the packing list checked against the seal.</li><li>FOB, CFR and CIF quoted per shipment.</li></ul>`,
        },
        {
            slug: 'projects',
            title: 'Projects',
            body: `<p class="lead">Reference packages, from housing to agricultural fencing.</p><div class="projects">${content.projects
                .map(
                    (p) =>
                        `<article class="project"><span class="chip">${p.sector}</span><h3>${p.name}</h3><p>${p.scope}</p><p class="muted">${p.year}</p></article>`,
                )
                .join('')}</div>`,
        },
        {
            slug: 'exhibitions',
            title: 'Exhibitions',
            body: `<p class="lead">Trade fairs and forums the group has taken part in, at home and abroad.</p><div class="projects">${content.exhibitions
                .map(
                    (e) =>
                        `<article class="project"><span class="chip">${e.place} · ${e.year}</span><h3>${e.name}</h3><p>${e.text}</p></article>`,
                )
                .join('')}</div>`,
        },
    ];

    for (const page of pages) {
        await run(
            'INSERT INTO pages (id, slug, title, body, seo_title, seo_description, published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
            [newId('pg_'), page.slug, page.title, page.body, `${page.title} — Nassar Group`, null, created, created],
        );
    }

    const tagRows = ['Industry', 'Product guide', 'Projects', 'Export'];
    const tagIds = {};
    for (const name of tagRows) {
        const id = newId('tag_');
        tagIds[name] = id;
        await run('INSERT INTO tags (id, slug, name) VALUES (?, ?, ?)', [id, name.toLowerCase().replace(/\s+/g, '-'), name]);
    }

    const posts = [
        {
            slug: 'choosing-the-right-galvanized-wire',
            title: 'How to choose the right galvanized wire for an outdoor job',
            excerpt:
                'Electro or hot dip, and how much zinc is enough. A short guide to picking a coating that survives the site, not just the invoice.',
            tags: ['Product guide'],
            body: `<p class="lead">Galvanizing is the difference between wire that lasts a season and wire that lasts a decade. The choice comes down to three numbers: wire diameter, zinc weight and how the wire will be handled on site.</p>
<h2>Electro or hot dip</h2><p>Electro galvanizing gives a thin, even layer, good for indoor work, tying and light fencing. Hot dip builds a heavier zinc layer that stands up to weather, coastal air and abrasion.</p>
<h2>How much zinc</h2><p>For general outdoor fencing, 60–120 g/m² is the working range. Coastal or industrial atmospheres call for the upper end, or a PVC coating over a galvanized core.</p>
<h2>Handling</h2><p>Zinc protects steel by sacrificial action, so a scratched coil still holds up. But dragging coils across concrete removes the layer before it reaches the site. Ask for export packing if the wire travels by sea.</p>`,
        },
        {
            slug: 'steel-fiber-floors-what-changes',
            title: 'What changes when you put steel fiber in a concrete floor',
            excerpt:
                'Less mesh, fewer joints, faster pours. Where end-hooked fiber earns its cost on an industrial slab, and where it does not.',
            tags: ['Industry', 'Projects'],
            body: `<p class="lead">Steel fiber does not make concrete stronger in compression. It changes what happens after the concrete cracks, which is where most floor failures start.</p>
<h2>Dosage</h2><p>15–45 kg/m³ is the usual range for industrial slabs. Below 15 the fiber controls plastic shrinkage only; above 40 you are buying toughness you may not need.</p>
<h2>Joints</h2><p>Fiber lets you widen joint spacing, and on some slabs drop sawn joints entirely. Fewer joints means fewer edges to spall under forklift traffic.</p>
<h2>Where it does not replace mesh</h2><p>Structural slabs designed for moment and punching shear still need reinforcement designed for those forces. Fiber is a toughness decision, not a substitute for structural design.</p>`,
        },
        {
            slug: 'export-packing-that-arrives-dry',
            title: 'Export packing: how coils arrive dry after three weeks at sea',
            excerpt: 'Condensation, not rain, is what ruins a container of galvanized wire. What we do before the doors close.',
            tags: ['Export'],
            body: `<p class="lead">A container crossing the Mediterranean in summer swings between 50°C in the sun and 15°C at night. That cycle pulls moisture out of the air and deposits it on cold steel.</p>
<h2>Dry the coil first</h2><p>Coils are stored covered and loaded dry. Wet packing traps the water for the whole voyage.</p>
<h2>Line the container</h2><p>Kraft paper or a liner on the walls and ceiling keeps condensation from dripping onto the top layer.</p>
<h2>Document what shipped</h2><p>Test reports and the packing list travel with the container, so the buyer can check coating weight against the order on arrival.</p>`,
        },
    ];

    for (const post of posts) {
        const id = newId('post_');
        const publishedAt = new Date(Date.now() - Math.floor(Math.random() * 20 + 1) * 86400000).toISOString();
        await run(
            `INSERT INTO posts (id, slug, title, excerpt, body, cover_image, status, published_at, author_id, seo_title, seo_description, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'published', ?, NULL, ?, ?, ?, ?)`,
            [id, post.slug, post.title, post.excerpt, post.body, null, publishedAt, post.title, post.excerpt, created, created],
        );
        for (const tagName of post.tags) {
            await run('INSERT INTO post_tags (post_id, tag_id) VALUES (?, ?)', [id, tagIds[tagName]]);
        }
    }

    console.log(`[seed] admin user ${email} created`);
    if (!process.env.SEED_ADMIN_PASSWORD) console.log(`[seed] generated admin password: ${password}`);
}

module.exports = { migrate, setSetting, DEFAULT_SETTINGS, nowIso };
