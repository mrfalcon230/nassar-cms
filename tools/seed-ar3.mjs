import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgresql://neondb_owner:npg_AB4KltbeWDL3@ep-delicate-flower-bge0u2v1-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require', ssl: { rejectUnauthorized: false } });
const map = {
  '/p/mission-vision': 'الرسالة والرؤية',
  '/p/strategic-goals': 'الأهداف الاستراتيجية',
  '/p/founders': 'المؤسسون',
  '/p/chairman': 'كلمة رئيس مجلس الإدارة',
  '/p/quality': 'الجودة',
  '/p/certificates': 'الشهادات',
  '/cart': 'قائمة الطلب',
  '/blog': 'المدونة'
};
for (const [url, label] of Object.entries(map)) {
  await pool.query("UPDATE nav_items SET label_ar = $1 WHERE url = $2 AND coalesce(label_ar,'') = ''", [label, url]);
}
const left = await pool.query("select label,url from nav_items where coalesce(label_ar,'')=''");
console.log('still missing:', JSON.stringify(left.rows));
await pool.end();
