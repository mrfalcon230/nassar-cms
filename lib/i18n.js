'use strict';

const STRINGS = {
    en: {
        'nav.home': 'Home',
        'cta.explore': 'Explore products',
        'cta.about': 'About the group',
        'cta.quote': 'Request a quote',
        'cta.products': 'See the product lines',
        'cta.viewProducts': 'Browse the range',
        'cta.details': 'Details',
        'cta.addQuote': 'Add to quote',
        'cta.contact': 'Contact the sales desk',
        'cta.whatsapp': 'WhatsApp us',
        'cta.whatsappShort': 'WhatsApp',
        'cta.readMore': 'Read more',
        'cta.allProducts': 'All products',
        'cta.allPosts': 'All posts',
        'label.list': 'List',
        'label.quoteList': 'Quote list',
        'label.specification': 'Specification',
        'label.related': 'Related products',
        'label.sameLine': 'Same line',
        'label.productLines': 'Product lines',
        'label.selected': 'Selected products',
        'label.mostOrdered': 'Most ordered this season',
        'label.whatWeMake': 'What we make',
        'label.since': 'Since 1971 · Made in Egypt',
        'label.years': 'Years in wire',
        'label.lines': 'Product lines',
        'label.markets': 'Export markets',
        'label.clients': 'Industrial clients',
        'label.pricesOnRequest': 'Prices on request',
        'label.minOrder': 'Minimum order and lead time depend on gauge and quantity.',
        'label.quoteHead': 'Need a quote or a sample?',
        'label.quoteBody': 'Tell us the gauge, the quantity and the delivery date. Our sales desk answers with stock or mill dates within one working day.',
        'label.contactTitle': 'Contact',
        'label.company': 'Company',
        'label.more': 'More',
        'label.address': 'Address',
        'label.hours': 'Working hours',
        'label.sales': 'Sales',
        'label.yourName': 'Your name',
        'label.email': 'Email',
        'label.phone': 'Phone',
        'label.notes': 'Notes (gauge, delivery date, packing)',
        'label.message': 'Message',
        'label.send': 'Send',
        'label.emptyList': 'The list is empty.',
        'label.browseProducts': 'Browse products',
        'label.language': 'العربية',
        'label.footerNote': 'Prices on request · Made in Egypt',
        'label.rights': 'All rights reserved.',
        'label.posts': 'From the desk',
        'label.latestPosts': 'Latest from the blog',
        'label.productLine': 'Product line',
        'label.askWhatsapp': 'Ask on WhatsApp',
        'intro.categories': 'Six lines, one quality system. Everything below is produced or finished in our own plants in Qalyubia.',
        'intro.posts': 'Product guides, project notes and what we learn on site.',
        'label.hotline': 'Hotline',
        'label.call': 'Call',
        'label.plant': 'Plant',
        'label.enquiry': 'Send an enquiry'
    },
    ar: {
        'nav.home': 'الرئيسية',
        'cta.explore': 'اتفرج على المنتجات',
        'cta.about': 'عن المجموعة',
        'cta.quote': 'اطلب عرض سعر',
        'cta.products': 'شوف خطوط الإنتاج',
        'cta.viewProducts': 'اتفرج على المنتجات',
        'cta.details': 'التفاصيل',
        'cta.addQuote': 'ضيف لقائمة الطلب',
        'cta.contact': 'كلّم مكتب البيع',
        'cta.whatsapp': 'كلّمنا واتساب',
        'cta.whatsappShort': 'واتساب',
        'cta.readMore': 'اقرأ أكتر',
        'cta.allProducts': 'كل المنتجات',
        'cta.allPosts': 'كل المقالات',
        'label.list': 'القائمة',
        'label.quoteList': 'قائمة الطلب',
        'label.specification': 'المواصفات',
        'label.related': 'منتجات من نفس الخط',
        'label.sameLine': 'نفس الخط',
        'label.productLines': 'خطوط الإنتاج',
        'label.selected': 'منتجات مختارة',
        'label.mostOrdered': 'الأكتر طلبًا الموسم ده',
        'label.whatWeMake': 'إحنا بنعمل إيه',
        'label.since': 'من ١٩٧١ · صناعة مصرية',
        'label.years': 'سنة في السلك',
        'label.lines': 'خط إنتاج',
        'label.markets': 'سوق تصدير',
        'label.clients': 'عميل صناعي',
        'label.pricesOnRequest': 'الأسعار بالطلب',
        'label.minOrder': 'أقل كمية ومدة التسليم حسب المقاس والكمية.',
        'label.quoteHead': 'محتاج عرض سعر أو عينة؟',
        'label.quoteBody': 'قولنا المقاس والكمية وميعاد التسليم، ومكتب البيع بيرد عليك بمخزون أو ميعاد إنتاج خلال يوم عمل.',
        'label.contactTitle': 'تواصل',
        'label.company': 'الشركة',
        'label.more': 'المزيد',
        'label.address': 'العنوان',
        'label.hours': 'مواعيد العمل',
        'label.sales': 'المبيعات',
        'label.yourName': 'اسمك',
        'label.email': 'الإيميل',
        'label.phone': 'الموبايل',
        'label.notes': 'ملاحظات (المقاس، ميعاد التسليم، التغليف)',
        'label.message': 'رسالتك',
        'label.send': 'إرسال',
        'label.emptyList': 'القائمة فاضية.',
        'label.browseProducts': 'اتفرج على المنتجات',
        'label.language': 'English',
        'label.footerNote': 'الأسعار بالطلب · صناعة مصرية',
        'label.rights': 'كل الحقوق محفوظة.',
        'label.posts': 'من المكتب',
        'label.latestPosts': 'أحدث المقالات',
        'label.productLine': 'خط الإنتاج',
        'label.askWhatsapp': 'اسأل على واتساب',
        'intro.categories': 'ستة خطوط إنتاج ونظام جودة واحد. كل اللي تحت ده بيتصنّع أو بيتجهّز في مصانعنا في القليوبية.',
        'intro.posts': 'أدلة منتجات وملاحظات مشاريع واللي بنتعلمه من الموقع.',
        'label.hotline': 'الخط الساخن',
        'label.call': 'اتصل',
        'label.plant': 'المصنع',
        'label.enquiry': 'ابعت استفسار'
    }
};

function normalize(lang) {
    return lang === 'ar' ? 'ar' : 'en';
}

function t(lang, key) {
    const locale = STRINGS[normalize(lang)] || STRINGS.en;
    return locale[key] || STRINGS.en[key] || key;
}

// Content accessor: prefers the Arabic column when it exists and the language is Arabic.
function pick(row, field, lang) {
    if (!row) return '';
    if (normalize(lang) === 'ar') {
        const arabic = row[field + '_ar'];
        if (arabic && String(arabic).trim()) return arabic;
    }
    return row[field] == null ? '' : row[field];
}

function whatsappLink(number, text) {
    const digits = String(number || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    const query = text ? '?text=' + encodeURIComponent(text) : '';
    return 'https://wa.me/' + digits + query;
}

module.exports = { STRINGS, normalize, t, pick, whatsappLink };
