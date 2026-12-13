/* ================= MED26 Native Bilingual Engine (Arabic / English — med26-i18n.js v2) =================
   Built-in native translation layer for the entire MED26 platform (NOT browser translation).
   - Emoji-independent matching (works seamlessly with med26-tools.js SVG icons)
   - Zero destructive partial word replacements (never mangles Arabic words)
   - Preserves Quranic verses (الآيات) and Supplications/Adhkar (الأدعية والأذكار) in original Arabic
   - Persists language choice in localStorage ('med26_lang': 'ar' | 'en') across all pages
   ==================================================================================================== */
(function () {
    if (window._med26I18nLoaded) return;
    window._med26I18nLoaded = true;

    const LANG_KEY = 'med26_lang';
    const AR_RE = /[\u0600-\u06FF]/;
    let currentLang = (localStorage.getItem(LANG_KEY) === 'en') ? 'en' : 'ar';
    let isApplying = false;
    let observer = null;
    let pendingRaf = null;

    // Protect Quranic verses, Adhkar, Duas, and Tasbeeh from EVER being translated
    const RELIGIOUS_RE = /[﴿﴾]|اللَّهُمَّ|اللهم\s+صل|سُبْحَانَ\s+اللَّهِ|سبحان\s+الله|أَسْتَغْفِرُ\s+اللَّهَ|أستغفر\s+الله|لَا\s+حَوْلَ|لا\s+حول\s+ولا\s+قوة|لَا\s+إِلَهَ\s+إِلَّا|حَسْبِيَ\s+اللَّهُ|يَا\s+حَيُّ\s+يَا\s+قَيُّومُ|رَضِيتُ\s+بِاللَّهِ|رَبِّ\s+أَدْخِلْنِي|يَا\s+مُقَلِّبَ/;

    // Strip leading/trailing emojis, arrows, variation selectors, and bullets so lookups match even after med26-tools.js turns emojis into SVG <span>s
    const LEAD_SYM_RE = /^[\s\uFE0F\u200D\u200E\u200F✦❖•▸▾▴▼▶◀★☆✓✔✕✖↻←→⬅➡⬆⬇🔄🔁🔀⚡🔥🎯🏆👑💎✨🌿🤲📖🕋🌱💡🌟🤍🌙📌🧪📝✅🩺🔗🔢📚⭐🃏⏰⏱️⚔️🖼️🖨️💾📲🗑️🚩🐞🔒🔔🔕🔊🔇🔇🔬🔆🔍📄🔑🗺️📊🧘⚙️🏛️🏠🧩🚀👤✏️☑️☐☕🍅💬✈️🛡️⏸️☀️🖤🌌📘📕📗📙]+/u;
    const TRAIL_SYM_RE = /[\s\uFE0F\u200D\u200E\u200F✦❖•▸▾▴▼▶◀★☆✓✔✕✖↻←→⬅➡⬆⬇🔄🔁🔀⚡🔥🎯🏆👑💎✨🌿🤲📖🕋🌱💡🌟🤍🌙📌🧪📝✅🩺🔗🔢📚⭐🃏⏰⏱️⚔️🖼️🖨️💾📲🗑️🚩🐞🔒🔔🔕🔊🔇🔬🔆🔍📄🔑🗺️📊🧘⚙️🏛️🏠🧩🚀👤✏️☑️☐☕🍅💬✈️🛡️⏸️☀️🖤🌌📘📕📗📙]+$/u;

    function stripOuterSymbols(str) {
        return String(str || '').replace(LEAD_SYM_RE, '').replace(TRAIL_SYM_RE, '').trim();
    }

    // 1. Exact Arabic -> English dictionary (clean, full-phrase entries — NO Quranic verses or Adhkar)
    const EXACT_RAW = {
        // Portal (index.html)
        'منارة MED26 | البوابة الرئيسية الموحّدة — Foundation 2': 'MED26 Beacon | Unified Portal — Foundation 2',
        'MED26 JAZAN UNIVERSITY • FOUNDATION 2 INTERACTIVE PORTAL • دفعة 26 • طب جازان': 'MED26 JAZAN UNIVERSITY • FOUNDATION 2 INTERACTIVE PORTAL • CLASS OF 26 • JAZAN MEDICINE',
        'جاري تهيئة بوابة MED26 • اضغط للتجاوز': 'Initializing MED26 Portal • Click to skip',
        'اضغط للتجاوز الفوري': 'Click to skip immediately',
        '01 العملي OSPE': '01 Practical OSPE',
        '02 النظري Theory': '02 Theory Bank',
        '03 بطاقات النظري': '03 Theory Flashcards',
        '04 ثقافة إسلامية 2': '04 Islamic Culture 2',
        '05 Artificial Intelligence': '05 Artificial Intelligence',
        'نقل تقدّمي': 'Transfer Progress',
        'نسخ احتياطي ونقل التقدّم بين الجوال والآيباد والكمبيوتر': 'Backup & transfer progress across phone, iPad, and PC',
        'لوحة الإدارة': 'Admin Panel',
        'FOUNDATION 2 • بوابة دفعة 26 الموحّدة': 'FOUNDATION 2 • UNIFIED MED26 PORTAL',
        'تجربة مذاكرة طبية متكاملة': 'A Complete Medical Study Experience',
        'تجربة مذاكرة متكاملة': 'A Complete Study Experience',
        'لـ': 'for',
        'منارة MED26': 'MED26 Beacon',
        'أَنَرْتَ الطَّرِيقَ وَجَدْتَ اليَقِينْ': 'You lit the path and found certainty',
        'رَفَعْتَ الجِبَاهَ وَالهِمَمْ': 'Raising spirits, pride, and ambition',
        'أَزَلْتَ الغُبَارَ عَنْ وَجْهِ الحَنِينْ': 'Clearing the dust from noble aspirations',
        'أَيْقَظْتَ الرُّؤَى وَالذِّمَمْ': 'Awakening vision, purpose, and devotion',
        'تنويه هام وإقرار الاستخدام الداخلي — دفعة MED26': 'Important Notice & Internal Use Pledge — MED26',
        'يظهر مرة واحدة فقط عند أول زيارة وبعد التأكيد لن يظهر مجدداً': 'Shown only once on your first visit — never shown again after confirmation',
        'يرجى تأكيد الإقرار أولاً للدخول': 'Please confirm the pledge first to enter',
        'أُعِدَّت هذه المنصة التدريبية من قِبَل': 'This training platform was built by',
        'طلاب دفعة 26': 'MED26 students',
        'ومُخصَّصةٌ': 'and is intended',
        'حصراً للاستخدام الداخلي': 'exclusively for internal use',
        '، و': ', and ',
        'يُحظر تماماً نشرها أو تداولها': 'sharing or distributing it is strictly prohibited',
        'مع': 'with',
        'الدفعات الأخرى أو أي جهات خارجية': 'other cohorts or any external parties',
        'اكتب اسمك أو لقبك للمتصدرين (اختياري)...': 'Enter your name or nickname for the leaderboard (optional)...',
        'أقرّ وأوافق — افتح المسارات': 'I Agree — Unlock All Tracks',
        'تجميعات وتدريبات العملي': 'Practical Compilations & Drills',
        'F2 OSPE • 2018 – 2025 • الأطلس البصري، العدسة المكبرة، ومحاكي الـ 18 محطة': 'F2 OSPE • 2018 – 2025 • Visual Atlas, Magnifier Loupe & 18-Station Simulator',
        'تجميعات وتدريبات النظري': 'Theory Compilations & Drills',
        'Theory Question Bank • بنك أسئلة المحاضرات، جدول ختم المحاضرات، والمحاكي': 'Theory Question Bank • Lecture Questions, Study Checklist & Exam Simulator',
        'بطاقات النظري': 'Theory Flashcards',
        'MedQuest • بطاقات المراجعة التفاعلية بخوارزمية SM-2 ومنشئ الجلسات المخصصة': 'MedQuest • Interactive SM-2 Spaced Repetition Flashcards & Custom Deck Builder',
        'ثقافة إسلامية 2': 'Islamic Culture 2',
        'تجميعات الاختبارات السابقة (258 سؤالاً) + 500 بطاقة تدريبية • نظام SM-2 والصفحات المرجعية': 'Past Exam Compilations (258 Qs) + 500 Practice Cards • SM-2 & Reference Pages',
        'تجميعات الاختبارات (فاينال + ميد + بلاكبورد) + 1000 بطاقة تدريبية وبنوك شباتر • SM-2': 'Official Exam Compilations (Final + Midterm + Blackboard) + 1000 Drills & Chapter Banks • SM-2',
        'بنك محطات الـ OSPE التفاعلي، الأطلس البصري ومفاتيح البصم، محاكي الـ 18 محطة، وتحدي الـ 60 ثانية.': 'Interactive OSPE station bank, visual atlas & buzzwords, 18-station simulator, and 60s Blitz challenge.',
        'بنك محطات الـ OSPE التفاعلي الموثّق، الأطلس البصري ومفاتيح البصم، العدسة المكبّرة وتوضيح العينات، محاكي الـ 18 محطة (من 20 درجة)، وتحدي 1v1 مع زملائك.': 'Verified interactive OSPE station bank, visual atlas & buzzwords, specimen loupe & enhancement, 18-station simulator (out of 20), and 1v1 duels.',
        'بنك أسئلة المحاضرات النظرية المنظّم حسب المواد والمحاضرات، جدول ختم المحاضرات (Checklist)، المراجعة السريعة، ومحاكي الاختبار النظري.': 'Theory question bank organized by subject & lecture, lecture completion checklist, quick review, and theory exam simulator.',
        'بطاقات النظري التفاعلية بخوارزمية التكرار المتباعد الحقيقية (SM-2) مع منشئ الجلسات المخصصة (Custom Deck) والسلايد المرجعي لكل بطاقة.': 'Interactive SM-2 spaced repetition theory flashcards with Custom Deck Builder and reference slide per card.',
        'بنك مادة الثقافة الإسلامية 2 (102 سلم) الشامل: 758 سؤالاً تشمل 258 سؤال تجميعات سابقة + 500 بطاقة تدريبية مقسّمة على 4 وحدات و14 درساً مع تعليل الإجابات، صفحات الكتاب والملخص، وخوارزمية SM-2.': 'Complete Islamic Culture 2 (102 SALM) bank: 758 questions including 258 past exam compilations + 500 practice cards across 4 units & 14 lessons with explanations, reference pages, and SM-2.',
        'بنك مقرر الذكاء الاصطناعي (CSIT-101 AI) الشامل: 1128 سؤالاً تشمل تجميعات الاختبارات الرسمية (فاينال + ميدتيرم + بلاكبورد) و1000 بطاقة تدريبية وبنوك شباتر مقسّمة على 5 فصول (MCQ + T/F + Match + Word Bank) مع 208 سلايد مرجعي وخوارزمية SM-2.': 'Complete CSIT-101 AI bank: 1128 questions including 128 official exam compilations (Final + Midterm + Blackboard) + 1000 practice drills & chapter banks across 5 chapters (MCQ, T/F, Match, Word Bank) with 208 reference slides and SM-2.',
        'دخول تجميعات وتدريبات العملي': 'Enter Practical OSPE',
        'دخول تجميعات وتدريبات النظري': 'Enter Theory Bank',
        'دخول بطاقات النظري': 'Enter Theory Flashcards',
        'دخول بطاقات ثقافة إسلامية 2': 'Enter Islamic Culture 2',
        'دخول بطاقات Artificial Intelligence': 'Enter Artificial Intelligence',
        'الأطلس البصري': 'Visual Atlas',
        'الأطلس': 'Atlas',
        'محاكي 18 محطة': '18-Station Sim',
        'تحدي 60ث': '60s Blitz',
        'مراجعة أخطائي 2×': '2× Mistake Review',
        'بنك النظري': 'Theory Bank',
        'ختم المحاضرات': 'Lecture Checklist',
        'ختم اللابات': 'Lab Checklist',
        'محاكي الاختبار': 'Exam Simulator',
        'تحدي 1v1': '1v1 Duel',
        'أدوات القراءة A+': 'Reader Tools A+',
        'SM-2 متباعد': 'SM-2 Spaced Rep',
        'جلسة مخصصة': 'Custom Deck',
        'السلايد المرجعي': 'Reference Slide',
        'MCQ • توصيل • ترتيب': 'MCQ • Match • Order',
        '258 سؤال تجميعات': '258 Exam Compilations',
        '758 بطاقة شاملة': '758 Total Cards',
        '4 وحدات • 14 درساً': '4 Units • 14 Lessons',
        'اختيارات • صح وخطأ': 'MCQ • True/False',
        'صفحات الكتاب والملخص': 'Book & Summary Pages',
        'تجميعات (فاينال • ميد • بلاكبورد)': 'Official Exams (Final • Midterm • BB)',
        '1128 بطاقة شاملة': '1128 Total Cards',
        '5 فصول + بنوك شباتر': '5 Chapters + Chapter Banks',
        '208 سلايد مرجعي': '208 Reference Slides',
        'ثقافة إسلامية 2 • 758 بطاقة (تجميعات + تدريبات)': 'Islamic Culture 2 • 758 Cards (Exams + Practice)',
        'CSIT-101 AI • 1128 بطاقة (تجميعات + تدريبات)': 'CSIT-101 AI • 1128 Cards (Exams + Practice)',
        'صُمِّم بعناية لطلاب دفعة MED26 • جامعة جازان': 'Crafted with care for MED26 students • Jazan University',
        'إيقاف الحركة': 'Pause Motion',
        'تشغيل الحركة': 'Resume Motion',

        // Dynamic Hero Titles (Firebase + Practical + Theory)
        'بنك التجميعات والتدريبات التفاعلي لطلاب': 'Interactive Compilations & Drills Bank for',
        'بنك التجميعات والتدريبات التفاعلي لطلاب MED26': 'Interactive Compilations & Drills Bank for MED26',
        'بنك تجميعات النظري التفاعلي لطلاب': 'Interactive Theory Compilations Bank for',
        'بنك تجميعات النظري التفاعلي لطلاب MED26': 'Interactive Theory Compilations Bank for MED26',
        'بنك التجميعات والتدريبات التفاعلي لـ Foundation 2': 'Interactive Compilations & Drills Bank for Foundation 2',
        'بنك التجميعات والتدريبات التفاعلي لـ': 'Interactive Compilations & Drills Bank for',
        'بنك تجميعات العملي التفاعلي لطلاب': 'Interactive Practical OSPE Bank for',
        'بنك تجميعات العملي التفاعلي لطلاب MED26': 'Interactive Practical OSPE Bank for MED26',
        'بنك أسئلة المحاضرات والاختبارات • طب جازان': 'Lecture & Exam Question Bank • Jazan Med',
        'بنك التجميعات والتدريبات • طب جازان': 'Compilations & Practice Bank • Jazan Med',

        // Page titles & Topstrips
        'تجميعات العملي | منصة OSPE التفاعلية MED26': 'Practical OSPE | MED26 Interactive Platform',
        'الرئيسية | منصة OSPE التفاعلية MED26': 'Home | MED26 Interactive OSPE Platform',
        'الرئيسية | منصة تجميعات النظري MED26': 'Home | MED26 Theory Question Bank',
        'الأطلس البصري ومفاتيح البصم | MED26 OSPE': 'Visual Atlas & Buzzwords | MED26 OSPE',
        'المراجعة السريعة | تجميعات النظري MED26': 'Quick Review | MED26 Theory',
        'إعداد التدريب المخصص | MED26 OSPE': 'Custom Training Builder | MED26 OSPE',
        'إعداد التدريب المخصص | تجميعات النظري MED26': 'Custom Training Builder | MED26 Theory',
        'لوحة المتصدرين Score Board | MED26 OSPE': 'Leaderboard Score Board | MED26 OSPE',
        'لوحة المتصدرين Score Board | تجميعات النظري MED26': 'Leaderboard Score Board | MED26 Theory',
        'جلسة التدريب والاختبار | MED26 OSPE': 'Training Session | MED26 OSPE',
        'جلسة التدريب والاختبار | تجميعات النظري MED26': 'Training Session | MED26 Theory',
        'تقرير النتيجة ونقاط الضعف | MED26 OSPE': 'Score Report & Breakdown | MED26 OSPE',
        'تقرير النتيجة | تجميعات النظري MED26': 'Score Report | MED26 Theory',
        'جدول ختم اللابات Checklist | MED26 OSPE': 'Lab Completion Checklist | MED26 OSPE',
        'جدول ختم المحاضرات Checklist | تجميعات النظري MED26': 'Lecture Completion Checklist | MED26 Theory',
        'بطاقات النظري التفاعلية | MED26': 'Interactive Theory Flashcards | MED26',
        'بطاقات ثقافة إسلامية 2 التفاعلية | MED26': 'Islamic Culture 2 Flashcards | MED26',
        'بطاقات Artificial Intelligence التفاعلية | MED26': 'Artificial Intelligence Flashcards | MED26',
        'MED26 JAZAN UNIVERSITY • THEORY SM-2 FLASHCARDS • دفعة 26 • طب جازان': 'MED26 JAZAN UNIVERSITY • THEORY SM-2 FLASHCARDS • CLASS OF 26',
        'MED26 JAZAN UNIVERSITY • ثقافة إسلامية 2 • بطاقات المراجعة التفاعلية': 'MED26 JAZAN UNIVERSITY • ISLAMIC CULTURE 2 • INTERACTIVE FLASHCARDS',
        'MED26 JAZAN UNIVERSITY • ARTIFICIAL INTELLIGENCE • بطاقات المراجعة التفاعلية': 'MED26 JAZAN UNIVERSITY • ARTIFICIAL INTELLIGENCE • INTERACTIVE FLASHCARDS',
        'ISLAMIC CULTURE 2 • ثقافة إسلامية 2': 'ISLAMIC CULTURE 2 • FLASHCARDS',
        'ARTIFICIAL INTELLIGENCE • الذكاء الاصطناعي': 'ARTIFICIAL INTELLIGENCE • CSIT-101',

        // Headers & Navigation
        'منصة OSPE التفاعلية | F2': 'Interactive OSPE Platform | F2',
        'منصة تجميعات النظري | MED26': 'Theory Question Bank | MED26',
        'ثقافة إسلامية 2 | بطاقات المراجعة': 'Islamic Culture 2 | Flashcards',
        'Artificial Intelligence | بطاقات المراجعة': 'Artificial Intelligence | Flashcards',
        'الرئيسية': 'Home',
        'أخطائي': 'My Mistakes',
        'مستحق اليوم': 'Due Today',
        'المتصدرين': 'Leaderboard',
        'البوابة': 'Portal',
        'العودة إلى البوابة الرئيسية': 'Back to Main Portal',
        'العودة للبوابة': 'Back to Portal',
        'أدواتي': 'Tools',
        'مخصصة': 'Custom',
        'المراجعة السريعة': 'Quick Review',
        'المراجعة': 'Review',

        // Tools dropdown & Preferences
        'نقل التقدّم / نسخ احتياطي': 'Backup / Transfer Progress',
        'نسخ احتياطي / نقل التقدّم بين الأجهزة': 'Backup / Transfer progress between devices',
        'طباعة PDF': 'Print PDF',
        'طباعة ملف أخطائي (PDF)': 'Print My Mistakes (PDF)',
        'تبديل المظهر': 'Switch Theme',
        'تبديل للأسود العميق (AMOLED)': 'Switch to Pure Black (AMOLED)',
        'تبديل للمظهر الفاتح': 'Switch to Light Mode',
        'تبديل للمظهر الداكن': 'Switch to Dark Mode',
        'تبديل المظهر (داكن / AMOLED / فاتح)': 'Switch theme (Dark / AMOLED / Light)',
        'إيقاف حركة الخلفية': 'Pause Background Motion',
        'تشغيل حركة الخلفية': 'Enable Background Motion',
        'إيقاف/تشغيل حركة الخلفية': 'Toggle background motion',
        'الأصوات: مفعّلة': 'Sound: On',
        'الأصوات: مكتومة': 'Sound: Muted',
        'تفعيل/كتم الأصوات': 'Toggle sound',
        'إيقاف إشعارات الأخطاء': 'Mute Mistake Toasts',
        'إيقاف إشعارات الأخطاء نهائياً': 'Disable Mistake Toasts',
        'إعادة تفعيل إشعارات الأخطاء': 'Re-enable Mistake Toasts',
        'تم تفعيل إشعارات الأخطاء المنبثقة مجدداً': 'Mistake popup notifications re-enabled',
        'بوت الدفعة': 'Batch Bot',
        'بوت الدفعة:': 'Batch Bot:',

        // Home Hero & Quick Controls
        'FOUNDATION 2 • تجميعات وتدريبات 2018 – 2025': 'FOUNDATION 2 • COMPILATIONS & DRILLS 2018 – 2025',
        'أهلاً': 'Welcome',
        'بداية المسار': 'Starter',
        'متمكّن': 'Proficient',
        'متألّق': 'Outstanding',
        'خبير المديول': 'Module Expert',
        'طبيب المستقبل': 'Future Doctor',
        'أسطورة MED26': 'MED26 Legend',
        'اضغط لعرض سلم الألقاب وتقدّمك': 'Click to view rank roadmap & progress',
        'اختر المادة لاستعراض المحاضرات واللابات مرتّبة بالتجميعات والتدريبات.': 'Select a subject to browse lectures & labs organized by compilations and practice.',
        'اختر المادة لاستعراض المحاضرات مرتّبة بالتجميعات والتدريبات.': 'Select a subject to browse lectures organized by compilations and practice.',
        'أكمل من حيث توقفت': 'Continue Where You Left Off',
        'تدريب مخصص': 'Custom Session',
        'المحاكي (18)': 'Simulator (18)',
        'التدريب المخصص السريع': 'Quick Custom Session',
        'اصنع اختبارك من أي مواد ومحاضرات محددة': 'Build your own exam from any subjects & lectures',
        'اختر محاضراتك وادمجها في اختبار واحد': 'Combine your selected lectures into one exam',
        'تحكّم في المواد، السنوات، عدد الأسئلة، والمؤقت': 'Control subjects, years, question count & timer',
        'دمج المحاضرات': 'Merge Lectures',
        'خلط ومؤقت': 'Shuffle & Timer',
        'افتح منشئ التدريب المخصص': 'Open Custom Session Builder',
        'المتكررة': 'High-Yield',
        'الأكثر تكراراً': 'High-Yield',
        'الأكثر تكراراً فقط': 'High-Yield Only',
        'أدوات وإحصائيات ▾': 'Tools & Stats ▾',
        'أدوات وإحصائيات': 'Tools & Stats',
        'طي الأدوات ▴': 'Hide Tools ▴',
        'طي الأدوات': 'Hide Tools',
        'اختبار F2 OSPE:': 'F2 OSPE Exam:',
        'اختبار تجميعات النظري:': 'Theory Exam:',
        'العد التنازلي لاختبار F2 OSPE (27/12 - 8:00 ص):': 'F2 OSPE Countdown (Dec 27 - 8:00 AM):',
        'العد التنازلي للاختبار النظري (MED26):': 'Theory Exam Countdown (MED26):',
        'المحطات': 'Stations',
        'الأسئلة': 'Questions',
        'أتقنتها': 'Mastered',
        'البطاقات': 'Cards',
        'مفضلة': 'Bookmarks',
        'عدّاد التسبيح والأذكار': 'Dhikr & Tasbeeh Counter',
        'إظهار التسبيح ▾': 'Show Counter ▾',
        'تسبيح ▾': 'Dhikr ▾',
        'طي ▴': 'Hide ▴',
        'تواصل مع فريق التجميعات': 'Contact the Compilations Team',
        'تواصل مع فريق العملي': 'Contact the Practical Team',
        'تواصل مع فريق التجميعات (Theory Team)': 'Contact the Theory Team',
        'تواصل مع فريق العملي (Practical Team)': 'Contact the Practical Team',
        'لإرسال أي ملاحظات أو تصحيحات تواصل معنا مباشرة عبر بوت الدفعة': 'To report notes or corrections, contact us directly via the batch Telegram bot',
        'ذِكْرٌ وَطُمَأْنِينَة': 'DHIKR & REFLECTION',
        'اضغط للذكر التالي': 'Click for next Dhikr',
        'الذكر التالي': 'Next Dhikr',
        'ذكر:': 'Dhikr:',

        // Editorial Subject & Lecture Stage
        'المواد الدراسية • SUBJECTS': 'SUBJECTS',
        'وحدات المقرر • UNITS': 'COURSE UNITS',
        'فصول المقرر • CHAPTERS': 'COURSE CHAPTERS',
        'الكل': 'All',
        'التجميعات': 'Compilations',
        'التدريبات': 'Practice',
        'متقنة': 'Mastered',
        'مكتمل': 'Completed',
        'فلاش كارد': 'Flashcard',
        'فلاش كارد ✓': 'Flashcard ✓',
        'عشوائي': 'Shuffle',
        'خلط عشوائي': 'Shuffle Cards',
        'لا توجد عناصر مطابقة للبحث.': 'No matching items found.',
        'لا توجد بطاقات مطابقة لهذا الفلتر حالياً.': 'No cards match this filter currently.',
        'لا توجد محاضرات مطابقة لهذا الفلتر حالياً.': 'No lectures match this filter currently.',
        'لا توجد معامل مطابقة لهذا الفلتر حالياً.': 'No labs match this filter currently.',
        'قسم تجميعات النظري • MED26': 'Theory Compilations • MED26',
        'قسم تجميعات العملي • MED26': 'Practical OSPE Compilations • MED26',
        'تمت أرشفة أسئلة الميد — القسم جاهز لأسئلة الفاينل': 'Midterm questions archived — ready for Final exam questions',
        'لم يتم إضافة مواد بعد في هذا القسم': 'No subjects added to this section yet',
        'سيتم رفع تجميعات وأسئلة الفاينل الجديدة هنا قريباً بإذن الله، وبمجرد نشرها ستظهر تلقائياً!': 'New final exam questions will be uploaded here soon and will appear automatically once published!',
        'يعمل فريق العملي حالياً على إضافة المواد والمعامل والأسئلة، وبمجرد نشرها ستظهر هنا تلقائياً!': 'The Practical Team is currently adding subjects, labs, and stations — they will appear here automatically once published!',

        // Flashcards Dashboards (Anki / Islamic2 / AI)
        'MEDQUEST • خوارزمية التكرار المتباعد SM-2': 'MEDQUEST • SM-2 SPACED REPETITION',
        'ثقافة إسلامية 2 • خوارزمية التكرار المتباعد SM-2': 'ISLAMIC CULTURE 2 • SM-2 SPACED REPETITION',
        'Artificial Intelligence • خوارزمية التكرار المتباعد SM-2': 'ARTIFICIAL INTELLIGENCE • SM-2 SPACED REPETITION',
        'بطاقات': 'Flashcards:',
        'اختر المادة لاستعراض المحاضرات، راجع بالـ SM-2، أو اصنع جلستك المخصصة.': 'Choose a subject to browse lectures, review with SM-2, or build a custom deck.',
        'اختر الوحدة لاستعراض الدروس، راجع بخوارزمية SM-2، أو اصنع جلستك المخصصة.': 'Choose a unit to browse lessons, review with SM-2, or build a custom deck.',
        'اختر الشابتر لاستعراض المحاضرات، راجع بخوارزمية SM-2، أو اصنع جلستك المخصصة.': 'Choose a chapter to browse lectures, review with SM-2, or build a custom deck.',
        'ابدأ مراجعة اليوم': 'Start Today\'s Review',
        'ابدأ مراجعة البطاقات': 'Start Flashcards Review',
        'جلسة مخصصة (Custom Deck)': 'Custom Deck',
        'جميع المطابقة': 'All Matching',
        'المفضلة': 'Bookmarks',
        'تصفير': 'Reset',
        'مستحق للمراجعة اليوم (Due Today)': 'Due Today for Review',
        'بحث': 'Search',
        'ابحث في بطاقات النظري...': 'Search theory flashcards...',
        'ابحث في بطاقات ثقافة إسلامية 2...': 'Search Islamic Culture 2 flashcards...',
        'ابحث في بطاقات Artificial Intelligence...': 'Search Artificial Intelligence flashcards...',
        'وضع الفلاش كارد': 'Flashcard Mode',
        'تصفية المصدر (التجميعات والتدريبات):': 'Filter by Source (Exams & Practice):',
        'تصفية نوع البطاقات:': 'Filter by Card Type:',
        'جاري تحميل بطاقات MedQuest...': 'Loading MedQuest flashcards...',
        'جاري تحميل بطاقات Artificial Intelligence...': 'Loading Artificial Intelligence flashcards...',
        'تجميعات رسمية': 'Official Exams',
        'تدريبات • بنك الشابتر': 'Practice • Chapter Bank',
        'تدريبات': 'Practice',
        'تجميعات': 'Past Exams',
        'تجميعات • فاينال': 'Exam • Final',
        'تجميعات • ميدتيرم': 'Exam • Midterm',
        'تجميعات • بلاكبورد': 'Exam • Blackboard',

        // Custom Deck / Custom Session Builders
        'CUSTOM DECK BUILDER • جلسة مخصصة': 'CUSTOM DECK BUILDER',
        'CUSTOM SESSION BUILDER • تدريب مخصص': 'CUSTOM SESSION BUILDER',
        'منشئ الجلسة المخصصة لبطاقات النظري': 'Custom Theory Flashcards Builder',
        'منشئ الجلسة المخصصة لثقافة إسلامية 2': 'Custom Islamic Culture 2 Deck Builder',
        'منشئ الجلسة المخصصة لـ Artificial Intelligence': 'Custom Artificial Intelligence Deck Builder',
        'إعداد التدريب السريع المخصص': 'Quick Custom Training Builder',
        'اختر المواد، المعامل، والسنوات لتوليد اختبارك الخاص': 'Select subjects, labs, and years to generate your custom quiz',
        'اختر المواد، المحاضرات، والسنوات لتوليد اختبارك الخاص': 'Select subjects, lectures, and years to generate your custom quiz',
        'اختر أي محاضرات من مواد مختلفة وادمجها في جلسة SM-2 واحدة': 'Mix lectures from different subjects into a single SM-2 session',
        'اختر أي دروس من وحدات مختلفة وادمجها في جلسة SM-2 واحدة': 'Mix lessons from different units into a single SM-2 session',
        'اختر أي محاضرات من فصول مختلفة وادمجها في جلسة SM-2 واحدة': 'Mix lectures from different chapters into a single SM-2 session',
        'عودة لبطاقات النظري': 'Back to Theory Flashcards',
        'عودة لثقافة إسلامية 2': 'Back to Islamic Culture 2',
        'عودة لـ Artificial Intelligence': 'Back to Artificial Intelligence',
        'عودة للرئيسية': 'Back to Home',
        'عودة': 'Back',
        '01 • المواد الدراسية': '01 • SUBJECTS',
        '01 • المحاضرات': '01 • LECTURES',
        '01 • الدروس': '01 • LESSONS',
        'اختر المواد (Subjects)': 'Choose Subjects',
        'اختر المحاضرات (من أي مادة)': 'Choose Lectures (Any Subject)',
        'اختر الدروس (من أي وحدة)': 'Choose Lessons (Any Unit)',
        'اختر المحاضرات (من أي فصل)': 'Choose Lectures (Any Chapter)',
        'تحديد الكل': 'Select All',
        'مسح التحديد': 'Clear Selection',
        'مسح الكل': 'Clear All',
        '02 • الحالة': '02 • STATUS',
        '02 • المصدر': '02 • SOURCE',
        'حالة البطاقات (SM-2)': 'Card Status (SM-2)',
        'مصدر الأسئلة (Category)': 'Question Source (Category)',
        'جميع البطاقات في المحاضرات المختارة': 'All cards in selected lectures',
        'جميع البطاقات في الدروس المختارة': 'All cards in selected lessons',
        'المستحقة للمراجعة اليوم فقط (Due)': 'Due Today Only',
        'الجديدة فقط (لم تُراجع بعد)': 'New Cards Only (Unreviewed)',
        'أخطائي فقط في هذه المحاضرات': 'My Mistakes Only in Selected Lectures',
        'أخطائي فقط في هذه الدروس': 'My Mistakes Only in Selected Lessons',
        'المفضلة فقط في هذه المحاضرات': 'Bookmarks Only in Selected Lectures',
        'المفضلة فقط في هذه الدروس': 'Bookmarks Only in Selected Lessons',
        '03 • الأنواع': '03 • TYPES',
        '03 • السنوات': '03 • YEARS',
        'أنواع البطاقات': 'Card Types',
        'سنوات التجميعات (Years)': 'Compilation Years',
        'اختيار من متعدد': 'Multiple Choice',
        'صح وخطأ': 'True / False',
        'حالات': 'Clinical Cases',
        'توصيل': 'Matching',
        'Match توصيل': 'Matching',
        'ترتيب': 'Ordering',
        'المصدر: الكل (التجميعات + التدريبات)': 'Source: All (Exams + Practice)',
        'تجميعات فقط': 'Past Exams Only',
        'تجميعات الاختبارات فقط (فاينال + ميد + بلاكبورد)': 'Official Exams Only (Final + Midterm + BB)',
        'تدريبات فقط': 'Practice Only',
        'التدريبات كاملة (الدروس + بنوك الشباتر)': 'All Practice (Drills + Chapter Banks)',
        'بنوك الشباتر فقط': 'Chapter Banks Only',
        '04 • الجلسة': '04 • SESSION',
        'إعدادات الجلسة': 'Session Settings',
        'إعدادات الجلسة والمؤقت': 'Session & Timer Settings',
        'عدد البطاقات في الجلسة:': 'Cards per session:',
        'جميع البطاقات المطابقة': 'All matching cards',
        '15 بطاقة': '15 cards',
        '25 بطاقة': '25 cards',
        '40 بطاقة': '40 cards',
        '60 بطاقة': '60 cards',
        '100 بطاقة': '100 cards',
        'خلط عشوائي بين المحاضرات': 'Shuffle across lectures',
        'خلط عشوائي بين الدروس': 'Shuffle across lessons',
        'البدء بوضع الفلاش كارد (إخفاء الخيارات)': 'Start in Flashcard Mode (hide options)',
        'نمط الأسئلة:': 'Question Type:',
        'مقالي': 'Essay / Short Answer',
        'اختيارات MCQ': 'MCQ Choices',
        'عدد المحطات:': 'Station Count:',
        'عدد الأسئلة:': 'Question Count:',
        'جميع المحطات المطابقة': 'All matching stations',
        'جميع الأسئلة المطابقة': 'All matching questions',
        '10 محطات': '10 stations',
        '18 محطة': '18 stations',
        '25 محطة': '25 stations',
        '50 محطة': '50 stations',
        '10 أسئلة': '10 questions',
        '18 سؤال': '18 questions',
        '25 سؤال': '25 questions',
        '50 سؤال': '50 questions',
        'المؤقت:': 'Timer:',
        'بدون مؤقت': 'No Timer',
        '60 ثانية': '60 sec',
        '90 ثانية': '90 sec',
        '120 ثانية': '120 sec',
        'ترتيب عشوائي للمحطات': 'Shuffle stations',
        'ترتيب عشوائي للأسئلة': 'Shuffle questions',
        'عدد المحطات المطابقة لاختياراتك:': 'Matching stations:',
        'عدد الأسئلة المطابقة لاختياراتك:': 'Matching questions:',
        'المحاضرات المختارة:': 'Selected lectures:',
        'الدروس المختارة:': 'Selected lessons:',
        'البطاقات المطابقة:': 'Matching cards:',
        'ابدأ الجلسة المخصصة الآن': 'Start Custom Session Now',
        'ابدأ التدريب المخصص الآن': 'Start Custom Training Now',
        'تحدي صاحبي 1v1 بهذه الإعدادات': 'Challenge Friend 1v1 with These Settings',

        // Trainer & Flashcard Player
        'إنهاء وتقرير': 'Finish & Report',
        'إنهاء الجلسة وعرض النتيجة': 'Finish Session & View Score',
        'حجم خط السؤال': 'Question font size',
        'إعادة الحجم الافتراضي': 'Reset default size',
        'تبديل موضع الصورة (بجانب السؤال أو فوقه)': 'Toggle image layout (side-by-side or stacked)',
        'الصورة بجانب': 'Side Image',
        'الصورة فوق': 'Top Image',
        'التركيز': 'Focus',
        'وضع التركيز': 'Focus Mode',
        'إنهاء التركيز (Esc)': 'Exit Focus (Esc)',
        'خريطة البطاقات:': 'Card Map:',
        'خريطة المحطات:': 'Station Map:',
        'خريطة الأسئلة:': 'Question Map:',
        'صحيحة': 'Correct',
        'خاطئة': 'Wrong',
        'بلّغ': 'Report',
        'بلّغ عن خطأ': 'Report Issue',
        'بلّغ عن خطأ في هذا السؤال': 'Report an issue with this question',
        'بلّغ عن خطأ في هذه البطاقة': 'Report an issue with this card',
        'نسخ رابط السؤال': 'Copy Link',
        'تم النسخ': 'Copied',
        'استمع للنطق الطبي': 'Listen to pronunciation',
        'نطق': 'Pronounce',
        'نطق المصطلح': 'Pronounce',
        'سؤال البطاقة:': 'CARD QUESTION:',
        'الإجابة النموذجية والشرح:': 'MODEL ANSWER & EXPLANATION:',
        'الشرح والتوضيح:': 'Explanation:',
        'عرض السلايد المرجعي': 'View Reference Slide',
        'عرض الصفحة المرجعية': 'View Reference Page',
        'عرض المرجع': 'View Reference',
        'إظهار الإجابة النموذجية': 'Show Model Answer',
        'إظهار الإجابة النموذجية (Space)': 'Show Model Answer (Space)',
        'إظهار جدول الحل': 'Reveal Solution Table',
        'إظهار الحل النموذجي': 'Reveal Solution',
        'إظهار الترتيب الصحيح': 'Reveal Correct Order',
        'مسح الاختيارات': 'Clear Picks',
        'مسح الترتيب': 'Reset Order',
        'تحقق من الترتيب': 'Check Order',
        'اختر مصطلحاً من الأعلى': 'Pick a term from above',
        'اضغط لتحديد الخانة': 'Click to select slot',
        'قيّم تذكّرك للبطاقة (SM-2) لجدولة المراجعة القادمة:': 'Rate your recall (SM-2) to schedule the next review:',
        '1. Again • إعادة': '1. Again',
        '2. Hard • صعب': '2. Hard',
        '3. Good • جيد': '3. Good',
        '4. Easy • سهل': '4. Easy',
        '10 دقائق': '10 min',
        '12 ساعة': '12 hrs',
        'يوم واحد': '1 day',
        'يومان': '2 days',
        '4 أيام': '4 days',
        'شهر واحد': '1 month',
        'جديدة': 'New',
        'السؤال السابق': 'Previous Question',
        'السؤال التالي': 'Next Question',
        'المحطة السابقة': 'Previous Station',
        'المحطة التالية': 'Next Station',
        'السابق': 'Prev',
        'التالي': 'Next',
        'العدسة: إيقاف': 'Loupe: Off',
        'العدسة: مفعّلة': 'Loupe: On',
        'توضيح العينة': 'Enhance Slide',
        'توضيح: متوسط': 'Enhance: Medium',
        'توضيح: عالي': 'Enhance: High',
        'تدوير': 'Rotate',
        'تكبير': 'Zoom',
        'الشريحة كاملة': 'Full Slide',
        'سؤال نظري مباشر في الاختبار بدون صورة عينة مرفقة': 'Direct text-based exam question with no specimen image',
        'المصحح التلقائي للإجابة (اختياري):': 'Auto-Check Answer (Optional):',
        'يتسامح مع الأخطاء الإملائية': 'Typo-tolerant checker',
        'تحقق من إجابتي': 'Check Answer',
        'إجابة صحيحة! طابقت الكلمات المفتاحية.': 'Correct! Matched the key terms.',
        'لم تطابق الكلمات المفتاحية بدقة، راجع الإجابة النموذجية أدناه.': 'Did not match key terms closely — review the model answer below.',
        'قيّم إجابتك للبطاقة (المراجعة المتباعدة وبنك الأخطاء):': 'Rate your answer (Spaced Repetition & Mistakes Bank):',
        'عرفته صح (أتقنته)': 'Got It Right (Mastered)',
        'متوسط (أعده آخر الجلسة)': 'Medium (Repeat Later)',
        'صعب / راجعني فيه': 'Hard / Review Soon',
        'تنبيه فريق العملي (Practical Team Note):': 'Practical Team Note:',
        'تنبيه فريق التجميعات (Theory Team Note):': 'Theory Team Note:',
        'تجميعات سابقة موثقة': 'Verified Past Exam',
        'تجميعات سابقة': 'Past Exam',
        'تدريب عملي': 'Practical Drill',
        'تدريب نظري': 'Theory Drill',
        'تدريب': 'Practice',
        'مراجعة أخطائي (التثبيت المزدوج 2×)': 'My Mistakes Review (2× Mastery)',
        'مراجعة أخطائي': 'My Mistakes Review',
        'محطة اختبار محاكي (تم إخفاء المادة واللاب لمنع حرق الإجابة)': 'Exam Simulator Station (subject & lab hidden)',
        'سؤال اختبار محاكي (تم إخفاء المادة والمحاضرة لمنع حرق الإجابة)': 'Exam Simulator Question (subject & lecture hidden)',
        'انتهى وقت المحطة! أُضيف السؤال لقسم «مراجعة أخطائي».': 'Time\'s up! Added to My Mistakes.',
        'تمت جدولة هذه المحطة لتظهر لك مجدداً بعد قليل!': 'Scheduled to reappear shortly!',
        'Again: ستظهر هذه البطاقة مجدداً بعد 3 بطاقات وأُضيفت للمستحق اليوم': 'Again: Card will reappear in 3 cards and is marked Due Today',
        'بطل! تم إتقانه مرتين متتاليتين وحذفه من أخطائك': 'Great job! Mastered 2× in a row and cleared from Mistakes',
        'ممتاز (1/2) — حلّه صح مرة أخرى ليتخرج من أخطائك': 'Nice (1/2) — answer correctly once more to clear from Mistakes',
        'أُضيف لقسم «مراجعة أخطائي» (0/2)': 'Added to My Mistakes (0/2)',
        'إيقاف نهائياً': 'Disable',
        'استبعاد / شطب الخيار (أو كليك يمين)': 'Strike out option (or right-click)',
        'إعادة ضبط': 'Reset',
        'إغلاق': 'Close',
        'كبّر بإصبعين أو بعجلة الفأرة • اسحب لتحريك السلايد • نقرتين للتكبير السريع': 'Pinch or scroll to zoom • Drag to pan • Double-tap to quick zoom',
        'كبّر بإصبعين أو بعجلة الفأرة • اسحب لتحريك العينة • نقرتين للتكبير السريع': 'Pinch or scroll to zoom • Drag to pan • Double-tap to quick zoom',

        // Atlas, Report, Scoreboard, Checklist, Pomodoro, AI Tutor, Modals
        'الأطلس البصري السريع ومفاتيح البصم': 'Quick Visual Atlas & Buzzwords',
        'المراجعة السريعة لبنك النظري': 'Quick Theory Bank Review',
        'مراجعة خاطفة لجميع صور العينات والكلمات المفتاحية قبل دخول قاعة الـ OSPE بـ 10 دقائق': 'Rapid review of all specimen images & buzzwords 10 minutes before the OSPE hall',
        'مراجعة سريعة لجميع أسئلة المحاضرات وإجاباتها النموذجية قبل الاختبار': 'Quick review of all lecture questions and model answers before the exam',
        'صور العينات': 'Specimen Images',
        'جدول مفاتيح البصم': 'Buzzwords Table',
        'ابحث عن عينة أو تشخيص...': 'Search specimen or diagnosis...',
        'تدرّب على السؤال': 'Practice Station',
        'الدرجة النهائية المعتمدة (من 20)': 'Official Score (out of 20)',
        'المحطات الصحيحة': 'Correct Stations',
        'الأسئلة الصحيحة': 'Correct Questions',
        'أعلى سلسلة (Combo)': 'Best Streak (Combo)',
        'الوقت المستغرق': 'Time Elapsed',
        'حفظ بطاقة النتيجة كصورة': 'Save Score Card Image',
        'نسخ رابط تحدي 1v1 بنتيجتي ووقتي': 'Copy 1v1 Challenge Link with My Score',
        'تحليل نقاط الضعف حسب المعمل (Lab Breakdown):': 'Weakness Breakdown by Lab:',
        'تحليل نقاط الضعف حسب المحاضرة (Lecture Breakdown):': 'Weakness Breakdown by Lecture:',
        'راجع أخطاء هذه الجلسة فوراً': 'Review Session Mistakes Now',
        'اختبار محاكي جديد (18 محطة)': 'New 18-Station Simulator',
        'اختبار محاكي جديد (18 سؤال)': 'New 18-Question Simulator',
        'العودة للرئيسية': 'Back to Home',
        'إجابات صحيحة': 'Correct Answers',
        'نسبة الإتقان': 'Mastery Rate',
        'للمراجعة': 'To Review',
        'SESSION COMPLETE • ملخص الجلسة': 'SESSION COMPLETE • SUMMARY',
        'لوحة المتصدرين الموحّدة | MED26 Score Board': 'Unified Leaderboard | MED26 Score Board',
        'بيانات موحّدة عبر جميع صفحات المنصة • حسابك:': 'Unified across all platform pages • Your account:',
        'بيانات موحّدة لجميع أقسام المنصة • حسابك:': 'Unified across all platform sections • Your account:',
        'تحديث': 'Refresh',
        'تغيير اسمي': 'Change Name',
        'ترتيبك الموحّد': 'Unified Rank',
        'مجموع أسئلتك': 'Total Solved',
        'أعلى سلسلة': 'Best Streak',
        'أكثر 15 طالب حلّوا أسئلة في المنصة': 'Top 15 Students by Questions Solved',
        'أعلى 15 في الـ Streak': 'Top 15 Highest Streaks',
        'لا توجد نتائج مسجلة بعد — كن أول المتصدرين!': 'No scores recorded yet — be the first on top!',
        'طالب MED26': 'MED26 Student',
        '(أنت ⭐)': '(You ⭐)',
        '(أنت)': '(You)',
        'F2 OSPE CHECKLIST • ختم اللابات': 'F2 OSPE CHECKLIST • LAB TRACKER',
        'THEORY CHECKLIST • ختم المحاضرات': 'THEORY CHECKLIST • LECTURE TRACKER',
        'المادة': 'Subject',
        'ملاحظات': 'Notes',
        'ملاحظة...': 'Note...',
        'لا توجد عناصر مضافة بعد.': 'No items added yet.',
        'سُلّم الألقاب والأوسمة • MED26': 'MED26 RANK ROADMAP & BADGES',
        'بلغت القمّة': 'Peak Rank Reached',
        'بومودورو': 'Pomodoro',
        'مؤقت المذاكرة': 'Study Timer',
        'تصغير _': 'Minimize _',
        'إخفاء': 'Hide',
        'ابدأ المؤقت': 'Start Timer',
        'إيقاف': 'Pause',
        'إعادة': 'Reset',
        '25 د': '25m',
        '45 د': '45m',
        '60 د': '60m',
        'راحة': 'Break',
        'تخصيص (بالدقائق):': 'Custom (minutes):',
        'اسأل المناضل (AI)': 'Ask Al-Munadil (AI)',
        'المناضل | مساعد MED26 الذكي': 'Al-Munadil | MED26 AI Assistant',
        'جاهز لأسئلتك اليدوية': 'Ready for your questions',
        'إعدادات الذكاء الاصطناعي': 'AI Settings',
        'اسأل المناضل أي سؤال...': 'Ask Al-Munadil anything...',
        'اسأل المناضل أي سؤال عن هذه العينة...': 'Ask Al-Munadil anything about this specimen...',
        'اسأل المناضل أي سؤال عن هذا السؤال النظري...': 'Ask Al-Munadil anything about this question...',
        'اكتب أي سؤال يدوي في الخانة بالأسفل وسأشرحه لك فوراً!': 'Type any question below and I will explain it right away!',
        'إرسال': 'Send',
        'نبض الدفعة الحي': 'Live Batch Pulse',
        'لا توجد تدريبات إلى الآن، سيتم إضافتها قريباً': 'No practice sets added yet — coming soon',
        'العودة للصفحة الرئيسية': 'Back to Home',
        'تدرّب على هذا المعمل': 'Practice This Lab',
        'تدرّب على هذه المحاضرة': 'Practice This Lecture',
        'إجمالي الأسئلة المحلولة:': 'Total Questions Solved:',
        'إجمالي المحطات المحلولة:': 'Total Stations Solved:',

        // Backup & Smart Report Modals (med26-tools.js)
        'النسخ الاحتياطي ونقل التقدّم': 'Backup & Progress Transfer',
        'انقل تقدّمك وجدول SM-2 والمفضلة بين الجوال والآيباد والكمبيوتر': 'Sync your progress, SM-2 schedule & bookmarks across phone, iPad & PC',
        'تصدير / نسخ احتياطي': 'Export / Backup',
        'استيراد من جهاز آخر': 'Import from Another Device',
        'جدول SM-2': 'SM-2 Schedule',
        'كود النقل المضغوط (Sync Code):': 'Compressed Sync Code:',
        'نسخ كود النقل': 'Copy Sync Code',
        'تحميل ملف JSON': 'Download JSON File',
        'عرض رمز QR للمسح السريع بكاميرا الجوال/الآيباد': 'Show QR Code for Quick Mobile/iPad Scan',
        'امسح الرمز بكاميرا الجوال أو الآيباد لنقل تقدّمك مباشرة': 'Scan with your phone or iPad camera to transfer progress instantly',
        'الصق كود النقل (MED26Z1:...) أو حمّل ملف JSON:': 'Paste Sync Code (MED26Z1:...) or upload JSON file:',
        'اختيار ملف JSON': 'Choose JSON File',
        'دمج ذكي': 'Smart Merge',
        'استبدال': 'Replace',
        'استعادة التقدّم الآن': 'Restore Progress Now',
        'إرسال مباشر لقسم المراجعة في لوحة الإدارة': 'Sent directly to the Admin Review Queue',
        'اختر نوع الخطأ:': 'Select issue type:',
        'خطأ في الإجابة النموذجية': 'Wrong model answer',
        'خطأ في صياغة السؤال / إملاء': 'Question wording / typo',
        'خطأ إملائي أو نص ناقص': 'Typo or missing text',
        'مشكلة في الصورة / السلايد المرجعي': 'Image / reference slide issue',
        'مشكلة في الصورة المرفقة': 'Issue with attached image',
        'خطأ في التصنيف (المادة / الدرس)': 'Wrong subject / lesson category',
        'ملاحظة إضافية (اختياري):': 'Additional note (optional):',
        'اكتب التصحيح الصحيح أو رقم السلايد إن أمكن...': 'Write the correction or slide number if possible...',
        'نسخ البلاغ كاملاً': 'Copy Full Report',
        'تأكيد الإجراء': 'Confirm Action',
        'تأكيد': 'Confirm',
        'نعم، متابعة': 'Yes, Continue',
        'إلغاء': 'Cancel',
        'تراجع': 'Cancel',
        'تصفير الآن': 'Reset Now',
        'تصفير الكل': 'Reset All',
        'تصفير جدول الختم': 'Reset Checklist',
        'هل تريد تصفير جميع علامات وملاحظات جدول الختم؟': 'Reset all checkmarks and notes in the checklist?',
        'تم تصفير جدول الختم بنجاح': 'Checklist reset successfully',

        // Common Toasts & Alerts
        'لم يتم تحميل البطاقات بعد.': 'Flashcards have not loaded yet.',
        'لا توجد بطاقات مطابقة لاختيارك حالياً.': 'No flashcards match your selection.',
        'لا توجد بطاقات مطابقة للفلاتر المختارة.': 'No flashcards match the selected filters.',
        'لا توجد تجميعات حالياً.': 'No compilations available yet.',
        'لا توجد بطاقات مستحقة للمراجعة اليوم! ابدأ بأي درس ليبدأ جدول SM-2 في العمل.': 'No cards due today! Start any lesson to activate your SM-2 schedule.',
        'اختر درساً أو محاضرة واحدة على الأقل لتكوين جلستك المخصصة.': 'Select at least one lesson or lecture to build your custom deck.',
        'يرجى اختيار مادة واحدة على الأقل لتوليد الأسئلة.': 'Please select at least one subject to generate questions.',
        'يرجى اختيار مادة واحدة على الأقل لإنشاء التحدي.': 'Please select at least one subject to create a challenge.',
        'قائمة المفضلة فارغة حالياً!': 'Your bookmarks list is currently empty!',
        'قسم «مراجعة أخطائي» فارغ حالياً — أحسنت!': 'Your Mistakes list is empty — well done!',
        'سلة الأخطاء والمفضلة فارغة حالياً!': 'Your Mistakes & Bookmarks lists are empty!',
        'اكتب التشخيص أولاً للتحقق منه.': 'Type your diagnosis first to check it.',
        'انتهى وقت المذاكرة!': 'Study session complete!',
        'انتهت الاستراحة!': 'Break is over!',
        'تم نسخ كود النقل! افتح المنصة في جهازك الآخر واختر «استيراد» والصقه.': 'Sync code copied! Open the platform on your other device, click Import, and paste it.',
        'تم تحميل ملف النسخة الاحتياطية JSON بنجاح!': 'JSON backup file downloaded successfully!',
        'تم استيراد التقدّم بنجاح! جاري تحديث الصفحة...': 'Progress imported successfully! Reloading...',
        'وصل بلاغك مباشرة لقسم المراجعة في لوحة الإدارة، جزاك الله خيراً!': 'Your report was sent directly to the Admin Review Queue. Thank you!',
        'جاري إرسال البلاغ...': 'Sending report...',
        'لا توجد أسئلة نظري منشورة بعد — سيضيفها فريق التجميعات قريباً!': 'No theory questions published yet — coming soon!',
        'لا توجد محطات مطابقة حالياً.': 'No matching stations right now.',
        'لا توجد أسئلة منشورة في هذا القسم لبدء المحاكي بعد!': 'No published questions in this section to start the simulator yet!',
        'لا توجد أسئلة اختيارات (MCQ) في هذا القسم بعد لبدء تحدي الـ 60 ثانية!': 'No MCQ questions available yet to start the 60s Blitz!',

        // Curtain hints
        'جاري تهيئة بطاقات النظري التفاعلية • اضغط للتجاوز': 'Loading Theory Flashcards • Click to skip',
        'جاري تهيئة بطاقات ثقافة إسلامية 2 • اضغط للتجاوز': 'Loading Islamic Culture 2 • Click to skip',
        'جاري تهيئة بطاقات Artificial Intelligence • اضغط للتجاوز': 'Loading Artificial Intelligence • Click to skip',
        'جاري تهيئة بنك العملي OSPE • اضغط للتجاوز': 'Loading Practical OSPE Bank • Click to skip',
        'جاري تهيئة بنك النظري • اضغط للتجاوز': 'Loading Theory Question Bank • Click to skip',

        // Empty states & small UI labels
        'لا توجد أسئلة نظري مضافة بعد للمراجعة السريعة.': 'No theory questions added yet for quick review.',
        'لا توجد محاضرات نظري مضافة بعد — ستظهر هنا تلقائياً فور إضافتها من لوحة الأدمن.': 'No theory lectures added yet — they will appear automatically once published.',
        'لا توجد مواد مضافة في هذا القسم بعد — ستظهر تلقائياً فور إضافتها من لوحة الأدمن.': 'No subjects added yet — they will appear automatically once published.',
        'سيتم عرض سؤال اليوم هنا تلقائياً فور إضافة أول سؤال من لوحة الأدمن.': 'Question of the day will appear here automatically once the first question is added.',
        'بانتظار إضافة أسئلة النظري': 'Waiting for theory questions',
        'لا توجد عينات': 'No specimens',

        // Pledge stray conjunction & punctuation safety
        'و': 'and ',
        '،': ', ',
        '(أنت': '(You',
        '(أنت )': '(You)',
        '(أنت ⭐)': '(You ⭐)',
        'أنت': 'You',

        // AI lecture titles (both unsplit & post-SVG-icon split fragments)
        'تجميعات الاختبارات (فاينال + ميد + بلاكبورد)': 'Official Exam Compilations (Final + Midterm + Blackboard)',
        'بنك الشابتر الشامل (تدريبات)': 'Comprehensive Chapter Bank (Practice)',
        'بنك الشابتر': 'Chapter Bank',
        'تجميعات الاختبارات': 'Official Exam Compilations',

        // Theory countdown / misc safety
        'تجميعات النظري Exam:': 'Theory Exam:',
        'تجميعات النظري': 'Theory Compilations',
        'النظري': 'Theory',
        'العملي': 'Practical',
        'العملي OSPE': 'Practical OSPE',
        'النظري Theory': 'Theory Bank',
        'بطاقات النظري (MedQuest)': 'Theory Flashcards (MedQuest)',
        'المنصة': 'Platform',
        'ثقافة إسلامية 2 • EMERALD EDITION': 'ISLAMIC CULTURE 2 • EMERALD EDITION',
        'قسم بطاقات النظري التفاعلية | MED26': 'Interactive Theory Flashcards | MED26',
        'جلسة بطاقات النظري التفاعلية | MED26': 'Theory Flashcards Session | MED26',
        'قسم التدريبات العملية | MED26 OSPE': 'Practical Drills | MED26 OSPE',
        'قسم التدريبات العملية • MED26': 'Practical Drills • MED26',
        'قسم التدريبات العملية': 'Practical Drills',
        'قسم التدريبات النظرية': 'Theory Drills',
        'التدريبات العملية': 'Practical Drills',
        'التدريبات النظرية': 'Theory Drills',
        'فريق العملي': 'Practical Team',
        'فريق التجميعات': 'Compilations Team',
        'المناضل': 'Al-Munadil',

        // Units & common short UI words
        'مادة': 'Subject',
        'مواد': 'Subjects',
        'وحدة': 'Unit',
        'وحدات': 'Units',
        'فصل': 'Chapter',
        'فصول': 'Chapters',
        'درس': 'Lesson',
        'دروس': 'Lessons',
        'محاضرة': 'Lecture',
        'محاضرات': 'Lectures',
        'لاب': 'Lab',
        'لابات': 'Labs',
        'معمل': 'Lab',
        'معامل': 'Labs',
        'محطة': 'Station',
        'محطات': 'Stations',
        'سؤال': 'Question',
        'أسئلة': 'Questions',
        'متتالية': 'Streak',
        'محاضرات المادة': 'Subject Lectures',
        'محاضرات الفصل': 'Chapter Lectures',
        'دروس الوحدة': 'Unit Lessons',
        'الوحدة': 'Unit',
        'الفصل': 'Chapter',
        'بالكامل': 'Full',
        'مسح': 'Clear',
        'الصحيحة': 'Correct',
        'الوقت': 'Time',
        'التدريب الشامل': 'Full Practice',
        'استئناف الجلسة': 'Resume Session',
        'استئناف الجلسة السابقة': 'Resume Previous Session',
        'استبعاد الخيار': 'Strike Out Option',
        'إغلاق التنبيه': 'Dismiss Alert',
        'إعادة المحاولة': 'Try Again',
        'الصفحة المرجعية': 'Reference Page',
        'الشرح والتوضيح:': 'Explanation:',
        'توصيل تفاعلي': 'Interactive Matching',
        'ترتيب خطوات': 'Step Ordering',
        '← اختر مصطلحاً من الأعلى': '← Pick a term from above',
        'محطة مشتركة': 'Shared Station',
        'تدريب من الأطلس البصري': 'Visual Atlas Practice',
        'محاكي الـ OSPE': 'OSPE Simulator',
        'الأداء: ممتاز (100%)': 'Performance: Excellent (100%)',
        'تحدي 60 ثانية': '60s Blitz Challenge',
        'يحتاج تركيز:': 'Needs Focus:',
        'متقن:': 'Mastered:',
        'غير محدد': 'Not specified',
        'بداية قوية!': 'Strong Start!',
        'تركيز عالي': 'High Focus',
        'وحش العملي': 'OSPE Beast',
        'وحش النظري': 'Theory Beast',
        'دكتور المستقبل': 'Future Doctor',
        'أسطورة الـ OSPE': 'OSPE Legend',
        'أسطورة النظري': 'Theory Legend',
        'ابدأ بالتجميعات الأكثر تكراراً': 'Start with High-Yield Compilations',
        'ابدأ بالمحطات الأكثر تكراراً': 'Start with High-Yield Stations',
        'ابدأ بالأسئلة الأكثر تكراراً في النظري (High-Yield)': 'Start with High-Yield Theory Questions',
        'سؤال اليوم السريع': 'Quick Question of the Day',
        'محطة اليوم السريعة': 'Quick Station of the Day',
        'سؤال عشوائي آخر': 'Another Random Question',
        'عينة عشوائية أخرى': 'Another Random Specimen',
        'تدرّب على هذه المحاضرة': 'Practice This Lecture',
        'الأطلس البصري ومفاتيح البصم': 'Visual Atlas & Buzzwords',
        'المراجعة السريعة والأسئلة': 'Quick Review & Questions',
        'إجمالي المحطات': 'Total Stations',
        'إجمالي الأسئلة': 'Total Questions',
        'محطات أتقنتها': 'Mastered Stations',
        'أسئلة أتقنتها': 'Mastered Questions',
        'ختم اللابات': 'Lab Checklist',
        'ختم المحاضرات': 'Lecture Checklist',
        'فلترة اللابات': 'Filter Labs',
        'فلترة المحاضرات': 'Filter Lectures',
        'مراجعة المحطات الأكثر تكراراً': 'Review High-Yield Stations',
        'مراجعة الأسئلة الأكثر تكراراً': 'Review High-Yield Questions',
        'اختر المواد، المعامل، والسنوات': 'Select Subjects, Labs & Years',
        'اختر المواد، المحاضرات، والسنوات': 'Select Subjects, Lectures & Years',
        'اختر المواد واللابات الفرعية والسنوات': 'Select Subjects, Sub-Labs & Years',
        'اختر المواد والمحاضرات الفرعية والسنوات': 'Select Subjects, Sub-Lectures & Years',
        'المصحح التلقائي للإجابة': 'Auto Answer Grader',
        'المصحح التلقائي للكتاب': 'Auto Answer Grader',
        'بصمة "المناضل" السريعة': 'Quick Mnemonic Tip',
        'ربط "المناضل" السريع': 'Quick Study Connection',
        'شرح المحطة الحالية': 'Explain Current Station',
        'شرح السؤال الحالي': 'Explain Current Question',
        'كيف أفرقها عن المتشابهات؟': 'How to differentiate from look-alikes?',
        'خطة وChecklist لابات F2 OSPE': 'F2 OSPE Labs Checklist',
        'خطة وChecklist محاضرات النظري': 'Theory Lectures Checklist',
        'سلسلة 3 صح!': '3 Correct Streak!',

        // Empty track states
        'القسم جاهز لاستقبال البطاقات': 'Section is ready for flashcards',
        'سيتم إضافة البطاقات هنا قريباً بإذن الله.': 'Flashcards will be added here soon.',
        'تمت أرشفة بطاقات الميد — القسم جاهز لبطاقات الفاينل': 'Midterm cards archived — ready for Final cards',
        'سيتم إضافة بطاقات المراجعة الجديدة الخاصة بالفاينل هنا قريباً بإذن الله، وبمجرد رفعها ستظهر المواد والمحاضرات تلقائياً.': 'New Final review flashcards will be added here soon and will appear automatically.',
        'صفحة بطاقات «Artificial Intelligence» جاهزة': 'Artificial Intelligence Flashcards page is ready',
        'سيتم إضافة بطاقات وأسئلة كورس Artificial Intelligence هنا قريباً بإذن الله، وبمجرد رفعها ستظهر الفصول والمحاضرات تلقائياً.': 'AI course flashcards will be added here soon and will appear automatically.',
        'صفحة بطاقات «ثقافة إسلامية 2» جاهزة': 'Islamic Culture 2 Flashcards page is ready',
        'سيتم إضافة بطاقات وأسئلة مادة ثقافة إسلامية 2 هنا قريباً بإذن الله، وبمجرد رفعها ستظهر الوحدات والدروس تلقائياً.': 'Islamic Culture 2 flashcards will be added here soon and will appear automatically.',

        // 1v1 VS Arena & Challenges
        'نتيجة المواجهة المباشرة (1v1 VS MODE)': 'Direct Duel Result (1v1 VS MODE)',
        'رابط تحدي 1v1 جاهز للإرسال!': '1v1 Challenge Link Ready to Share!',
        'مواجهة 1v1 ضد': '1v1 Duel vs.',
        'وضع إنشاء تحدي 1v1': '1v1 Challenge Creation Mode',
        'أكمل المحطات الآن ليتم توليد رابط التحدي المشفّر باسمك ونتيجتك ووقتك!': 'Complete the stations now to generate an encoded challenge link with your name, score & time!',
        'أكمل الأسئلة الآن ليتم توليد رابط التحدي المشفّر باسمك ونتيجتك ووقتك!': 'Complete the questions now to generate an encoded challenge link with your name, score & time!',
        'عندما يفتح زميلك الرابط سيحل نفس المحطات وتظهر له شاشة مقارنة (VS) مباشرة ضد نتيجتك ووقتك.': 'When your friend opens the link, they will solve the same set and get a live VS comparison against your score & time.',
        'عندما يفتح زميلك الرابط سيحل نفس الأسئلة وتظهر له شاشة مقارنة (VS) مباشرة ضد نتيجتك ووقتك.': 'When your friend opens the link, they will solve the same set and get a live VS comparison against your score & time.',
        'نسخ رسالة ورابط التحدي للتلقرام': 'Copy Challenge Message & Link',
        'نسخ الرابط فقط': 'Copy Link Only',
        'نسخ رسالة ردّ التحدي 1v1': 'Copy 1v1 Rematch Message',
        'إعادة نفس المواجهة': 'Rematch Same Duel',
        'تم نسخ رسالة التحدي + الرابط! الصقها مباشرة في التلقرام أو الواتساب': 'Challenge message & link copied! Paste directly in Telegram or WhatsApp',
        'لا توجد أسئلة نظري منشورة حالياً لبدء تحدي 1v1.': 'No published theory questions available yet to start a 1v1 duel.',
        'لا توجد محطات عملي متاحة حالياً لبدء تحدي 1v1.': 'No practical stations available yet to start a 1v1 duel.',
        'لا توجد أسئلة نظري مطابقة لهذا الخيار حالياً.': 'No matching theory questions for this selection yet.',
        'لا توجد تجميعات مطابقة لهذا الخيار حالياً.': 'No matching compilations for this selection yet.',
        'لا توجد تجميعات نظري مطابقة لهذا الخيار حالياً.': 'No matching theory compilations for this selection yet.',
        'لا توجد محطات مطابقة لهذا الخيار حالياً.': 'No matching stations for this selection yet.',
        'انسخ الرسالة والرابط:': 'Copy message & link:',
        'انسخ رابط تحدي 1v1:': 'Copy 1v1 challenge link:',

        // Backup & Transfer Modal (med26-tools.js)
        'أو حمّل': 'or download a',
        'كود النقل المختصر': 'Short Transfer Code',
        'ملف JSON': 'JSON file',
        'لنقله بضغطة زر.': 'to transfer with one click.',
        'تعذّر توليد QR بدون إنترنت — استخدم كود النقل أو ملف JSON': 'Cannot generate QR offline — use the Transfer Code or JSON file',
        'أدخل كود النقل أو اختر ملف JSON أولاً.': 'Enter a transfer code or select a JSON file first.',
        'صيغة JSON غير صالحة.': 'Invalid JSON format.',
        'كود النقل غير مكتمل أو تالف.': 'Transfer code is incomplete or corrupted.',
        'كود غير معروف — يجب أن يبدأ بـ MED26Z1: أو MED26J1: أو يكون ملف JSON من المنصة.': 'Unknown code — must start with MED26Z1: or MED26J1: or be a valid platform JSON file.',
        'متصفحك قديم لا يدعم فك الضغط، استخدم ملف JSON بدلاً من الكود.': 'Your browser does not support decompression — please use a JSON file instead.',
        'تم تحديد كود النقل — انسخه الآن.': 'Transfer code selected — copy it now.',

        // Smart Report Modal & Legacy Report Modal
        'يُرفق تلقائياً [المسار | المادة | الدرس | رقم السؤال]': 'Auto-attaches [Track | Subject | Lesson | Question #]',
        'بلاغ خطأ — منصة MED26': 'Error Report — MED26 Platform',
        'الإبلاغ عن خطأ في السؤال': 'Report a Question Error',
        'نوع الخطأ أو الملاحظة:': 'Error Type or Note:',
        'خطأ إملائي أو نص غير واضح': 'Typo or unclear text',
        'صورة غير مطابقة أو غير واضحة': 'Wrong or unclear image',
        'تصنيف المحاضرة أو المادة غير صحيح': 'Wrong lecture or subject category',
        'تصنيف اللاب أو المادة غير صحيح': 'Wrong lab or subject category',
        'ملاحظة أخرى': 'Other note',
        'إرسال البلاغ لفريق العملي': 'Submit Report to Practical Team',
        'إرسال البلاغ لفريق التجميعات': 'Submit Report to Compilations Team',
        'جاري الإرسال...': 'Sending...',
        'افتح سؤالاً أو بطاقة أولاً للإبلاغ عن خطأ.': 'Open a question or flashcard first to report an error.',
        'تم إرسال البلاغ بنجاح إلى صندوق البلاغات في لوحة الأدمن، شكراً لمساهمتك!': 'Report sent successfully to the admin inbox — thank you!',
        'تعذر إرسال البلاغ، تأكد من اتصالك بالإنترنت.': 'Could not send report — please check your internet connection.',

        // Username prompt
        'اكتب اسمك أو لقبك للظهور في لوحة المتصدرين:': 'Enter your name or nickname for the leaderboard:',
        'اكتب اسمك أو لقبك للظهور في لوحة المتصدرين الموحّدة:': 'Enter your name or nickname for the unified leaderboard:'
    };

    // Build dual lookup map (both raw and symbol-stripped)
    const EXACT_MAP = Object.create(null);
    Object.keys(EXACT_RAW).forEach(k => {
        EXACT_MAP[k] = EXACT_RAW[k];
        const stripped = stripOuterSymbols(k);
        if (stripped && !EXACT_MAP[stripped]) EXACT_MAP[stripped] = EXACT_RAW[k];
    });

    // 2. Dynamic pattern translators (matched against symbol-stripped core text so SVG-split emojis never break them!)
    const PATTERNS = [
        [/^SM-2 تكرار متباعد • (\d+) بطاقة(?: • (\d+) (مادة|مواد|وحدة|وحدات|فصل|فصول))?$/, (_, a, b, u) => {
            if (!b) return `SM-2 Spaced Rep • ${a} Cards`;
            const unit = (u === 'وحدة' || u === 'وحدات') ? (b === '1' ? 'Unit' : 'Units')
                : (u === 'فصل' || u === 'فصول') ? (b === '1' ? 'Chapter' : 'Chapters')
                : (b === '1' ? 'Subject' : 'Subjects');
            return `SM-2 Spaced Rep • ${a} Cards • ${b} ${unit}`;
        }],
        [/^(\d+) بطاقة • (\d+) (?:مادة|مواد)$/, (_, a, b) => `${a} Cards • ${b} Subjects`],
        [/^(\d+) بطاقة • (\d+) (?:وحدة|وحدات)$/, (_, a, b) => `${a} Cards • ${b} Units`],
        [/^(\d+) بطاقة • (\d+) (?:فصل|فصول)$/, (_, a, b) => `${a} Cards • ${b} Chapters`],
        [/^(\d+) (?:سؤال|محطة) • (\d+) تجميعات • (\d+) تدريبات$/, (_, a, b, c) => `${a} Qs • ${b} Exams • ${c} Practice`],
        [/^(\d+) (?:مادة|مواد)$/, (_, n) => `${n} Subjects`],
        [/^(\d+) (?:وحدة|وحدات)$/, (_, n) => `${n} Units`],
        [/^(\d+) (?:فصل|فصول)$/, (_, n) => `${n} Chapters`],
        [/^(\d+) (?:محاضرة|محاضرات)$/, (_, n) => `${n} ${n === '1' ? 'Lecture' : 'Lectures'}`],
        [/^(\d+) (?:درس|دروس)$/, (_, n) => `${n} ${n === '1' ? 'Lesson' : 'Lessons'}`],
        [/^(\d+) (?:لاب|لابات|معمل|معامل)$/, (_, n) => `${n} ${n === '1' ? 'Lab' : 'Labs'}`],
        [/^(\d+) بطاقة$/, (_, n) => `${n} Cards`],
        [/^(\d+) سؤال$/, (_, n) => `${n} Qs`],
        [/^(\d+) محطة$/, (_, n) => `${n} Stations`],
        [/^(\d+)\/(\d+) بطاقة$/, (_, a, b) => `${a}/${b} cards`],
        [/^(\d+)\/(\d+) سؤال$/, (_, a, b) => `${a}/${b} Qs`],
        [/^(\d+)\/(\d+) محطة$/, (_, a, b) => `${a}/${b} stations`],
        [/^مستحق: (\d+)$/, (_, n) => `Due: ${n}`],
        [/^مستحق (\d+)$/, (_, n) => `Due ${n}`],
        [/^مستحقة \(تكرار (\d+)\)$/, (_, n) => `Due (Rep ${n})`],
        [/^بعد (.+)$/, (_, x) => `In ${translateCore(x)}`],
        [/^(\d+) أيام$/, (_, n) => `${n} days`],
        [/^(\d+) يوماً$/, (_, n) => `${n} days`],
        [/^(\d+(?:\.\d+)?) شهر$/, (_, n) => `${n} mo`],
        [/^ابدأ \((\d+)\)$/, (_, n) => `Start (${n})`],
        [/^كل (?:المادة|الوحدة|الفصل) \((\d+)\)$/, (_, n) => `All (${n})`],
        [/^فلاش كارد (?:المادة|الوحدة|الفصل)$/, () => `Flashcards`],
        [/^الكل \((\d+)\)$/, (_, n) => `All (${n})`],
        [/^التجميعات \((\d+)\)$/, (_, n) => `Compilations (${n})`],
        [/^التدريبات \((\d+)\)$/, (_, n) => `Practice (${n})`],
        [/^تجميعات: (\d+)$/, (_, n) => `Exams: ${n}`],
        [/^تدريبات: (\d+)$/, (_, n) => `Practice: ${n}`],
        [/^تجميعات (\d+)$/, (_, n) => `Exams ${n}`],
        [/^تدريبات (\d+)$/, (_, n) => `Practice ${n}`],
        [/^ابدأ المستحق اليوم \((\d+)\)$/, (_, n) => `Start Due Today (${n})`],
        [/^(?:محاضرات المادة|دروس الوحدة|محاضرات الفصل) \((\d+)\):$/, (_, n) => `Lessons & Lectures (${n}):`],
        [/^(\d+) بطاقة • أتقنت (\d+)(?: • ⏰? ?مستحق: (\d+))?$/, (_, a, b, c) => c ? `${a} cards • Mastered ${b} • Due: ${c}` : `${a} cards • Mastered ${b}`],
        [/^((?:\d{2}\.\s*)?)0\s*·\s*(?:🔥\s*)?تجميعات الاختبارات \(فاينال \+ ميد \+ بلاكبورد\)$/, (_, p) => `${p}0 · Official Exam Compilations (Final + Midterm + Blackboard)`],
        [/^((?:\d{2}\.\s*)?)(\d+)\s*·\s*(?:📚\s*)?بنك الشابتر(?: الشامل \(تدريبات\))?$/, (_, p, n) => `${p}${n} · Comprehensive Chapter Bank (Practice)`],
        [/^ملخص الذكاء الاصطناعي — ص (\d+) \(High-Yield\)$/, (_, p) => `AI Summary — Page ${p} (High-Yield)`],
        [/^ملخص الذكاء الاصطناعي — ص (\d+)$/, (_, p) => `AI Summary — Page ${p}`],
        [/^ملخص الثقافة الإسلامية — ص (\d+)$/, (_, p) => `Islamic Culture Summary — Page ${p}`],
        [/^كتاب 102 سلم — ص (\d+)$/, (_, p) => `Textbook (102 SALM) — Page ${p}`],
        [/^عرض السلايد المرجعي \((.+)\)$/, (_, x) => `View Reference Slide (${translateCore(x)})`],
        [/^الكل \($/, () => 'All ('],
        [/^تجميعات \($/, () => 'Exams ('],
        [/^تجميعات الاختبارات \($/, () => 'Exam Compilations ('],
        [/^كل التدريبات \($/, () => 'All Practice ('],
        [/^تدريبات \($/, () => 'Practice ('],
        [/^التدريبات \($/, () => 'Practice ('],
        [/^بنوك الشباتر فقط \($/, () => 'Chapter Banks Only ('],
        [/^اختيارات MCQ \($/, () => 'MCQ ('],
        [/^اختيار من متعدد \($/, () => 'MCQ ('],
        [/^صح وخطأ T\/F \($/, () => 'True / False ('],
        [/^صح وخطأ \($/, () => 'True / False ('],
        [/^حالات سريرية \($/, () => 'Clinical Cases ('],
        [/^توصيل Match \($/, () => 'Matching ('],
        [/^توصيل \($/, () => 'Matching ('],
        [/^ترتيب \($/, () => 'Ordering ('],
        [/^مصطلحات وتعريفات Word Bank \($/, () => 'Word Bank ('],
        [/^المفضلة \($/, () => 'Bookmarks ('],
        [/^أخطائي \($/, () => 'Mistakes ('],
        [/^أخطائي:$/, () => 'Mistakes:'],
        [/^ابحث في (.+)\.\.\.$/, (_, s) => `Search in ${EXACT_MAP[s] || s}...`],
        [/^أهلاً د\. (.+)$/, (_, n) => `Welcome Dr. ${n}`],
        [/^دفعة (\d+)$/, (_, y) => `Batch ${y}`],
        [/^(\d+) متتالية$/, (_, n) => `${n} Streak`],
        [/^(\d+) إجابات صحيحة متتالية • (.+)$/, (_, n) => `${n} Correct Streak!`],
        [/^(\d+)\/(\d+) لاب(?: \((\d+)%\))?$/, (_, a, b, p) => p !== undefined ? `${a}/${b} Labs (${p}%)` : `${a}/${b} Labs`],
        [/^(\d+)\/(\d+) محاضرة(?: \((\d+)%\))?$/, (_, a, b, p) => p !== undefined ? `${a}/${b} Lectures (${p}%)` : `${a}/${b} Lectures`],
        [/^المركز #(\d+)$/, (_, n) => `Rank #${n}`],
        [/^ابدأ لتتصدر$/, () => 'Start to Rank'],
        [/^رتبتك الحالية: (.+)$/, (_, t) => `Current Rank: ${EXACT_MAP[t] || t}`],
        [/^متبقي (\d+) (?:سؤال|محطة) للرتبة التالية$/, (_, n) => `${n} remaining for next rank`],
        [/^أنجزت مذاكرة (\d+) من (\d+)(?: (?:لاب|محاضرة))? \((\d+)%(?: من إجمالي المراجعات والأسئلة)?\)$/, (_, a, b, p) => `Completed ${a} of ${b} (${p}%)`],
        [/^نسبة الإتقان: (\d+)% \((\d+) من (\d+)\)$/, (_, p, a, b) => `Mastery: ${p}% (${a} of ${b})`],
        [/^أجبت بشكل صحيح على (\d+) من (\d+) \((\d+)%\)$/, (_, a, b, p) => `Answered ${a} of ${b} correctly (${p}%)`],
        [/^انتهت جلسة (.+)!$/, (_, s) => `${EXACT_MAP[s] || s} Session Complete!`],
        [/^تم تحديث جدول المراجعة المتباعدة \(SM-2\) تلقائياً — المستحق حالياً: (\d+) بطاقة$/, (_, n) => `SM-2 schedule updated automatically — Currently due: ${n} cards`],
        [/^راجع أخطاء هذه الجلسة \((\d+)\)$/, (_, n) => `Review Session Mistakes (${n})`],
        [/^العودة لـ (.+)$/, (_, s) => `Back to ${EXACT_MAP[s] || s}`],
        [/^مجدولة للمراجعة القادمة بعد: (.+)$/, (_, x) => `Scheduled for next review in: ${translateCore(x)}`],
        [/^تحقق من الإجابات \((\d+)\/(\d+)\)$/, (_, a, b) => `Check Answers (${a}/${b})`],
        [/^بنك المصطلحات — Word Bank \((\d+) مصطلحات لـ (\d+) تعريفات • (\d+)\/(\d+)\):$/, (_, a, b, c, d) => `Word Bank (${a} terms for ${b} definitions • ${c}/${d}):`],
        [/^اضغط على عنصر من العمود الأول ثم ما يطابقه من العمود الثاني \((\d+) \/ (\d+)\)$/, (_, a, b) => `Match an item from column 1 with its pair in column 2 (${a} / ${b})`],
        [/^ترتيبك المختار \((\d+) \/ (\d+)\):$/, (_, a, b) => `Your Selected Order (${a} / ${b}):`],
        [/^اضغط على الخطوات بالأسفل بالترتيب الصحيح من 1 إلى (\d+)\.\.\.$/, (_, n) => `Tap the steps below in the correct order from 1 to ${n}...`],
        [/^جلسة مخصصة \((\d+) (?:محاضرات|دروس) • (\d+) بطاقة\)$/, (_, a, b) => `Custom Deck (${a} lessons • ${b} cards)`],
        [/^مستحق للمراجعة اليوم \((\d+)\)$/, (_, n) => `Due Today (${n})`],
        [/^تجميعات (.+) \((\d+) (?:سؤال|محطة)\)$/, (_, s, n) => `${EXACT_MAP[s] || s} Exams (${n})`],
        [/^تدريبات (.+) \((\d+) (?:سؤال|محطة)\)$/, (_, s, n) => `${EXACT_MAP[s] || s} Practice (${n})`],
        [/^مراجعة أخطاء (.+) \((\d+)\)$/, (_, s, n) => `${EXACT_MAP[s] || s} Mistakes (${n})`],
        [/^مفضلة (.+) \((\d+)\)$/, (_, s, n) => `${EXACT_MAP[s] || s} Bookmarks (${n})`],
        [/^نتائج بحث: (.+) \((\d+)\)$/, (_, q, n) => `Search: ${q} (${n})`],
        [/^جميع بطاقات (.+) \((\d+)\)$/, (_, s, n) => `All ${EXACT_MAP[s] || s} Cards (${n})`],
        [/^تدريب مخصص \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `Custom Session (${n})`],
        [/^محاكي الـ OSPE الفعلي \((\d+) محطة • من 20 درجة\)$/, (_, n) => `OSPE Simulator (${n} Stations • Out of 20)`],
        [/^محاكي الاختبار النظري \((\d+) سؤال • من 20 درجة\)$/, (_, n) => `Theory Exam Simulator (${n} Qs • Out of 20)`],
        [/^تحدي الـ Blitz السريع \((\d+) سؤال في 60 ثانية\)$/, (_, n) => `60s Blitz Challenge (${n} Qs)`],
        [/^تصفير تقدّم (.+)$/, (_, s) => `Reset ${EXACT_MAP[s] || s} Progress`],
        [/^تم تصفير إحصائيات (.+) بنجاح$/, (_, s) => `${EXACT_MAP[s] || s} progress reset successfully`],
        [/^تم تحديث اسمك إلى: (.+)$/, (_, n) => `Name updated to: ${n}`],
        [/^يتصدر الدفعة حالياً (.+) بـ (\d+) (?:سؤال|محطة)! نافسه الآن(?: 💪)?$/, (_, n, c) => `${n} currently leads the batch with ${c} solved! Challenge them now`],
        [/^خطة وChecklist لابات F2 OSPE \((\d+) Labs\)$/, (_, n) => `F2 OSPE Lab Completion Checklist (${n} Labs)`],
        [/^خطة وChecklist محاضرات النظري \((\d+) Lectures\)$/, (_, n) => `Theory Lectures Checklist (${n} Lectures)`],
        [/^أخطائي \((\d+)\/2\)$/, (_, n) => `Mistakes (${n}/2)`],
        [/^السؤال #(\d+) • (.+)$/, (_, n, rest) => `Question #${n} • ${rest}`],
        [/^مشهد (\d+)$/, (_, n) => `Scene ${n}`],
        [/^كل المادة \((\d+)\)$/, (_, n) => `All Subject (${n})`],
        [/^كل التجميعات \((\d+)\)$/, (_, n) => `All Compilations (${n})`],
        [/^كل التدريبات \((\d+)\)$/, (_, n) => `All Practice (${n})`],
        [/^المحاكي \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `Simulator (${n})`],
        [/^تقرير \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `Report (${n})`],
        [/^1v1 ضد (.+)$/, (_, n) => `1v1 vs. ${n}`],
        [/^إعادة المواجهة 1v1 ضد (.+)$/, (_, n) => `Rematch 1v1 vs. ${n}`],
        [/^إعادة تحدي 1v1 \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `Rematch 1v1 (${n})`],
        [/^تحدي 1v1 \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `1v1 Challenge (${n})`],
        [/^تحدي صاحبي 1v1 \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `1v1 Friend Duel (${n})`],
        [/^تحدي 1v1 مخصص \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `Custom 1v1 Challenge (${n})`],
        [/^تحدي 1v1 المشترك \((\d+) (?:محطة|سؤال)\)$/, (_, n) => `Shared 1v1 Challenge (${n})`],
        [/^مواجهة 1v1 ضد (.+) \((\d+) (?:محطة|سؤال)\)$/, (_, n, c) => `1v1 Duel vs. ${n} (${c})`],
        [/^كفو يا بطل! هزمت (.+) في مواجهة 1v1!$/, (_, n) => `Well done! You beat ${n} in the 1v1 duel!`],
        [/^تفوّق عليك (.+) هذه المرة!$/, (_, n) => `${n} edged ahead this time!`],
        [/^تعادل تاريخي مع (.+)!$/, (_, n) => `Historic tie with ${n}!`],
        [/^سجّلت (\d+)\/(\d+) في (\d+:\d+) — أرسل التحدي لصاحبك الآن!$/, (_, a, b, t) => `You scored ${a}/${b} in ${t} — send the challenge now!`],
        [/^الهدف: أعلى من (\d+)\/(\d+) \(أو أسرع من (\d+:\d+)\)$/, (_, a, b, t) => `Target: beat ${a}/${b} (or faster than ${t})`],
        [/^تفوّقت عليه بفارق (\d+) (?:محطات|أسئلة) صحيحة \((\d+)\/(\d+) مقابل (\d+)\/(\d+)\)$/, (_, d, a, b, c, e) => `You won by ${d} correct (${a}/${b} vs. ${c}/${e})`],
        [/^تقدّم عليك بفارق (\d+) (?:محطات|أسئلة) \((\d+)\/(\d+) مقابل (\d+)\/(\d+)\) — جرب تردّها الآن!$/, (_, d, a, b, c, e) => `They led by ${d} (${a}/${b} vs. ${c}/${e}) — try a rematch!`],
        [/^تعادلتما في الدرجة \((\d+)\/(\d+)\) لكنك حسمتها بسرعة بفارق (\d+) ثانية$/, (_, a, b, s) => `Tied at ${a}/${b}, but you won by being ${s}s faster!`],
        [/^تعادلتما في الدرجة \((\d+)\/(\d+)\) لكنه كان أسرع منك بفارق (\d+) ثانية!$/, (_, a, b, s) => `Tied at ${a}/${b}, but they were ${s}s faster!`],
        [/^نفس الدرجة \((\d+)\/(\d+)\) ونفس الوقت بالثانية \((\d+:\d+)\)!$/, (_, a, b, t) => `Exact same score (${a}/${b}) and exact same time (${t})!`],
        [/^نسخة صالحة \((.+)\): (\d+) متقنة • (\d+) جدول SM-2 • (\d+) مفضلة • (\d+) أخطاء$/, (_, u, m, s, b, k) => `Valid Backup (${u}): ${m} mastered • ${s} SM-2 • ${b} bookmarks • ${k} mistakes`],
        [/^قائمة مفضلة (.+) فارغة حالياً\.$/, (_, s) => `${EXACT_MAP[s] || s} bookmarks list is empty.`],
        [/^لا توجد أخطاء مسجلة في (.+) حالياً — أحسنت!$/, (_, s) => `No recorded mistakes in ${EXACT_MAP[s] || s} — great job!`],
        [/^اكتب كلمة للبحث داخل (.+)\.$/, (_, s) => `Enter a keyword to search in ${EXACT_MAP[s] || s}.`],
        [/^هل تريد تصفير جميع إحصائيات وجدول المراجعة المتباعدة \(SM-2\) ومفضلة وأخطاء (.+)؟$/, (_, s) => `Reset all progress, SM-2 schedule, bookmarks & mistakes for ${EXACT_MAP[s] || s}?`],
        [/^صور السلايدات المرجعية لم تُرفع بعد في مجلد (.+) على GitHub\.$/, (_, d) => `Reference slide images have not been uploaded to ${d} yet.`],
        [/^لا توجد (?:محاضرات|لابات) مضافة حالياً — ستظهر تلقائياً فور إضافتها من الأدمن$/, () => 'No items added yet — they will appear automatically once published.'],
        [/^تم نسخ بيانات البلاغ كاملة! يمكنك لصقها مباشرة في (.+)\.$/, (_, h) => `Full report copied! You can paste it directly into ${h}.`],
        [/^تعذّر الإرسال المباشر — تم نسخ البلاغ تلقائياً لحافظتك لإرساله عبر (.+)\.$/, (_, h) => `Direct send failed — report copied automatically to send via ${h}.`],
        [/^قسم التدريبات العملية • (.+)$/, (_, s) => `Practical Drills • ${s}`],
        [/^قسم التدريبات النظرية • (.+)$/, (_, s) => `Theory Drills • ${s}`],
        [/^تم نسخ رابط تحدي 1v1 \((\d+) (?:محطة|سؤال)\) متضمّناً اسمك ودرجتك \((\d+)\/(\d+)\) ووقتك \((\d+:\d+)\)!([\s\S]*)$/, (_, c, a, b, t) => `1v1 challenge link (${c} Qs) copied with your name, score (${a}/${b}) & time (${t})! Send it to your friend now!`],
        [/^تم نسخ رابط تحدي 1v1 \((\d+) (?:محطة|سؤال)\)!.*$/, (_, c) => `1v1 challenge link (${c} Qs) copied! Finish a session to attach your score & time automatically.`],
        [/^(.+) \((\d+) بطاقة\)$/, (_, s, n) => `${EXACT_MAP[s] || s} (${n} Cards)`],
        [/^(.+) \(بالكامل\)$/, (_, s) => `${s} (Full)`],
        [/^(.+) • (.+) \(السؤال (\d+) من (\d+)\)$/, (_, s, l, a, b) => `${s} • ${l} (Q ${a} of ${b})`]
    ];

    function translateCore(core) {
        if (!core || RELIGIOUS_RE.test(core)) return core;
        if (Object.prototype.hasOwnProperty.call(EXACT_MAP, core)) {
            return EXACT_MAP[core];
        }
        for (let i = 0; i < PATTERNS.length; i++) {
            const [rx, fn] = PATTERNS[i];
            const m = core.match(rx);
            if (m) return fn(...m);
        }
        return core;
    }

    function translateInline(raw) {
        if (!raw || typeof raw !== 'string') return raw;
        const trimmed = raw.trim();
        if (!trimmed) return raw;
        // Never touch Quranic verses or Adhkar/Duas
        if (RELIGIOUS_RE.test(trimmed)) return raw;
        // Flip standalone directional arrow glyphs in English mode
        if (trimmed === '⬅' || trimmed === '⬅️') return raw.replace(trimmed, '→');
        if (trimmed === '➡️') return raw.replace(trimmed, '←');
        if (!AR_RE.test(trimmed)) return raw;

        // 1. Direct exact match on trimmed or whitespace-collapsed string
        const collapsed = trimmed.replace(/\s+/g, ' ');
        if (Object.prototype.hasOwnProperty.call(EXACT_MAP, trimmed)) {
            return raw.replace(trimmed, EXACT_MAP[trimmed]);
        }
        if (collapsed !== trimmed && Object.prototype.hasOwnProperty.call(EXACT_MAP, collapsed)) {
            return raw.replace(trimmed, EXACT_MAP[collapsed]);
        }

        // 2. Preserve leading/trailing symbols/emojis and translate the core text
        const leadMatch = collapsed.match(LEAD_SYM_RE);
        const lead = leadMatch ? leadMatch[0] : '';
        const rest = collapsed.slice(lead.length);
        const trailMatch = rest.match(TRAIL_SYM_RE);
        const trail = trailMatch ? trailMatch[0] : '';
        const core = rest.slice(0, rest.length - trail.length).trim();

        if (!core || RELIGIOUS_RE.test(core)) return raw;
        const translatedCore = translateCore(core);
        if (translatedCore !== core) {
            // Keep any non-arrow emoji prefix/suffix, flip arrows cleanly
            const cleanLead = lead.replace(/➡️/g, '←').replace(/⬅️?/g, '→');
            const cleanTrail = trail.replace(/➡️/g, '←').replace(/⬅️?/g, '→');
            return raw.replace(trimmed, `${cleanLead}${translatedCore}${cleanTrail}`);
        }

        // 3. No destructive partial word replacement — return untouched if unknown
        return raw;
    }

    const PROTECTED_IDS = new Set([
        'top-username-text', 'bento-welcome-name', 'sb-current-user', 'anki-sb-current-user',
        'med26-lang-toggle-label', 'med26-lang-toggle-btn', 'med26-footer-verse'
    ]);

    function isNodeProtected(node) {
        let el = node.nodeType === 1 ? node : node.parentElement;
        const isIslamic = document.body && document.body.dataset.track === 'islamic2';
        while (el && el !== document.body && el !== document.documentElement) {
            const tag = el.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA') return true;
            if (el.id && PROTECTED_IDS.has(el.id)) return true;
            if (el.classList && (el.classList.contains('live-dhikr-text') || el.classList.contains('med26-footer-verse'))) return true;
            if (el.hasAttribute && el.hasAttribute('data-no-i18n')) return true;
            if (isIslamic && (el.id === 'mq-q-text' || el.id === 'mq-mcq-box' || el.id === 'mq-ans-content' || el.id === 'mq-why-content' || el.id === 'mq-match-box' || el.id === 'mq-order-box')) {
                return true;
            }
            el = el.parentElement;
        }
        return false;
    }

    function applyToSubtree(root, lang) {
        if (!root) return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        let n;
        while ((n = walker.nextNode())) {
            if (!n.nodeValue || !n.nodeValue.trim()) continue;
            if (isNodeProtected(n)) continue;
            if (lang === 'en') {
                const cur = n.nodeValue;
                if (RELIGIOUS_RE.test(cur)) continue;
                if (AR_RE.test(cur) || cur.trim() === '⬅' || cur.trim() === '⬅️' || cur.trim() === '➡️') {
                    if (n._med26Ar === undefined || AR_RE.test(cur)) n._med26Ar = cur;
                    const tr = translateInline(n._med26Ar);
                    if (tr !== cur) n.nodeValue = tr;
                }
            } else {
                if (n._med26Ar !== undefined && n.nodeValue !== n._med26Ar) {
                    n.nodeValue = n._med26Ar;
                }
            }
        }

        // Attributes: placeholder, title
        const els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title]') : [];
        els.forEach(el => {
            if (isNodeProtected(el)) return;
            ['placeholder', 'title'].forEach(attr => {
                const val = el.getAttribute(attr);
                if (!val || RELIGIOUS_RE.test(val)) return;
                const key = `med26Ar_${attr}`;
                if (lang === 'en') {
                    if (AR_RE.test(val)) {
                        el.dataset[key] = val;
                        const tr = translateInline(val);
                        if (tr !== val) el.setAttribute(attr, tr);
                    }
                } else if (el.dataset[key]) {
                    el.setAttribute(attr, el.dataset[key]);
                }
            });
        });

        // Flip dir="rtl" containers cleanly in English mode (except Islamic Culture 2 card content & Dhikr/Quran elements)
        const isIslamic = document.body && document.body.dataset.track === 'islamic2';
        if (root.querySelectorAll) {
            root.querySelectorAll('[dir="rtl"], [data-med26-orig-dir="rtl"]').forEach(el => {
                if (isIslamic && (el.id === 'mq-mcq-box' || el.id === 'mq-match-box' || el.id === 'mq-order-box' || el.closest('#mq-card'))) return;
                if (el.classList.contains('live-dhikr-text') || el.classList.contains('med26-footer-verse')) return;
                if (lang === 'en') {
                    if (el.getAttribute('dir') === 'rtl') {
                        el.dataset.med26OrigDir = 'rtl';
                        el.setAttribute('dir', 'ltr');
                    }
                } else if (el.dataset.med26OrigDir === 'rtl') {
                    el.setAttribute('dir', 'rtl');
                }
            });
        }
    }

    function updateLangButtonUI() {
        const lbl = document.getElementById('med26-lang-toggle-label');
        if (lbl) lbl.textContent = currentLang === 'en' ? 'العربية' : 'English';
        const btn = document.getElementById('med26-lang-toggle-btn');
        if (btn) btn.title = currentLang === 'en' ? 'التبديل إلى اللغة العربية' : 'Switch the entire site to English';
    }

    function injectLtrStylesheet() {
        if (document.getElementById('med26-i18n-ltr-css')) return;
        const st = document.createElement('style');
        st.id = 'med26-i18n-ltr-css';
        st.textContent = `
            html[lang="en"] { direction: ltr; }
            html[lang="en"] body { direction: ltr; font-family: 'Cairo', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
            html[lang="en"] .text-right { text-align: left !important; }
            html[lang="en"] .sm\\:text-right { text-align: left !important; }
            html[lang="en"] #portal-scroll-progress,
            html[lang="en"] #med26-scroll-progress { transform-origin: left center !important; }
            html[lang="en"] .med26-editorial-list,
            html[lang="en"] .comp-editorial-list { padding-right: 0 !important; padding-left: 22px !important; }
            html[lang="en"] .med26-editorial-track,
            html[lang="en"] .med26-editorial-indicator,
            html[lang="en"] .comp-editorial-track,
            html[lang="en"] .comp-editorial-indicator { right: auto !important; left: 0 !important; }
            html[lang="en"] .med26-editorial-row,
            html[lang="en"] .comp-editorial-row { text-align: left !important; }
            html[lang="en"] .med26-editorial-row:hover,
            html[lang="en"] .med26-editorial-row.is-active,
            html[lang="en"] .comp-editorial-row:hover,
            html[lang="en"] .comp-editorial-row.is-active { transform: translate3d(6px, 0, 0) !important; }
            html[lang="en"] .comp-lec-pathway { padding-right: 4px !important; padding-left: 38px !important; }
            html[lang="en"] .comp-lec-rail { right: auto !important; left: 14px !important; }
            html[lang="en"] .comp-lec-node { right: auto !important; left: -36px !important; }
            html[lang="en"] .comp-lec-head { text-align: left !important; }
            html[lang="en"] .comp-lec-item:hover,
            html[lang="en"] .comp-lec-item.is-open { transform: translate3d(4px, 0, 0) !important; }
            html[lang="en"] #my-tools-menu,
            html[lang="en"] #mob-tools-menu { left: auto !important; right: 0 !important; text-align: left !important; }
            html[lang="en"] .med26-rank-badge .rank-tier-tag { padding-right: 0 !important; padding-left: 5px !important; border-right: none !important; border-left: 1px solid currentColor !important; }
            html[lang="en"] .med26-cl-row td:first-child { border-right: none; border-left: 1px solid rgba(255,255,255,0.06); border-radius: 14px 0 0 14px; }
            html[lang="en"] .med26-cl-row td:last-child { border-left: none; border-right: 1px solid rgba(255,255,255,0.06); border-radius: 0 14px 14px 0; }
            /* Keep Quranic verses and Adhkar cleanly RTL in Arabic even in English mode */
            html[lang="en"] .live-dhikr-text,
            html[lang="en"] .med26-footer-verse { direction: rtl !important; unicode-bidi: isolate !important; }
            /* Flip directional arrow icons inside Prev/Next buttons in LTR */
            html[lang="en"] #station-card-nav-btns .med26-ico svg,
            html[lang="en"] #mq-card-nav-btns .med26-ico svg,
            html[lang="en"] #mobile-trainer-sticky-bar .med26-ico svg,
            html[lang="en"] #mq-sticky-bar .med26-ico svg,
            html[lang="en"] .med26-editorial-arrow .med26-ico svg { transform: scaleX(-1); }
            html[lang="en"] body[data-track="islamic2"] #mq-q-text,
            html[lang="en"] body[data-track="islamic2"] #mq-mcq-box,
            html[lang="en"] body[data-track="islamic2"] #mq-ans-content,
            html[lang="en"] body[data-track="islamic2"] #mq-why-content { direction: rtl !important; text-align: right !important; }
            @media (max-width: 1023px) {
                html[lang="en"] .med26-editorial-list,
                html[lang="en"] .comp-editorial-list { padding-left: 16px !important; padding-right: 0 !important; }
                html[lang="en"] .med26-editorial-row:hover,
                html[lang="en"] .med26-editorial-row.is-active,
                html[lang="en"] .comp-editorial-row:hover,
                html[lang="en"] .comp-editorial-row.is-active { transform: translate3d(2px, 0, 0) !important; }
            }
        `;
        document.head.appendChild(st);
    }

    function applyLanguage(lang) {
        currentLang = (lang === 'en') ? 'en' : 'ar';
        localStorage.setItem(LANG_KEY, currentLang);
        injectLtrStylesheet();
        document.documentElement.lang = currentLang;
        document.documentElement.dir = currentLang === 'en' ? 'ltr' : 'rtl';
        document.documentElement.dataset.lang = currentLang;
        if (document.body) document.body.classList.toggle('med26-lang-en', currentLang === 'en');

        if (!document._med26ArTitle && AR_RE.test(document.title || '')) {
            document._med26ArTitle = document.title;
        }
        if (currentLang === 'en' && document._med26ArTitle) {
            document.title = translateInline(document._med26ArTitle);
        } else if (currentLang === 'ar' && document._med26ArTitle) {
            document.title = document._med26ArTitle;
        }

        updateLangButtonUI();
        if (!document.body) return;
        isApplying = true;
        try {
            applyToSubtree(document.body, currentLang);
        } finally {
            isApplying = false;
        }
        requestAnimationFrame(() => {
            if (typeof window.setPortalPreviewTrack === 'function' && window.activePortalTrackKey) {
                try { window.setPortalPreviewTrack(window.activePortalTrackKey); } catch (e) {}
            }
            if (typeof window.updateAnkiIndicatorPos === 'function') {
                try { window.updateAnkiIndicatorPos(); } catch (e) {}
            }
        });
    }

    function toggleMed26Lang() {
        applyLanguage(currentLang === 'en' ? 'ar' : 'en');
    }

    function wrapToastAndConfirm() {
        if (typeof window.med26Toast === 'function' && !window.med26Toast._i18nWrapped) {
            const origToast = window.med26Toast;
            window.med26Toast = function (msg, tone, dur) {
                return origToast(currentLang === 'en' ? translateInline(String(msg || '')) : msg, tone, dur);
            };
            window.med26Toast._i18nWrapped = true;
        }
        if (typeof window.med26Confirm === 'function' && !window.med26Confirm._i18nWrapped) {
            const origConfirm = window.med26Confirm;
            window.med26Confirm = function (msg, opts = {}) {
                if (currentLang === 'en') {
                    const o = Object.assign({}, opts);
                    if (o.title) o.title = translateInline(o.title);
                    if (o.confirmText) o.confirmText = translateInline(o.confirmText);
                    if (o.cancelText) o.cancelText = translateInline(o.cancelText);
                    return origConfirm(translateInline(String(msg || '')), o);
                }
                return origConfirm(msg, opts);
            };
            window.med26Confirm._i18nWrapped = true;
        }
        if (typeof window.prompt === 'function' && !window.prompt._i18nWrapped) {
            const origPrompt = window.prompt.bind(window);
            const wrappedPrompt = function (msg, defVal) {
                return origPrompt(currentLang === 'en' ? translateInline(String(msg || '')) : msg, defVal);
            };
            wrappedPrompt._i18nWrapped = true;
            window.prompt = wrappedPrompt;
        }
    }

    function startObserver() {
        if (observer || !document.body || typeof MutationObserver === 'undefined') return;
        observer = new MutationObserver(() => {
            if (isApplying || currentLang !== 'en') return;
            if (pendingRaf) return;
            pendingRaf = requestAnimationFrame(() => {
                pendingRaf = null;
                if (isApplying || currentLang !== 'en') return;
                isApplying = true;
                try {
                    applyToSubtree(document.body, 'en');
                    updateLangButtonUI();
                } finally {
                    isApplying = false;
                }
            });
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    window.getMed26Lang = () => currentLang;
    window.setMed26Lang = applyLanguage;
    window.toggleMed26Lang = toggleMed26Lang;
    window.med26TranslateText = (s) => (currentLang === 'en' ? translateInline(s) : s);

    injectLtrStylesheet();
    if (currentLang === 'en') {
        document.documentElement.lang = 'en';
        document.documentElement.dir = 'ltr';
        document.documentElement.dataset.lang = 'en';
    }

    const onReady = () => {
        wrapToastAndConfirm();
        applyLanguage(currentLang);
        startObserver();
        // Re-apply after med26-tools.js icons & Firebase sync settle
        [180, 650, 1500].forEach(ms => {
            setTimeout(() => {
                wrapToastAndConfirm();
                if (currentLang === 'en') applyLanguage('en');
                else updateLangButtonUI();
            }, ms);
        });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', onReady);
    } else {
        onReady();
    }
})();
