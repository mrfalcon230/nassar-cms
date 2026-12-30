import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgresql://neondb_owner:npg_AB4KltbeWDL3@ep-delicate-flower-bge0u2v1-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require', ssl: { rejectUnauthorized: false } });

const alters = [
  'ALTER TABLE pages ADD COLUMN IF NOT EXISTS blocks TEXT',
  'ALTER TABLE pages ADD COLUMN IF NOT EXISTS title_ar TEXT',
  'ALTER TABLE pages ADD COLUMN IF NOT EXISTS body_ar TEXT',
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS name_ar TEXT',
  'ALTER TABLE products ADD COLUMN IF NOT EXISTS blurb_ar TEXT',
  'ALTER TABLE categories ADD COLUMN IF NOT EXISTS name_ar TEXT',
  'ALTER TABLE categories ADD COLUMN IF NOT EXISTS blurb_ar TEXT',
  'ALTER TABLE posts ADD COLUMN IF NOT EXISTS title_ar TEXT',
  'ALTER TABLE posts ADD COLUMN IF NOT EXISTS excerpt_ar TEXT',
  'ALTER TABLE nav_items ADD COLUMN IF NOT EXISTS label_ar TEXT'
];
for (const sql of alters) { try { await pool.query(sql); } catch (e) { console.log('alter skip', e.message); } }

const cats = {
  wire: ['سلك مجلفن ومسحوب', 'سلك مسحوب ومجلفن بكل المقاسات لربط حديد التسليح والأسوار والتصنيع.'],
  'steel-wool': ['صوف صلب وألياف كاشطة', 'صوف صلب وألياف كاشطة للتنظيف والتشطيب في الورش والمصانع.'],
  'steel-fibers': ['ألياف حديد للخرسانة', 'ألياف حديد بتقوّي الأرضيات الخرسانية وتقلل الشروخ.'],
  fasteners: ['مسامير وبراغي', 'مسامير وبراغي وصواميل بكل المقاسات للخشب والمعدن والبناء.'],
  welding: ['إلكترودات لحام', 'إلكترودات وسلك لحام MIG معتمدين لورش التصنيع.'],
  mesh: ['شبك معدني', 'شبك معدني ممدد وشبك تسليح للأسقف والواجهات.']
};

const products = {
  'drawn-wire': ['سلك مسحوب كربون عالي ومنخفض', 'سلك مسحوب من لفائف الصلب على خط واحد بمقاسات مضبوطة، كربون منخفض للتشكيل وعالي للسوست والنهايات.'],
  'black-annealed-wire': ['سلك أسود ملدن', 'سلك أسود طري لربط حديد التسليح والتكتيل، بلفائف ٢٥ و٥٠ كيلو وشهادات إنتاج عند الطلب.'],
  'galvanized-wire': ['سلك مجلفن', 'سلك مجلفن كهربائي أو بالغمر الساخن بطبقة زنك تتحمل الجو الخارجي، من سلك ربط رفيع لمقاسات ثقيلة.'],
  'barbed-wire': ['سلك شائك', 'سلك شائك بجدلتين للأسوار الزراعية وحدود الأراضي، والمسافات بين الأشواك حسب طلبك.'],
  'chain-link': ['شبك سلكي متشابك', 'شبك متشابك للأسوار والملاعب والمصانع بفتحات ومقاسات متعددة.'],
  'chain-link-fencing': ['نظام سور شبك متكامل', 'أعمدة وشبك وإكسسوارات لتوريد سور كامل جاهز للتركيب.'],
  'steel-wool': ['لفائف صوف صلب', 'صوف صلب للتنظيف والتلميع وصنفرة الأسطح المعدنية والخشبية.'],
  'chopped-steel-wool': ['صوف صلب مقطّع', 'صوف صلب مقطّع للاستخدام في الورش ومحطات الصيانة.'],
  'end-hooked-steel-fiber': ['ألياف حديد معقوفة الطرف', 'ألياف معقوفة الطرف لخرسانة الأرضيات الصناعية والممرات.'],
  'corrugated-round-fiber': ['ألياف حديد مجدولة', 'ألياف مجدولة تمسك الخرسانة وتقلل الشروخ في الأرضيات المصبوبة.'],
  'concrete-fiber': ['ألياف خرسانة', 'ألياف حديد للخرسانة الجاهزة والموقعية بنسب إضافة محسوبة.'],
  'nails': ['مسامير', 'مسامير بناء ونجارة بكل الأطوال والرؤوس.'],
  'screws': ['براغي', 'براغي خشب ومعدن بسن دقيق وخشن.'],
  'bolts-nuts': ['صواميل وبراغي', 'صواميل ووردات وبراغي صلب للإنشاءات والمعدات.'],
  'welding-electrodes': ['إلكترودات لحام', 'إلكترودات لحام مغطاة للحديد الكربوني والستانلس.'],
  'mig-wire': ['سلك لحام MIG', 'سلك لحام MIG على بكرات بقطر وسماكة تغطية حسب الطلب.'],
  'expanded-metal': ['شبك معدني ممدد', 'شبك ممدد للواجهات والأسقف والأسوار الصناعية.'],
  'mesh-reinforcement': ['شبك تسليح', 'شبك تسليح للبلاطات والأرضيات الخرسانية.'],
  'welded-mesh': ['شبك ملحوم', 'شبك ملحوم بفتحات مربعة للأسوار والتخزين.'],
  'razor-wire': ['سلك شائك مضاد للتسلق', 'سلك حاد مضاد للتسلق للأماكن الحساسة.'],
  'wire-rope': ['واير صلب', 'واير مجلفن للرفع والتثبيت بمقاسات متعددة.'],
  'cutting-disc': ['أقراص قطع', 'أقراص قطع وتجليخ للمعادن.'],
  'stainless-wire': ['سلك ستانلس', 'سلك ستانلس مقاوم للصدأ للاستخدامات الغذائية والصناعية.'],
  'annealed-tie-wire': ['سلك ربط ملدن', 'سلك ربط طري في لفائف صغيرة للاستخدام اليومي في الموقع.'],
  'galvanized-mesh': ['شبك مجلفن', 'شبك مجلفن للأسوار والواجهات يتحمل الجو الخارجي.'],
  'coil-nails': ['مسامير لفائف', 'مسامير لفائف لمسدسات الهواء في التصنيع السريع.'],
  'concrete-nails': ['مسامير خرسانة', 'مسامير تخشين للخرسانة والطوب.'],
  'self-drilling-screws': ['براغي ذاتية الحفر', 'براغي تحفر وتثبت في المعدن بخطوة واحدة.'],
  'welding-rods': ['أسياخ لحام', 'أسياخ لحام للأعمال الخفيفة والصيانة.'],
  'hex-nuts': ['صواميل سداسية', 'صواميل سداسية بكل المقاسات والدرجات.'],
  'spring-wire': ['سلك سوستة', 'سلك سوستة كربون عالي للسوست والمشابك.'],
  'wire-nails': ['مسامير سلك', 'مسامير سلك للنجارة والأعمال العامة.']
};

const navAr = {
  '/': 'الرئيسية', '/p/about': 'عن المجموعة', '/products': 'المنتجات', '/p/business': 'علاقات تجارية',
  '/p/export': 'التصدير', '/p/projects': 'المشاريع', '/blog': 'المدونة', '/contact': 'تواصل'
};

const pageTitles = {
  about: ['عن المجموعة'],
  'mission-vision': ['الرسالة والرؤية'],
  'strategic-goals': ['الأهداف الاستراتيجية'],
  founders: ['المؤسسون'],
  chairman: ['كلمة رئيس مجلس الإدارة'],
  business: ['علاقات تجارية'],
  export: ['التصدير'],
  projects: ['المشاريع'],
  quality: ['الجودة'],
  certificates: ['الشهادات']
};

for (const [slug, [name, blurb]] of Object.entries(cats)) {
  await pool.query('UPDATE categories SET name_ar = $1, blurb_ar = $2 WHERE slug = $3', [name, blurb, slug]);
}
let hit = 0;
for (const [slug, [name, blurb]] of Object.entries(products)) {
  const res = await pool.query('UPDATE products SET name_ar = $1, blurb_ar = $2 WHERE slug = $3', [name, blurb, slug]);
  hit += res.rowCount;
}
for (const [slug, [title]] of Object.entries(pageTitles)) {
  await pool.query('UPDATE pages SET title_ar = $1 WHERE slug = $2', [title, slug]);
}
for (const [url, label] of Object.entries(navAr)) {
  await pool.query('UPDATE nav_items SET label_ar = $1 WHERE url = $2', [label, url]);
}
const left = await pool.query("SELECT count(*)::int c FROM products WHERE coalesce(name_ar,'') = ''");
const leftPages = await pool.query("SELECT count(*)::int c FROM pages WHERE coalesce(title_ar,'') = ''");
console.log('products updated', hit, 'missing ar', left.rows[0].c, 'pages missing ar', leftPages.rows[0].c);
await pool.end();
