import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgresql://neondb_owner:npg_AB4KltbeWDL3@ep-delicate-flower-bge0u2v1-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require', ssl: { rejectUnauthorized: false } });
const products = {
  'end-hooked-fiber': ['ألياف حديد معقوفة الطرف', 'ألياف معقوفة الطرف تمسك الخرسانة وتقلل الشروخ في الأرضيات الصناعية.'],
  'corrugated-segment-fiber': ['ألياف حديد مموجة', 'ألياف مموجة لخرسانة الأرضيات والبلاطات بنسب إضافة محسوبة.'],
  'common-nails': ['مسامير عادية', 'مسامير بناء ونجارة بكل الأطوال والرؤوس.'],
  'drywall-screws': ['براغي جبس بورد', 'براغي جبس بورد بسن دقيق تثبت بدون تشقق.'],
  'chipboard-screws': ['براغي خشب مضغوط', 'براغي خشب مضغوط برأس غاطس وشد قوي.'],
  'hex-bolts': ['براغي سداسية', 'براغي سداسية من درجة ٤.٦ لـ١٠.٩ للإنشاءات والمعدات.'],
  'hex-flange-bolts': ['براغي سداسية بفلانشة', 'براغي بفلانشة توزع الحمل على الأسطح المعدنية.'],
  'carriage-bolts': ['براغي عربة', 'براغي عربة برأس مدور للخشب والأسوار.'],
  'nuts': ['صواميل وردات', 'صواميل سداسية وصواميل قفل بكل المقاسات.'],
  'rutile-electrodes': ['إلكترودات لحام رويتل', 'إلكترودات E6013 لجميع أعمال لحام الحديد الكربوني.'],
  'co2-welding-wire': ['سلك لحام CO2', 'سلك لحام MIG على بكرات بقطر وسماكة تغطية حسب الطلب.'],
  'decorative-expanded-mesh': ['شبك ممدد ديكوري', 'شبك ممدد ديكوري للواجهات والديكور الداخلي.'],
  'expanded-ceiling': ['أسقف شبك ممدد', 'شبك ممدد للأسقف المعلقة والممرات.'],
  'expanded-cladding': ['واجهات شبك ممدد', 'شبك ممدد للواجهات المعمارية والتهوية.'],
  'angel-bead': ['زاوية حماية الأركان', 'زاوية حماية لأركان المحارة والواجهات.'],
  'brick-mesh': ['شبك تسليح الطوب', 'شبك تسليح يمنع شروخ الطوب في الحوائط.'],
  'cavity-brick-anchors': ['روابط حوائط مجوفة', 'روابط تربط الحوائط الخارجية بالداخلية بأمان.']
};
const pages = {
  'md-word': 'كلمة المدير التنفيذي',
  'exhibitions': 'المعارض',
  'export-packing': 'التغليف والتحميل للتصدير'
};
for (const [slug, [name, blurb]] of Object.entries(products)) {
  await pool.query('UPDATE products SET name_ar = $1, blurb_ar = $2 WHERE slug = $3', [name, blurb, slug]);
}
for (const [slug, title] of Object.entries(pages)) {
  await pool.query('UPDATE pages SET title_ar = $1 WHERE slug = $2', [title, slug]);
}
const a = await pool.query("select count(*)::int c from products where coalesce(name_ar,'')=''");
const b = await pool.query("select count(*)::int c from pages where coalesce(title_ar,'')=''");
const c = await pool.query("select count(*)::int c from nav_items where coalesce(label_ar,'')=''");
console.log('missing products', a.rows[0].c, 'pages', b.rows[0].c, 'nav', c.rows[0].c);
await pool.end();
