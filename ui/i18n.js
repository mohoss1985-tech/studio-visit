// i18n: every UI string, English + Gulf-friendly Modern Standard Arabic.
// English only. The Arabic strings below are kept but never used.
const KEY = 'studio.lang';

export const STR = {
  en: {
    'brand': 'Studio visit',
    'intro.eyebrow': 'Walk in before you move in',
    'intro.title': 'Start the visit',
    'intro.sub': 'زيارة الاستوديو',
    'intro.play': 'Start the visit',
    'intro.free': 'Explore on my own',
    'intro.lead': 'A guided visit in {n} stops. Look around any time.',
    'bar.free': 'Explore on my own',
    'loading': 'Loading the studio…',
    'bar.play': 'Play tour',
    'bar.pause': 'Pause',
    'bar.replay': 'Replay',
    'bar.styled': 'Styled',
    'bar.asis': 'As is',
    'bar.furnish': 'Furnish',
    'bar.lang': 'عربي',
    'hint.touch': 'Drag to look · Tap the floor to walk · Pinch to zoom',
    'hint.desktop': 'WASD or arrows: walk · Drag: look · Click the floor to walk · Scroll: zoom',
    'bar.top': 'Top view',
    'top.hint': 'Gaps in cm · Tap the floor to go down there',
    'top.none': 'Tap a spot on the floor',
    'tour.stop': 'Stop {i} of {n}',
    'tour.prev': 'Previous stop',
    'tour.next': 'Next stop',
    'guide.explore': 'Explore',
    'guide.stop': 'Stop {i} of {n} · {title}',
    'guide.steps': 'Tour stops',
    'guide.stepLabel': 'Stop {i}: {title}',
    'guide.away': 'Exploring. Tap ▶ to continue from {title}.',
    'guide.doneTop': 'Tour complete',
    'guide.done': "That's the whole studio. Look around, or tap any stop.",
    'toast.styledOn': 'Styled: warm light and decor',
    'toast.styledOff': 'As it is today',
    'toast.saved': 'Layout saved',
    'toast.copied': 'Link copied',
    'toast.shareFail': 'Could not share. Copy the address bar link.',
    'toast.reset': 'Layout reset',
    'map.title': 'Plan',
    'map.you': 'You',
    'fz.title': 'Furnish',
    'fz.hint': 'Drag to move · Twist or tap Rotate · Snaps to 5 cm',
    'fz.hintEmpty': 'Tap a piece to select it',
    'fz.rotate': 'Rotate',
    'fz.done': 'Done',
    'fz.reset': 'Reset',
    'fz.share': 'Share',
    'fz.optional': 'Furniture: tap to remove or add back',
    'fz.fits': 'Fits',
    'fz.overlap': 'Overlaps something',
    'fz.door': 'Blocks a door',
    'fz.walk': 'Walkway under 60 cm',
    'fz.outside': 'Outside the room',
    'fz.locked': 'Fixed in place',
    'fz.gap': '{n} cm',
    'item.bed': 'Bed',
    'item.couch': 'Sofa bed',
    'item.sofa': 'Sofa bed',
    'item.c1': 'Low cabinet',
    'item.c2': 'Wardrobe',
    'item.chest': 'Bedside chest',
    'item.roundTable': 'Round table',
    'item.rug': 'Rug',
    'item.decor': 'Styled decor',
    'item.tv': 'TV unit',
    'nogl.title': 'Graphics acceleration is off',
    'nogl.body': 'This visit needs 3D graphics. Turn on hardware acceleration in your browser settings, or open the link in Chrome or Safari instead of the WhatsApp viewer.',
    'nogl.steps': 'Chrome: Settings, System, "Use graphics acceleration when available". Safari: update iOS, then open the link in Safari.',
    'nogl.retry': 'Try again',
    'err.generic': 'Something went wrong. Please reload.',
    'tour.skip': 'Skip'
  },
  ar: {
    'brand': 'زيارة الاستوديو',
    'intro.eyebrow': 'ادخل قبل أن تنتقل',
    'intro.title': 'ابدأ الزيارة',
    'intro.sub': 'Studio visit',
    'intro.play': 'ابدأ الزيارة',
    'intro.free': 'أو تجوّل بحرية',
    'bar.free': 'تجوّل بحرية',
    'info.free': 'تجوّل حر',
    'loading': 'جارٍ تحميل الاستوديو…',
    'bar.tour': 'جولة',
    'bar.tourStop': 'إيقاف',
    'bar.styled': 'ديكور',
    'bar.asis': 'كما هو',
    'bar.furnish': 'الأثاث',
    'bar.lang': 'EN',
    'hint.touch': 'الإبهام الأيسر: مشي · اسحب: انظر حولك · المس الأشياء المضيئة لفتحها',
    'hint.desktop': 'WASD: مشي · اسحب: انظر حولك · انقر على الأشياء المضيئة لفتحها',
    'tour.stop': 'المحطة {i} من {n}',
    'tour.prev': 'السابق',
    'tour.next': 'التالي',
    'tour.exit': 'إنهاء الجولة',
    'tour.done': 'هذا هو الاستوديو. تجوّل كما تحب.',
    'tour.interrupted': 'توقفت الجولة. التحكم لك الآن.',
    'toast.styledOn': 'ديكور: إضاءة دافئة وإكسسوارات',
    'toast.styledOff': 'كما هو اليوم',
    'toast.saved': 'تم حفظ التخطيط',
    'toast.copied': 'تم نسخ الرابط',
    'toast.shareFail': 'تعذّرت المشاركة. انسخ الرابط من شريط العنوان.',
    'toast.reset': 'أُعيد التخطيط',
    'map.title': 'المخطط',
    'map.you': 'أنت',
    'fz.title': 'ترتيب الأثاث',
    'fz.hint': 'اسحب للتحريك · أدِر باصبعين أو اضغط تدوير · يلتصق كل ٥ سم',
    'fz.hintEmpty': 'المس قطعة لاختيارها',
    'fz.rotate': 'تدوير',
    'fz.done': 'تم',
    'fz.reset': 'إعادة',
    'fz.share': 'مشاركة',
    'fz.optional': 'قطع اختيارية',
    'fz.fits': 'مناسب',
    'fz.overlap': 'يتداخل مع قطعة أخرى',
    'fz.door': 'يسدّ الباب',
    'fz.walk': 'الممر أقل من ٦٠ سم',
    'fz.outside': 'خارج الغرفة',
    'fz.locked': 'مثبّت في مكانه',
    'fz.gap': '{n} سم',
    'item.bed': 'السرير',
    'item.couch': 'كنبة سرير',
    'item.sofa': 'كنبة سرير',
    'item.c1': 'خزانة منخفضة',
    'item.c2': 'دولاب الملابس',
    'item.chest': 'كومودينو',
    'item.roundTable': 'طاولة دائرية',
    'item.rug': 'سجادة',
    'item.decor': 'ديكور',
    'item.tv': 'وحدة التلفزيون',
    'nogl.title': 'تسريع الرسومات متوقف',
    'nogl.body': 'تحتاج هذه الزيارة إلى رسومات ثلاثية الأبعاد. فعّل تسريع الأجهزة في إعدادات المتصفح، أو افتح الرابط في Chrome أو Safari بدل متصفح واتساب.',
    'nogl.steps': 'في Chrome: الإعدادات ثم النظام ثم «استخدام تسريع الرسومات عند توفره». في Safari: حدّث iOS ثم افتح الرابط في Safari.',
    'nogl.retry': 'حاول مجددًا',
    'err.generic': 'حدث خطأ. أعد تحميل الصفحة.',
    'tour.skip': 'تخطي'
  }
};

const subs = new Set();
let lang = 'en';   // English only (Mo, 2026-12-05): no Arabic UI

export function getLang() { return lang; }
export function isRTL() { return lang === 'ar'; }

export function setLang(l) {
  if (l !== 'en') return;
  if (l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch (e) {}
  subs.forEach(fn => { try { fn(l); } catch (e) { console.error(e); } });
}
export function toggleLang() { return lang; }

/** Subscribe to language changes. Returns an unsubscribe function. */
export function onLang(fn) { subs.add(fn); return () => subs.delete(fn); }

/** t('key', {n: 5}) -> string in the current language (falls back to en, then the key). */
export function t(key, vars) {
  let s = (STR[lang] && STR[lang][key]) ?? STR.en[key] ?? key;
  if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  return s;
}

/** Pick from a {en, ar} object (tour captions, catalog labels). */
export function pick(o) {
  if (o == null) return '';
  if (typeof o === 'string') return o;
  return o[lang] ?? o.en ?? '';
}
