/* ================= MED26 Unified Core Engine (core.js) ================= */
var FIREBASE_BASE_URL = 'https://med26-f2-ospe-default-rtdb.firebaseio.com';
var FIXED_EXAM_DATE = '2026-12-27T08:00:00';
var globalLivePlayers = [];
var globalLogoDataUrl = 'logo.png';

var currentList = typeof questionsDB !== 'undefined' ? [...questionsDB] : [];
var currentIndex = 0;
var showingFullSlide = false;
var timerInterval = null;
var timeLeft = 90;
var activeTimerSeconds = 0;
var isExamSimulator = false;
var isBlitzMode = false;
var currentStationAnswered = false;
var sessionResults = {};
var sessionStartTime = Date.now();
var currentStreak = 0;
var maxSessionStreak = 0;
var currentAtlasFilter = 'ALL';
var currentSpotStation = null;

// متغيرات وضع تحدي 1v1 (0 بايت على Firebase)
var activeVsOpponent = null;
var is1v1CreatorMode = false;
var lastFinishedSessionSummary = null;

var loupeActive = false;
var currentRotation = 0;
var enhanceLevel = 0;

var masteredIds = JSON.parse(localStorage.getItem('med26_f2_mastered') || '[]');
var mistakeIds = JSON.parse(localStorage.getItem('med26_f2_mistakes') || '[]');
var bookmarkIds = JSON.parse(localStorage.getItem('med26_f2_bookmarks') || '[]');
var personalNotes = JSON.parse(localStorage.getItem('med26_f2_notes') || '{}');

// ================= محرك تشفير وفك تشفير روابط تحدي 1v1 (يدعم الأسماء العربية) =================
function formatSecMMSS(sec) {
    const s = Math.max(0, parseInt(sec, 10) || 0);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function encodeVsPayload(obj) {
    try {
        const json = JSON.stringify(obj);
        const bytes = new TextEncoder().encode(json);
        let bin = '';
        bytes.forEach(b => { bin += String.fromCharCode(b); });
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return ''; }
}

function decodeVsPayload(str) {
    try {
        if (!str) return null;
        let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const obj = JSON.parse(new TextDecoder().decode(bytes));
        if (obj && typeof obj.n === 'string' && typeof obj.s === 'number') return obj;
    } catch (e) {}
    return null;
}

// ================= محرك بنك الأخطاء والمراجعة المتباعدة الذكية (التثبيت المزدوج 2×) =================
var smartMistakesMap = {};
var smartMistakeToastTimer = null;
(function initSmartMistakesStore() {
    try {
        const raw = JSON.parse(localStorage.getItem('med26_smart_mistakes_v1') || '{}');
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) smartMistakesMap = raw;
    } catch (e) { smartMistakesMap = {}; }
    if (Array.isArray(mistakeIds)) {
        mistakeIds.forEach(id => {
            const k = String(id);
            if (!smartMistakesMap[k]) smartMistakesMap[k] = { streak: 0, misses: 1, lastSeen: Date.now() };
        });
    }
    mistakeIds = Object.keys(smartMistakesMap).map(Number).filter(n => !isNaN(n));
    localStorage.setItem('med26_smart_mistakes_v1', JSON.stringify(smartMistakesMap));
    localStorage.setItem('med26_f2_mistakes', JSON.stringify(mistakeIds));
})();

function syncSmartMistakesStorage() {
    mistakeIds = Object.keys(smartMistakesMap).map(Number).filter(n => !isNaN(n));
    localStorage.setItem('med26_smart_mistakes_v1', JSON.stringify(smartMistakesMap));
    localStorage.setItem('med26_f2_mistakes', JSON.stringify(mistakeIds));
}

function getTrackMistakeQuestions() {
    const curTrack = document.body.dataset.track === 'theory' ? 'theory' : 'practical';
    const db = typeof questionsDB !== 'undefined' ? questionsDB : [];
    return db
        .filter(q => smartMistakesMap[String(q.id)] && (q.track || 'practical') === curTrack)
        .sort((a, b) => (smartMistakesMap[String(a.id)]?.streak || 0) - (smartMistakesMap[String(b.id)]?.streak || 0));
}

function hideSmartMistakeToast() {
    clearTimeout(smartMistakeToastTimer);
    document.getElementById('smart-mistake-toast')?.classList.add('hidden');
}

function dismissSmartMistakeToastForever() {
    localStorage.setItem('med26_hide_mistake_toasts', '1');
    hideSmartMistakeToast();
    updateMistakeToastMenuLabel();
}

function toggleMistakeToastsPref() {
    if (localStorage.getItem('med26_hide_mistake_toasts') === '1') {
        localStorage.removeItem('med26_hide_mistake_toasts');
        updateMistakeToastMenuLabel();
        showSmartMistakeToast('🔔 تم تفعيل إشعارات الأخطاء المنبثقة مجدداً', 'emerald', true);
    } else {
        dismissSmartMistakeToastForever();
    }
}

function updateMistakeToastMenuLabel() {
    const muted = localStorage.getItem('med26_hide_mistake_toasts') === '1';
    const txt = muted ? '🔔 إعادة تفعيل إشعارات الأخطاء' : '🔕 إيقاف إشعارات الأخطاء نهائياً';
    ['toggle-mistake-toasts-label', 'mob-toggle-mistake-toasts-label'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerText = txt;
    });
}

function showSmartMistakeToast(msg, tone = 'rose', forceShow = false) {
    if (!forceShow && localStorage.getItem('med26_hide_mistake_toasts') === '1') return;
    const el = document.getElementById('smart-mistake-toast');
    if (!el) return;
    const styles = {
        emerald: 'bg-emerald-950/95 border-emerald-400/80 text-emerald-100',
        amber: 'bg-amber-950/95 border-amber-400/80 text-amber-100',
        rose: 'bg-slate-950/95 border-rose-400/80 text-rose-100'
    };
    el.className = `px-3.5 py-2 rounded-2xl text-xs font-extrabold border flex items-center gap-2.5 ${styles[tone] || styles.rose}`;
    el.innerHTML = `
        <span class="leading-snug">${msg}</span>
        <button type="button" onclick="dismissSmartMistakeToastForever()" class="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-black whitespace-nowrap shrink-0">إيقاف نهائياً</button>
        <button type="button" onclick="hideSmartMistakeToast()" class="w-5 h-5 rounded-full bg-white/10 hover:bg-white/25 text-[10px] font-black flex items-center justify-center shrink-0">✕</button>
    `;
    el.classList.remove('hidden');
    clearTimeout(smartMistakeToastTimer);
    smartMistakeToastTimer = setTimeout(hideSmartMistakeToast, 3200);
}

function updateStationMistakeBadge(qId) {
    const banner = document.getElementById('station-mistake-banner');
    if (!banner) return;
    const rec = smartMistakesMap[String(qId)];
    if (!rec) { banner.classList.add('hidden'); return; }
    const st = rec.streak || 0;
    banner.className = st >= 1
        ? 'px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-extrabold border bg-amber-500/20 border-amber-400/60 text-amber-200'
        : 'px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-extrabold border bg-rose-500/20 border-rose-400/60 text-rose-200';
    banner.innerText = `🎯 أخطائي (${st}/2)`;
    banner.classList.remove('hidden');
}

// ================= إصلاح لون الشريط العلوي للنظري + توهّج بطاقات المواد بلون كل مادة =================
function hexToRgbaGlow(hex, alpha = 0.36) {
    if (!hex || typeof hex !== 'string') return '';
    const m = hex.trim().match(/^#?([0-9a-fA-F]{6})$/);
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function fixTheorySubjectCardTopBorders() {
    const grid = document.querySelector('#view-home > .grid.grid-cols-1.md\\:grid-cols-2');
    if (!grid) return;

    const isTheory = document.body.dataset.track === 'theory';
    let subjects = Array.isArray(window.MED26_ALL_SUBJECTS) ? window.MED26_ALL_SUBJECTS : [];
    if (!subjects.length) {
        try { subjects = JSON.parse(localStorage.getItem('med26_subjects_config') || '[]'); } catch (e) {}
    }

    Array.from(grid.children).forEach(card => {
        if (!card || card.nodeType !== 1) return;
        let col = '';

        const titleEl = card.querySelector('h3, h4');
        const cardTitle = (titleEl?.innerText || '').trim().toLowerCase();
        if (cardTitle && subjects.length) {
            const match = subjects.find(s => (s.track || 'practical') === (isTheory ? 'theory' : 'practical') && String(s.name || '').trim().toLowerCase() === cardTitle)
                || subjects.find(s => String(s.name || '').trim().toLowerCase() === cardTitle);
            if (match?.color) col = match.color;
        }

        if (!col) {
            const styled = card.querySelector('[style*="background-color"], [style*="background:"], [style*="color:"]');
            if (styled) {
                const raw = styled.getAttribute('style') || '';
                const hexM = raw.match(/#[0-9a-fA-F]{6}\b/);
                if (hexM) col = hexM[0];
            }
        }
        if (!col && card.style.borderTopColor) col = card.style.borderTopColor;
        if (!col) return;

        card.style.setProperty('--card-glow', hexToRgbaGlow(col, 0.38));

        if (isTheory) {
            card.style.setProperty('border-top', `3px solid ${col}`, 'important');
            Array.from(card.children).forEach(ch => {
                if (ch.offsetHeight > 0 && ch.offsetHeight <= 6) {
                    ch.style.setProperty('background', col, 'important');
                }
            });
        }
    });
}

(function watchSubjectCardsStyle() {
    let rafId = null;
    const scheduleFix = () => {
        if (rafId) return;
        rafId = requestAnimationFrame(() => { rafId = null; fixTheorySubjectCardTopBorders(); });
    };
    window.addEventListener('DOMContentLoaded', () => {
        fixTheorySubjectCardTopBorders();
        const home = document.getElementById('view-home');
        if (home) new MutationObserver(scheduleFix).observe(home, { childList: true, subtree: true });
    });
})();

var PAGE_TITLES_MAP = {
    home: 'الرئيسية | منصة OSPE التفاعلية MED26',
    atlas: 'الأطلس البصري ومفاتيح البصم | MED26 OSPE',
    custom: 'إعداد التدريب المخصص | MED26 OSPE',
    scoreboard: 'لوحة المتصدرين Score Board | MED26 OSPE',
    trainer: 'جلسة التدريب والاختبار | MED26 OSPE',
    report: 'تقرير النتيجة ونقاط الضعف | MED26 OSPE',
    'no-practice': 'قسم التدريبات العملية | MED26 OSPE',
    checklist: 'جدول ختم اللابات Checklist | MED26 OSPE',
    anki: 'قسم بطاقات أنكي التفاعلية (MedQuest) | MED26',
    'anki-player': 'جلسة بطاقات أنكي التفاعلية | MED26'
};
var MULTI_PAGE_FILES = { home: 'index.html', atlas: 'atlas.html', custom: 'custom.html', scoreboard: 'scoreboard.html' };

var MED26_ADHKAR_LIST = [
    // آيات قرآنية في الذكر والطمأنينة والصبر وطلب العلم
    "📖 ﴿وَاذْكُر رَّبَّكَ كَثِيرًا وَسَبِّحْ بِالْعَشِيِّ وَالْإِبْكَارِ﴾",
    "📖 ﴿رَّبُّ السَّمَاوَاتِ وَالْأَرْضِ وَمَا بَيْنَهُمَا فَاعْبُدْهُ وَاصْطَبِرْ لِعِبَادَتِهِ ۚ هَلْ تَعْلَمُ لَهُ سَمِيًّا﴾",
    "📖 ﴿وَاذْكُرِ اسْمَ رَبِّكَ وَتَبَتَّلْ إِلَيْهِ تَبْتِيلًا﴾",
    "📖 ﴿وَقُل رَّبِّ زِدْنِي عِلْمًا﴾",
    "📖 ﴿رَبِّ اشْرَحْ لِي صَدْرِي ۝ وَيَسِّرْ لِي أَمْرِي﴾",
    "📖 ﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾",
    "📖 ﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾",
    "📖 ﴿وَاذْكُر رَّبَّكَ إِذَا نَسِيتَ وَقُلْ عَسَىٰ أَن يَهْدِيَنِ رَبِّي لِأَقْرَبَ مِنْ هَٰذَا رَشَدًا﴾",
    "📖 ﴿وَسَبِّحْ بِحَمْدِ رَبِّكَ قَبْلَ طُلُوعِ الشَّمْسِ وَقَبْلَ غُرُوبِهَا﴾",
    "📖 ﴿وَمِنَ اللَّيْلِ فَسَبِّحْهُ وَإِدْبَارَ النُّجُومِ﴾",
    "📖 ﴿إِنَّ مَعَ الْعُسْرِ يُسْرًا﴾",
    "📖 ﴿سَيَجْعَلُ اللَّهُ بَعْدَ عُسْرٍ يُسْرًا﴾",
    "📖 ﴿وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ﴾",
    "📖 ﴿وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا ۝ وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ﴾",
    "📖 ﴿وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ عَلَيْهِ تَوَكَّلْتُ وَإِلَيْهِ أُنِيبُ﴾",
    "📖 ﴿وَتَوَكَّلْ عَلَى الْحَيِّ الَّذِي لَا يَمُوتُ وَسَبِّحْ بِحَمْدِهِ﴾",
    "📖 ﴿إِنَّ اللَّهَ لَا يُضِيعُ أَجْرَ مَنْ أَحْسَنَ عَمَلًا﴾",
    "📖 ﴿وَأَن لَّيْسَ لِلْإِنسَانِ إِلَّا مَا سَعَىٰ ۝ وَأَنَّ سَعْيَهُ سَوْفَ يُرَىٰ﴾",
    "📖 ﴿يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ﴾",
    "📖 ﴿لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا﴾",
    "📖 ﴿لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ﴾",
    "📖 ﴿وَاصْبِرْ فَإِنَّ اللَّهَ لَا يُضِيعُ أَجْرَ الْمُحْسِنِينَ﴾",
    "📖 ﴿فَاصْبِرْ إِنَّ وَعْدَ اللَّهِ حَقٌّ وَاسْتَغْفِرْ لِذَنبِكَ﴾",
    "📖 ﴿إِنَّ اللَّهَ مَعَ الصَّابِرِينَ﴾",
    "📖 ﴿وَقَالَ رَبُّكُمُ ادْعُونِي أَسْتَجِبْ لَكُمْ﴾",
    "📖 ﴿إِنَّ رَبِّي قَرِيبٌ مُّجِيبٌ﴾",
    "📖 ﴿وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ﴾",
    "📖 ﴿وَالذَّاكِرِينَ اللَّهَ كَثِيرًا وَالذَّاكِرَاتِ أَعَدَّ اللَّهُ لَهُم مَّغْفِرَةً وَأَجْرًا عَظِيمًا﴾",
    "📖 ﴿فَسَبِّحْ بِحَمْدِ رَبِّكَ وَكُن مِّنَ السَّاجِدِينَ﴾",
    "📖 ﴿إِن يَنصُرْكُمُ اللَّهُ فَلَا غَالِبَ لَكُمْ﴾",

    // أذكار وأدعية المذاكرة والاختبارات والسكينة
    "🌿 سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
    "✨ اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
    "🤲 اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا",
    "💎 لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ",
    "🕋 لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ",
    "🌱 أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَهَ إِلَّا هُوَ الْحَيَّ الْقَيُّومَ وَأَتُوبُ إِلَيْهِ",
    "👑 حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
    "💡 اللَّهُمَّ انْفَعْنِي بِمَا عَلَّمْتَنِي، وَعَلِّمْنِي مَا يَنْفَعُنِي، وَزِدْنِي عِلْمًا",
    "🌟 سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ",
    "🤍 يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ",
    "🌙 لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
    "🤲 اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا",
    "🌿 سُبْحَانَ اللَّهِ وَبِحَمْدِهِ عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ",
    "✨ اللَّهُمَّ بَارِكْ لِي فِي وَقْتِي وَجُهْدِي وَارْزُقْنِي التَّوْفِيقَ وَالسَّدَادَ",
    "🤲 اللَّهُمَّ إِنِّي أَسْتَوْدِعُكَ مَا قَرَأْتُ وَمَا حَفِظْتُ وَمَا تَعَلَّمْتُ فَرُدَّهُ عِنْدَ حَاجَتِي إِلَيْهِ",
    "💎 اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ",
    "🤍 رَبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ وَاجْعَل لِّي مِن لَّدُنكَ سُلْطَانًا نَّصِيرًا",
    "🌟 رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا وَرَسُولًا",
    "🌿 اللَّهُمَّ فَقِّهْنِي فِي عِلْمِي، وَافْتَحْ عَلَيَّ فُتُوحَ الْعَارِفِينَ",
    "✨ يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ",
    "🤲 اللَّهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ",
    "🌱 أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ"
];

var BUZZWORDS_DATA = [
    ['Tonsillitis + Exudate + Cocci in chains', 'Streptococcus pyogenes (Beta)'],
    ['Yellow colonies on Mannitol Salt Agar (MSA)', 'Staphylococcus aureus'],
    ['Arrow-head hemolysis (Positive CAMP test)', 'Streptococcus agalactiae'],
    ['Indole (-), MR (-), VP (+), Citrate (+ Blue)', 'Klebsiella pneumoniae'],
    ['Indole (+), MR (+), VP (-), Citrate (- Green)', 'Escherichia coli (E. coli)'],
    ['Bright Pink Slant + H2S Blackening', 'Urease (+) • Proteus mirabilis'],
    ['Greenish pigment on Mueller-Hinton / Nutrient agar', 'Pseudomonas aeruginosa'],
    ['Egg with Terminal Spine in Urine', 'Schistosoma haematobium'],
    ['Perianal swab (NIH swab) flattened D-shaped egg', 'Enterobius vermicularis'],
    ['Alternating red & pale hepatic areas (Nutmeg liver)', 'CVC of Liver (Right heart failure)'],
    ['Black carbon pigment in lung tissue', 'Pulmonary Anthracosis'],
    ['Orange peel skin + Nipple retraction + Redness', "Peau d'orange (Breast Cancer)"]
];

var currentDhikrIdx = Math.floor(Math.random() * MED26_ADHKAR_LIST.length);
var pomoTimeLeft = parseInt(localStorage.getItem('med26_pomo_custom_min') || '25', 10) * 60;
var pomoTotalTime = pomoTimeLeft;
var pomoInterval = null;
var pomoIsRunning = false;
var pomoMode = 'focus';
var isHandlingRouteChange = false;
var noteSaveTimeout = null;
var lastScoreboardFetchTime = 0;
var isFetchingScores = false;
var prevCohortSnapshot = {};
var cohortToastTimer = null;
var initialPulseShown = false;

// ================= تطبيق المظهر المحفوظ (داكن / أسود عميق AMOLED / فاتح) =================
function applyThemeMode(mode) {
    const valid = ['dark', 'amoled', 'light'].includes(mode) ? mode : 'dark';
    document.body.classList.remove('light-mode', 'amoled-mode');
    if (valid === 'light') document.body.classList.add('light-mode');
    else if (valid === 'amoled') document.body.classList.add('amoled-mode');
    localStorage.setItem('med26_theme_mode', valid);
    updateThemeLabelsUI(valid);
}

function updateThemeLabelsUI(mode) {
    const m = mode || localStorage.getItem('med26_theme_mode') || 'dark';
    const nextLabel = m === 'dark' ? '🖤 تبديل للأسود العميق (AMOLED)' : m === 'amoled' ? '☀️ تبديل للمظهر الفاتح' : '🌙 تبديل للمظهر الداكن';
    const shortIcon = m === 'dark' ? '🌙' : m === 'amoled' ? '🖤' : '☀️';
    ['desktop-theme-label', 'mob-theme-label'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerText = nextLabel;
    });
    const trBtn = document.getElementById('trainer-theme-btn');
    if (trBtn) trBtn.innerText = shortIcon;
    const mqBtn = document.getElementById('mq-theme-btn');
    if (mqBtn) mqBtn.innerText = shortIcon;
}

applyThemeMode(localStorage.getItem('med26_theme_mode') || 'dark');

// ================= التحكم في حركة الخلفية المتحركة (إيقاف/تشغيل) =================
function getBgMotionEnabled() {
    return localStorage.getItem('med26_bg_motion_v2') !== 'off';
}
function updateBgMotionLabelsUI(enabled) {
    const on = typeof enabled === 'boolean' ? enabled : getBgMotionEnabled();
    const txt = on ? '⏸️ إيقاف حركة الخلفية' : '✨ تشغيل حركة الخلفية';
    ['desktop-bg-motion-label', 'mob-bg-motion-label'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerText = txt;
    });
}
function applyBgMotionPref(enabled) {
    const on = typeof enabled === 'boolean' ? enabled : getBgMotionEnabled();
    document.body.classList.toggle('no-bg-motion', !on);
    localStorage.setItem('med26_bg_motion_v2', on ? 'on' : 'off');
    updateBgMotionLabelsUI(on);
}
function toggleBgMotion() {
    applyBgMotionPref(!getBgMotionEnabled());
}
applyBgMotionPref(getBgMotionEnabled());

// ================= أدوات راحة القراءة (حجم الخط A-/A+ + تبديل تخطيط العرض للآيباد والبيسي) =================
var READER_FONT_STEPS = [0.85, 0.92, 1.0, 1.12, 1.24, 1.36];
function getReaderFontScale() {
    const v = parseFloat(localStorage.getItem('med26_reader_font_scale') || '1');
    return isNaN(v) ? 1.0 : Math.max(0.85, Math.min(1.36, v));
}
function applyReaderFontScale(scale) {
    const s = Math.max(0.85, Math.min(1.36, +(Number(scale) || 1).toFixed(2)));
    document.documentElement.style.setProperty('--reader-font-scale', String(s));
    localStorage.setItem('med26_reader_font_scale', String(s));
    const badge = document.getElementById('reader-font-scale-badge');
    if (badge) badge.innerText = `${Math.round(s * 100)}%`;
}
function changeReaderFontScale(dir) {
    const cur = getReaderFontScale();
    let bestIdx = 0, minDiff = 99;
    READER_FONT_STEPS.forEach((v, i) => { const d = Math.abs(v - cur); if (d < minDiff) { minDiff = d; bestIdx = i; } });
    const nextIdx = Math.max(0, Math.min(READER_FONT_STEPS.length - 1, bestIdx + (dir > 0 ? 1 : -1)));
    applyReaderFontScale(READER_FONT_STEPS[nextIdx]);
}
function resetReaderFontScale() { applyReaderFontScale(1.0); }
applyReaderFontScale(getReaderFontScale());

function getTrainerLayoutMode() {
    const saved = localStorage.getItem('med26_trainer_layout');
    return (saved === 'stacked' || saved === 'side') ? saved : 'side';
}
function applyTrainerLayout(mode) {
    const m = mode === 'stacked' ? 'stacked' : 'side';
    document.body.classList.toggle('trainer-layout-stacked', m === 'stacked');
    document.body.classList.toggle('trainer-layout-side', m === 'side');
    localStorage.setItem('med26_trainer_layout', m);
    const lbl = document.getElementById('trainer-layout-label');
    const ic = document.getElementById('trainer-layout-icon');
    const btn = document.getElementById('trainer-layout-btn');
    if (ic) ic.innerText = m === 'stacked' ? '⬓' : '◫';
    if (lbl) lbl.innerText = m === 'stacked' ? 'الصورة فوق' : 'الصورة بجانب';
    if (btn) btn.classList.toggle('active', m === 'stacked');
}
function toggleTrainerLayout() {
    applyTrainerLayout(getTrainerLayoutMode() === 'stacked' ? 'side' : 'stacked');
}

function toggleHomeExtrasDrawer() {
    const body = document.getElementById('home-extras-body');
    const lbl = document.getElementById('home-extras-toggle-label');
    if (!body) return;
    const isNowHidden = body.classList.toggle('hidden');
    localStorage.setItem('med26_home_extras_open', isNowHidden ? '0' : '1');
    if (lbl) lbl.innerText = isNowHidden ? 'أدوات وإحصائيات ▾' : 'طي الأدوات ▴';
}

// ================= اكتشاف الآيباد والأجهزة اللمسية + تثبيت موضع الصفحة عند اختيار الإجابة =================
(function detectIPadOrTouchDevice() {
    try {
        const ua = navigator.userAgent || '';
        const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const isCoarseTouch = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
        if (isIPad || isCoarseTouch) document.documentElement.classList.add('is-ipad-or-touch');
    } catch (e) {}
})();

var _answerScrollLockDepth = 0;
function lockScrollDuringAnswerUpdate(fn) {
    if (_answerScrollLockDepth > 0) return fn();
    _answerScrollLockDepth++;
    const lockedY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    const lockedX = window.scrollX || window.pageXOffset || 0;
    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
    }
    try {
        return fn();
    } finally {
        _answerScrollLockDepth--;
        let userInteracted = false;
        const cancelLock = () => { userInteracted = true; };
        window.addEventListener('touchstart', cancelLock, { passive: true, once: true });
        window.addEventListener('wheel', cancelLock, { passive: true, once: true });
        const restore = () => {
            if (userInteracted) return;
            const curY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
            if (Math.abs(curY - lockedY) > 1) {
                window.scrollTo({ top: lockedY, left: lockedX, behavior: 'instant' });
            }
        };
        restore();
        requestAnimationFrame(() => {
            restore();
            requestAnimationFrame(restore);
        });
        setTimeout(() => {
            restore();
            window.removeEventListener('touchstart', cancelLock);
            window.removeEventListener('wheel', cancelLock);
        }, 80);
    }
}

function formatPomoTime(sec) {
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function toggleAdhkarDrawer() {
    const body = document.getElementById('adhkar-collapsible-body');
    const arrow = document.getElementById('adhkar-toggle-arrow');
    if (!body) return;
    const isNowHidden = body.classList.toggle('hidden');
    localStorage.setItem('med26_adhkar_open', isNowHidden ? '0' : '1');
    if (arrow) arrow.innerText = isNowHidden ? 'تسبيح ▾' : 'طي ▴';
}
// ================= 1. بناء هيكل الواجهة الموحّد لجميع الصفحات =================
(function mountUnifiedAppShell() {
    const root = document.getElementById('app-root');
    if (!root) return;

    const defView = document.body.dataset.defaultView || 'home';
    const isSubPage = defView !== 'home';
    const savedUser = localStorage.getItem('med26_username') || 'طالب MED26';
    const t1 = localStorage.getItem('med26_tasbeeh_1') || '0';
    const t2 = localStorage.getItem('med26_tasbeeh_2') || '0';
    const t3 = localStorage.getItem('med26_tasbeeh_3') || '0';
    const t4 = localStorage.getItem('med26_tasbeeh_4') || '0';
    const pomoHidden = localStorage.getItem('med26_hide_pomo') === '1' ? 'hidden' : '';
    const adhkarOpen = localStorage.getItem('med26_adhkar_open') === '1';
    const homeExtrasOpen = localStorage.getItem('med26_home_extras_open') === '1';
    const initDhikr = MED26_ADHKAR_LIST[currentDhikrIdx % MED26_ADHKAR_LIST.length];

    const marqueeHtml = [
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-[var(--gold-bright)]">📖 ﴿وَاذْكُر رَّبَّكَ كَثِيرًا وَسَبِّحْ بِالْعَشِيِّ وَالْإِبْكَارِ﴾</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-black text-white" dir="ltr">✨ Done by <span class="kw-highlight">Lester Crest</span> • MED26</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-emerald-300">📖 ﴿رَّبُّ السَّمَاوَاتِ وَالْأَرْضِ وَمَا بَيْنَهُمَا فَاعْبُدْهُ وَاصْطَبِرْ لِعِبَادَتِهِ ۚ هَلْ تَعْلَمُ لَهُ سَمِيًّا﴾</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-[var(--gold-bright)]">🌿 سُبْحَانَ اللَّهِ وَبِحَمْدِهِ • سُبْحَانَ اللَّهِ الْعَظِيمِ</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-amber-300">📖 ﴿وَاذْكُرِ اسْمَ رَبِّكَ وَتَبَتَّلْ إِلَيْهِ تَبْتِيلًا﴾</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-black text-white" dir="ltr">🏛️ MED26 JAZAN UNIVERSITY • FOUNDATION 2 OSPE</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-emerald-300">📖 ﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-[var(--gold-bright)]">🤲 اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-amber-300">📖 ﴿وَقُل رَّبِّ زِدْنِي عِلْمًا﴾</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-emerald-300">✨ اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-[var(--gold-bright)]">📖 ﴿وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ عَلَيْهِ تَوَكَّلْتُ وَإِلَيْهِ أُنِيبُ﴾</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-black text-white" dir="ltr">⚡ Done by <span class="kw-highlight">Lester Crest</span></span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-emerald-300">📖 ﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾</span>`,
        `<span class="mx-6 text-xs sm:text-sm font-extrabold text-[var(--gold-bright)]">💎 لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ</span>`
    ].join('');

    const dhikrBar = (id) => `
        <div id="${id}" onclick="rotateGlobalAdhkar()" class="cursor-pointer app-card rounded-2xl px-4 py-2 border border-amber-500/35 flex justify-between items-center gap-2 text-xs font-extrabold">
            <div class="flex items-center gap-2 min-w-0"><span>🤲</span><span class="text-emerald-300 shrink-0">ذكر:</span><span class="live-dhikr-text text-[var(--gold-bright)] truncate">${initDhikr}</span></div>
            <span class="text-[10px] text-[var(--text-muted)] shrink-0">التالي 🔄</span>
        </div>`;

    const buzzHtml = BUZZWORDS_DATA.map(([k, v]) => `
        <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 flex justify-between items-center gap-2">
            <span class="text-xs sm:text-sm font-bold text-[var(--text-muted)]">${k}</span>
            <span class="kw-highlight text-xs sm:text-sm shrink-0">${v}</span>
        </div>`).join('');

    const yearsHtml = ['2025','2024','2023','2022','2021','2020','2019','2018'].map(y => `
        <label class="flex items-center justify-center gap-1.5 cursor-pointer font-bold text-xs bg-[var(--bg-card)] p-2 rounded-xl border border-[var(--border-color)]">
            <input type="checkbox" value="${y}" checked onchange="updateCustomCount()" class="accent-[#cfa96b]"> ${y}
        </label>`).join('');

    root.innerHTML = `
    <div id="bg-Stage"></div>
    <div id="cinematic-fog-stage">
        <div class="fog-layer fog-top-spotlight"></div>
        <div class="fog-layer fog-cloud-right"></div>
        <div class="fog-layer fog-cloud-left"></div>
        <div class="fog-layer fog-bottom-glow"></div>
    </div>

    <!-- شريط التقدّم النحيف المثبّت أعلى شاشة الأسئلة (3px) -->
    <div id="trainer-top-progress-wrap" class="hidden"><div id="trainer-top-progress-bar"></div></div>

    <div id="disclaimer-modal" ${isSubPage ? 'style="display:none;"' : ''}></div>

    <header id="main-header" class="sticky top-0 z-40 border-b border-[var(--border-color)] bg-[var(--bg-secondary)]/95">
        <div class="max-w-[1440px] w-[95%] mx-auto py-2.5 sm:py-3.5 flex flex-wrap justify-between items-center gap-2">
            <div class="flex items-center gap-2.5 sm:gap-3.5 cursor-pointer" onclick="switchView('home')">
                <img data-logo alt="MED26 Logo" class="h-10 sm:h-12 w-auto object-contain shrink-0">
                <div>
                    <div class="flex items-center gap-1.5 sm:gap-2">
                        <h1 class="font-black text-sm sm:text-lg md:text-2xl whitespace-nowrap">منصة OSPE التفاعلية | F2</h1>
                        <span class="text-[10px] sm:text-xs font-extrabold px-2 py-0.5 rounded-full gold-btn">MED26</span>
                    </div>
                    <p class="text-[10px] sm:text-xs text-[var(--text-muted)] line-clamp-1">بنك التجميعات والتدريبات • طب جازان</p>
                </div>
            </div>

            <div id="top-dhikr-pill" onclick="rotateGlobalAdhkar()" title="اضغط للذكر التالي" class="cursor-pointer bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold text-[var(--gold-bright)] flex items-center gap-1.5 transition max-w-[420px]">
                <span class="shrink-0">📿</span><span class="live-dhikr-text truncate transition-opacity duration-200">${initDhikr}</span>
            </div>

            <button id="top-user-badge" onclick="changeUsernamePrompt()" class="pill-btn px-3 py-1.5 rounded-2xl text-xs font-extrabold flex items-center gap-2 shadow-sm">
                <span>👤</span><span id="top-username-text" class="text-[var(--gold-bright)] font-black">${savedUser}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black border text-sky-300 border-sky-400/40 bg-sky-500/15">🌱 مبتدئ</span>
            </button>

            <!-- قائمة أدواتي العلوية للجوال -->
            <div id="mob-tools-dropdown-wrap" class="relative md:hidden">
                <button type="button" onclick="document.getElementById('mob-tools-menu').classList.toggle('hidden')" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1"><span>⚙️ أدواتي</span><span class="text-[9px]">▼</span></button>
                <div id="mob-tools-menu" class="hidden absolute left-0 mt-2 w-64 bg-[var(--bg-card)] border-2 border-[var(--gold-primary)] rounded-2xl shadow-2xl p-2 z-50 space-y-1 text-right">
                    <button onclick="openAnkiPage();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-sky-300"><span>🃏 قسم بطاقات أنكي (MedQuest)</span><span>789</span></button>
                    <button id="mob-custom" onclick="switchView('custom');document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between"><span>🎯 التدريب المخصص</span><span>⬅️</span></button>
                    <button id="mob-fav" onclick="startTraining({source:'bookmarks'});document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-amber-300"><span>⭐ المفضلة (<span id="mob-fav-count">0</span>)</span><span>⭐</span></button>
                    <button id="mob-sim" onclick="startExamSimulator();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between"><span>⏱️ المحاكي (18 محطة)</span><span>🚀</span></button>
                    <button onclick="startBlitzMode();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-amber-300"><span>⚡ تحدي 60 ثانية (Blitz)</span><span>🔥</span></button>
                    <button onclick="createDirectFriendChallenge();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-emerald-300"><span>⚔️ تحدي صاحبي (1v1)</span><span>🏆</span></button>
                    <button onclick="startTraining({source:'mistakes'});document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-rose-300"><span>🔁 جلسة مراجعة أخطائي (2×)</span><span>🎯</span></button>
                    <button onclick="toggleMistakeToastsPref();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-amber-200"><span id="mob-toggle-mistake-toasts-label">🔕 إيقاف إشعارات الأخطاء نهائياً</span><span>💬</span></button>
                    <button onclick="togglePomodoroVisibility();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-emerald-300"><span>🍅 إظهار / إخفاء بومودورو</span><span>⏱️</span></button>
                    <button onclick="printCustomPDF('both');document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between"><span>🖨️ طباعة أخطائي ومفضلتي PDF</span><span>📄</span></button>
                    <button onclick="changeUsernamePrompt();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-amber-300"><span>🔑 اسمي وكود المزامنة</span><span>👤</span></button>
                    <button onclick="toggleTheme();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between"><span id="mob-theme-label">🖤 تبديل المظهر (داكن/AMOLED/فاتح)</span><span>🎨</span></button>
                    <button onclick="toggleBgMotion();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-sky-300"><span id="mob-bg-motion-label">⏸️ إيقاف حركة الخلفية</span><span>🌌</span></button>
                    <a href="https://t.me/Med26JU_bot" target="_blank" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-[var(--gold-bright)] border-t border-[var(--border-color)] pt-2"><span>✈️ بوت الدفعة</span><span dir="ltr">@Med26JU_bot</span></a>
                </div>
            </div>

            <!-- شريط التنقل العلوي للجوال -->
            <div id="mobile-top-nav-row" class="md:hidden w-full pt-1">
                <div id="mobile-top-nav" class="grid grid-cols-5 gap-1 bg-[var(--bg-main)]/85 border border-[var(--border-color)] p-1 rounded-2xl">
                    <button onclick="switchView('home')" id="mob-home" class="pill-btn ${defView === 'home' ? 'active' : ''} py-1.5 px-1 rounded-xl flex flex-col items-center justify-center text-[10px] font-extrabold leading-tight"><span class="text-xs">🏠</span><span>الرئيسية</span></button>
                    <button onclick="openAnkiPage()" id="mob-anki" class="pill-btn py-1.5 px-1 rounded-xl flex flex-col items-center justify-center text-[10px] font-extrabold text-sky-300 leading-tight"><span class="text-xs">🃏</span><span>أنكي</span></button>
                    <button onclick="switchView('scoreboard')" id="mob-scoreboard" class="pill-btn ${defView === 'scoreboard' ? 'active' : ''} py-1.5 px-1 rounded-xl flex flex-col items-center justify-center text-[10px] font-extrabold text-orange-300 leading-tight"><span class="text-xs">🔥</span><span>المتصدرين</span></button>
                    <button onclick="openLabChecklistModal()" id="mob-top-checklist-btn" type="button" class="pill-btn py-1.5 px-1 rounded-xl flex flex-col items-center justify-center text-[10px] font-extrabold text-emerald-300 leading-tight"><span class="text-xs">✅</span><span>الختم <span id="mob-cl-badge">0/12</span></span></button>
                    <button onclick="startTraining({source:'mistakes'})" id="mob-top-mistakes-btn" type="button" class="pill-btn py-1.5 px-1 rounded-xl flex flex-col items-center justify-center text-[10px] font-extrabold text-rose-300 leading-tight"><span class="text-xs">🎯</span><span>أخطائي (<span id="mob-top-mistake-count">0</span>)</span></button>
                    <button onclick="switchView('atlas')" id="mob-atlas" class="pill-btn ${defView === 'atlas' ? 'active' : ''} py-1.5 px-1 rounded-xl flex flex-col items-center justify-center text-[10px] font-extrabold leading-tight"><span class="text-xs">🖼️</span><span>الأطلس</span></button>
                </div>
            </div>

            <!-- شريط التنقل العلوي المتمركز للشاشات المتوسطة والبيسي -->
            <div id="desktop-nav-row" class="hidden md:flex w-full justify-center pt-0.5">
                <div id="desktop-main-nav" class="flex flex-wrap items-center justify-center gap-1.5 bg-[var(--bg-main)]/80 border border-[var(--border-color)] px-2.5 py-1.5 rounded-2xl shadow-inner">
                    <button onclick="switchView('home')" id="nav-home" class="pill-btn ${defView === 'home' ? 'active' : ''} px-3 py-2 rounded-xl text-xs lg:text-sm font-bold">🏠 الرئيسية</button>
                    <button onclick="openAnkiPage()" id="nav-anki" class="pill-btn px-3 py-2 rounded-xl text-xs lg:text-sm font-extrabold inline-flex items-center gap-1.5"><span>🃏 بطاقات أنكي</span><span class="px-1.5 py-0.5 text-[10px] rounded-full bg-[var(--bg-card)] text-[var(--gold-bright)] border border-[var(--border-color)]">789</span></button>
                    <button onclick="switchView('scoreboard')" id="nav-scoreboard" class="pill-btn ${defView === 'scoreboard' ? 'active' : ''} px-3 py-2 rounded-xl text-xs lg:text-sm font-bold">🔥 Score Board</button>
                    <button onclick="openLabChecklistModal()" id="nav-checklist-btn" type="button" class="pill-btn px-3 py-2 rounded-xl text-xs lg:text-sm font-bold inline-flex items-center">✅ Checklist <span id="nav-cl-badge" class="mr-1 px-1.5 py-0.5 text-[10px] rounded-full bg-[var(--bg-card)] text-[var(--gold-bright)] border border-[var(--border-color)]">0/12</span></button>
                    <button onclick="startTraining({source:'mistakes'})" id="nav-mistakes-btn" type="button" class="pill-btn px-3 py-2 rounded-xl text-xs lg:text-sm font-bold inline-flex items-center">🎯 أخطائي <span id="nav-mistakes-badge" class="mr-1 px-1.5 py-0.5 text-[10px] rounded-full bg-[var(--bg-card)] text-[var(--gold-bright)] border border-[var(--border-color)]">0</span></button>
                    <button onclick="switchView('atlas')" id="nav-atlas" class="pill-btn ${defView === 'atlas' ? 'active' : ''} px-3 py-2 rounded-xl text-xs lg:text-sm font-bold">🖼️ الأطلس البصري</button>
                    <div id="my-tools-dropdown-wrap" class="relative">
                        <button type="button" onclick="document.getElementById('my-tools-menu').classList.toggle('hidden')" class="pill-btn px-3.5 py-2 rounded-xl text-xs lg:text-sm font-black flex items-center gap-1.5"><span>⚙️ أدواتي</span><span class="text-[10px]">▼</span></button>
                        <div id="my-tools-menu" class="hidden absolute left-0 mt-2 w-64 bg-[var(--bg-card)] border-2 border-[var(--gold-primary)] rounded-2xl shadow-2xl p-2 z-50 space-y-1 text-right">
                            <button onclick="openAnkiPage();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-sky-300"><span>🃏 قسم بطاقات أنكي (MedQuest)</span><span>789</span></button>
                            <button onclick="switchView('custom');document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between"><span>🎯 إعداد التدريب المخصص</span><span>⬅️</span></button>
                            <button onclick="createDirectFriendChallenge();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-emerald-300"><span>⚔️ تحدي صاحبي (1v1)</span><span>🏆</span></button>
                            <button onclick="startTraining({source:'mistakes'});document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-rose-300"><span>🔁 جلسة مراجعة أخطائي (2×)</span><span>🎯</span></button>
                            <button onclick="toggleMistakeToastsPref();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-amber-200"><span id="toggle-mistake-toasts-label">🔕 إيقاف إشعارات الأخطاء نهائياً</span><span>💬</span></button>
                            <button onclick="togglePomodoroVisibility();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-emerald-300"><span>🍅 إظهار / إخفاء مؤقت بومودورو</span><span>⏱️</span></button>
                            <button onclick="printCustomPDF('both');document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between"><span>🖨️ طباعة أخطائي ومفضلتي PDF</span><span>📄</span></button>
                            <button onclick="changeUsernamePrompt();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-amber-300"><span>🔑 اسمي وكود مزامنة أجهزتي</span><span>👤</span></button>
                            <button onclick="toggleTheme();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between"><span id="desktop-theme-label">🖤 تبديل المظهر (داكن/AMOLED/فاتح)</span><span>🎨</span></button>
                            <button onclick="toggleBgMotion();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-sky-300"><span id="desktop-bg-motion-label">⏸️ إيقاف حركة الخلفية</span><span>🌌</span></button>
                            <a href="https://t.me/Med26JU_bot" target="_blank" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-[var(--bg-secondary)] flex items-center justify-between text-[var(--gold-bright)] border-t border-[var(--border-color)] pt-2"><span>✈️ بوت الدفعة الرسمي</span><span dir="ltr">@Med26JU_bot</span></a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <main class="flex-grow max-w-[1440px] w-[95%] mx-auto py-3.5 sm:py-6 space-y-4 sm:space-y-6 relative z-10">

        <!-- 1. الرئيسية المبسّطة والهادئة (3 عناصر رئيسية: أكمل من حيث توقفت + بطاقة أنكي + بطاقات المواد) -->
        <section id="view-home" class="${defView === 'home' ? '' : 'hidden'} space-y-5 sm:space-y-6">

            <!-- الصف الرئيسي: بطاقة الاستكمال والانطلاق السريع + بطاقة أنكي (Due Today) -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">

                <!-- العنصر 1: بطاقة الانطلاق الهادئة وزر «أكمل من حيث توقفت» -->
                <div id="bento-hero-upgraded" class="lg:col-span-7 app-card calm-focus-card rounded-3xl p-5 sm:p-7 flex flex-col justify-between space-y-5">
                    <img data-logo alt="" class="card-watermark">
                    <div class="relative z-10 space-y-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="text-xs sm:text-sm font-bold text-[var(--text-muted)]">مرحباً بك،</span>
                                <span id="bento-welcome-name" class="text-sm sm:text-base font-black text-[var(--gold-bright)]">${savedUser}</span>
                                <span id="bento-welcome-rank" class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-muted)]">🌱 مبتدئ</span>
                            </div>
                            <span class="inline-flex items-center px-3 py-1 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[10px] sm:text-[11px] font-bold text-[var(--gold-bright)]">تجميعات 2018 – 2025</span>
                        </div>

                        <div class="space-y-1.5">
                            <h2 class="text-xl sm:text-2xl md:text-[26px] font-black leading-snug text-[var(--text-main)]">بنك التجميعات والتدريبات التفاعلي لـ Foundation 2</h2>
                            <p class="text-xs sm:text-sm text-[var(--text-muted)] font-semibold leading-relaxed">اختر مادتك بالأسفل أو استأنف جلستك مباشرة من حيث توقفت بهدوء وتركيز.</p>
                        </div>

                        <div class="pt-1">
                            <button onclick="resumeLastSession()" class="w-full gold-btn px-5 py-3.5 sm:py-4 rounded-2xl text-right flex items-center justify-between gap-3 shadow-lg">
                                <div class="flex items-center gap-3 min-w-0">
                                    <span class="w-10 h-10 rounded-xl bg-black/15 flex items-center justify-center text-lg shrink-0">▶️</span>
                                    <div class="min-w-0">
                                        <div class="text-sm sm:text-base font-black leading-tight">أكمل من حيث توقفت</div>
                                        <div id="continue-session-subtext" class="text-[11px] font-bold opacity-85 truncate mt-0.5">ابدأ بالمحطات الأكثر تكراراً</div>
                                    </div>
                                </div>
                                <span class="text-base font-black shrink-0">⬅️</span>
                            </button>
                        </div>
                    </div>

                    <div class="relative z-10 pt-3.5 border-t border-[var(--border-color)]/70 flex flex-wrap items-center gap-2">
                        <button onclick="switchView('custom')" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-extrabold">🎯 تدريب مخصص</button>
                        <button onclick="startExamSimulator()" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-extrabold">⏱️ المحاكي (18)</button>
                        <button onclick="startBlitzMode()" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-extrabold">⚡ تحدي 60ث</button>
                        <button onclick="createDirectFriendChallenge()" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-extrabold">⚔️ تحدي 1v1</button>
                        <button onclick="switchView('atlas')" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-bold">🖼️ الأطلس</button>
                    </div>
                </div>

                <!-- العنصر 2: بطاقة بطاقات أنكي التفاعلية مع عداد «مستحق للمراجعة اليوم (Due Today)» -->
                <div id="home-anki-card" data-custom-site-text="1" class="lg:col-span-5 app-card calm-focus-card rounded-3xl p-5 sm:p-7 flex flex-col justify-between space-y-4">
                    <div class="space-y-4">
                        <div class="flex justify-between items-start gap-2 border-b border-[var(--border-color)]/70 pb-3.5">
                            <div class="flex items-center gap-3 min-w-0">
                                <div class="w-11 h-11 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] flex items-center justify-center text-xl shrink-0">🃏</div>
                                <div class="min-w-0">
                                    <h3 class="text-base sm:text-lg font-black text-[var(--gold-bright)] truncate">بطاقات أنكي التفاعلية</h3>
                                    <p class="text-[11px] text-[var(--text-muted)] font-semibold">MedQuest • تكرار متباعد SM-2 • 7 مواد</p>
                                </div>
                            </div>
                            <span class="px-2.5 py-1 rounded-xl text-[10px] font-black bg-[var(--bg-secondary)] text-[var(--gold-bright)] border border-[var(--border-color)] shrink-0">789 بطاقة</span>
                        </div>

                        <!-- شريط مستحق للمراجعة اليوم (Due Today) -->
                        <button id="home-mq-due-banner" type="button" onclick="openAnkiPage({source:'due'})" class="w-full bg-[var(--bg-secondary)] hover:border-[var(--gold-primary)] border border-[var(--border-color)] rounded-2xl px-4 py-3 flex items-center justify-between gap-2 transition text-right">
                            <div class="flex items-center gap-2.5 min-w-0">
                                <span class="text-lg shrink-0">⏰</span>
                                <div class="min-w-0">
                                    <div class="text-xs sm:text-sm font-black text-[var(--text-main)]">مستحق للمراجعة اليوم (Due Today)</div>
                                    <div class="text-[10px] text-[var(--text-muted)] font-semibold">مجدولة تلقائياً بخوارزمية SM-2</div>
                                </div>
                            </div>
                            <span id="home-mq-due" class="px-3 py-1 rounded-xl text-xs sm:text-sm font-black bg-[var(--bg-card)] text-[var(--gold-bright)] border border-[var(--border-color)] shrink-0">0</span>
                        </button>

                        <div class="grid grid-cols-3 gap-2.5">
                            <div class="bg-[var(--bg-secondary)]/85 border border-[var(--border-color)]/70 rounded-xl p-2.5 text-center">
                                <div id="home-mq-mastered" class="text-sm sm:text-base font-black text-[var(--text-main)]">0</div>
                                <div class="text-[10px] text-[var(--text-muted)] font-bold">أتقنتها</div>
                            </div>
                            <div onclick="openAnkiPage({source:'bookmarks'})" class="bg-[var(--bg-secondary)]/85 border border-[var(--border-color)]/70 rounded-xl p-2.5 text-center cursor-pointer hover:border-[var(--gold-primary)] transition">
                                <div id="home-mq-bookmarks" class="text-sm sm:text-base font-black text-[var(--gold-bright)]">0</div>
                                <div class="text-[10px] text-[var(--text-muted)] font-bold">⭐ المفضلة</div>
                            </div>
                            <div onclick="openAnkiPage({source:'mistakes'})" class="bg-[var(--bg-secondary)]/85 border border-[var(--border-color)]/70 rounded-xl p-2.5 text-center cursor-pointer hover:border-[var(--gold-primary)] transition">
                                <div id="home-mq-mistakes" class="text-sm sm:text-base font-black text-[var(--text-main)]">0</div>
                                <div class="text-[10px] text-[var(--text-muted)] font-bold">🎯 أخطائي</div>
                            </div>
                        </div>
                    </div>

                    <div class="space-y-2.5 pt-1">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button type="button" onclick="openAnkiPage()" class="gold-btn py-2.5 px-3.5 rounded-xl text-xs sm:text-sm font-black shadow flex items-center justify-center gap-1.5"><span>🃏</span><span>تصفّح بطاقات أنكي</span></button>
                            <button type="button" onclick="openAnkiPage({custom:1})" class="pill-btn py-2.5 px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5"><span>🧩</span><span>جلسة مخصصة</span></button>
                        </div>
                        <div class="grid grid-cols-4 gap-1.5">
                            <button type="button" onclick="openAnkiPage({kind:'mcq'})" class="pill-btn px-2 py-1.5 rounded-lg text-[10px] font-bold text-center">MCQ 655</button>
                            <button type="button" onclick="openAnkiPage({kind:'case'})" class="pill-btn px-2 py-1.5 rounded-lg text-[10px] font-bold text-center">حالات 43</button>
                            <button type="button" onclick="openAnkiPage({kind:'match'})" class="pill-btn px-2 py-1.5 rounded-lg text-[10px] font-bold text-center">توصيل 58</button>
                            <button type="button" onclick="openAnkiPage({kind:'order'})" class="pill-btn px-2 py-1.5 rounded-lg text-[10px] font-bold text-center">ترتيب 33</button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- شريط مضغوط أنيق يطوي الأدوات الثانوية (الأذكار، التسبيح، العد التنازلي، والإحصائيات الثانوية) -->
            <div id="home-extras-bar" class="app-card rounded-2xl px-4 py-3 space-y-3.5">
                <div class="flex flex-wrap justify-between items-center gap-2.5">
                    <div onclick="rotateGlobalAdhkar()" class="cursor-pointer flex items-center gap-2 min-w-0 flex-1">
                        <span class="text-sm shrink-0">📿</span>
                        <span class="live-dhikr-text text-xs sm:text-sm font-bold text-[var(--gold-bright)] truncate">${initDhikr}</span>
                    </div>
                    <div class="flex items-center gap-2 sm:gap-3 shrink-0">
                        <div class="hidden sm:flex items-center gap-2 text-[11px] font-bold text-[var(--text-muted)] bg-[var(--bg-secondary)] px-3 py-1 rounded-xl border border-[var(--border-color)]/60">
                            <span>✓ <strong id="home-mini-mastered" class="text-[var(--text-main)]">0</strong>/<span id="home-mini-total">0</span></span>
                            <span class="opacity-40">•</span>
                            <button type="button" onclick="startTraining({source:'mistakes'})" class="hover:underline">🎯 أخطائي: <strong id="home-mini-mistakes" class="text-[var(--gold-bright)]">0</strong></button>
                        </div>
                        <button type="button" onclick="toggleHomeExtrasDrawer()" class="pill-btn px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0"><span id="home-extras-toggle-label">${homeExtrasOpen ? 'طي الأدوات ▴' : 'أدوات وإحصائيات ▾'}</span></button>
                    </div>
                </div>

                <div id="home-extras-body" class="${homeExtrasOpen ? '' : 'hidden'} pt-3.5 border-t border-[var(--border-color)]/70 space-y-4">
                    <!-- الصف الأول: العد التنازلي + الإحصائيات التفصيلية -->
                    <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                        <!-- بطاقة العد التنازلي المستقلة (متوافقة مع خيار إخفاء العد التنازلي من الأدمن) -->
                        <div class="lg:col-span-5 app-card rounded-2xl px-4 py-3 flex flex-wrap justify-between items-center gap-2 bg-[var(--bg-secondary)]/70">
                            <div class="flex items-center gap-1.5"><span class="text-sm">⏳</span><span class="text-xs font-extrabold text-[var(--gold-bright)]">اختبار F2 OSPE:</span></div>
                            <div class="flex items-center gap-1.5 text-center" dir="ltr">
                                <div class="bg-[var(--bg-card)] px-2 py-1 rounded-lg border border-[var(--border-color)] min-w-[44px]"><span id="cd-days" class="text-xs sm:text-sm font-black text-[var(--gold-bright)]">00</span><span class="block text-[8px] text-[var(--text-muted)]">DAYS</span></div>
                                <div class="bg-[var(--bg-card)] px-2 py-1 rounded-lg border border-[var(--border-color)] min-w-[44px]"><span id="cd-hours" class="text-xs sm:text-sm font-black text-[var(--text-main)]">00</span><span class="block text-[8px] text-[var(--text-muted)]">HRS</span></div>
                                <div class="bg-[var(--bg-card)] px-2 py-1 rounded-lg border border-[var(--border-color)] min-w-[44px]"><span id="cd-mins" class="text-xs sm:text-sm font-black text-[var(--text-main)]">00</span><span class="block text-[8px] text-[var(--text-muted)]">MIN</span></div>
                                <div class="bg-[var(--bg-card)] px-2 py-1 rounded-lg border border-[var(--border-color)] min-w-[44px]"><span id="cd-secs" class="text-xs sm:text-sm font-black text-[var(--gold-bright)]">00</span><span class="block text-[8px] text-[var(--text-muted)]">SEC</span></div>
                            </div>
                        </div>

                        <div class="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)]/70 rounded-xl p-2.5 text-center"><div class="text-base sm:text-lg font-black text-[var(--gold-bright)]" id="stat-total">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">المحطات</div></div>
                            <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)]/70 rounded-xl p-2.5 text-center"><div class="text-base sm:text-lg font-black text-emerald-400" id="stat-mastered">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">أتقنتها</div></div>
                            <div onclick="startTraining({source:'bookmarks'})" class="bg-[var(--bg-secondary)] border border-[var(--border-color)]/70 rounded-xl p-2.5 text-center cursor-pointer hover:border-[var(--gold-primary)]"><div class="text-base sm:text-lg font-black text-[var(--gold-bright)]" id="stat-bookmarks">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">⭐ المفضلة</div></div>
                            <div onclick="startTraining({source:'mistakes'})" class="bg-[var(--bg-secondary)] border border-[var(--border-color)]/70 rounded-xl p-2.5 text-center cursor-pointer hover:border-[var(--gold-primary)]"><div class="text-base sm:text-lg font-black text-rose-400" id="stat-mistakes">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">🎯 أخطائي</div></div>
                        </div>
                    </div>

                    <!-- الصف الثاني: الإنجاز السريع + روابط إضافية -->
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <div class="bg-[var(--bg-secondary)]/85 border border-[var(--border-color)]/60 rounded-xl px-3 py-2 flex items-center justify-between text-xs"><span class="text-[var(--text-muted)] font-bold">سلسلة الإجابات</span><span id="hero-quick-streak" class="font-black text-[var(--gold-bright)]">🔥 0 متتالية</span></div>
                        <div onclick="openLabChecklistModal()" class="bg-[var(--bg-secondary)]/85 border border-[var(--border-color)]/60 rounded-xl px-3 py-2 flex items-center justify-between text-xs cursor-pointer hover:border-[var(--gold-primary)]"><span class="text-[var(--text-muted)] font-bold">ختم اللابات</span><span id="hero-quick-labs" class="font-black text-[var(--text-main)]">✅ 0/12 لاب</span></div>
                        <div onclick="switchView('scoreboard')" class="bg-[var(--bg-secondary)]/85 border border-[var(--border-color)]/60 rounded-xl px-3 py-2 flex items-center justify-between text-xs cursor-pointer hover:border-[var(--gold-primary)]"><span class="text-[var(--text-muted)] font-bold">ترتيبك بالدفعة</span><span id="hero-quick-rank" class="font-black text-[var(--gold-bright)]">🏆 #--</span></div>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex flex-wrap gap-2">
                            <button onclick="startTraining({highYield:true})" class="pill-btn px-3 py-1.5 rounded-xl text-xs font-bold">🔥 الأكثر تكراراً (High-Yield)</button>
                            <button onclick="startTraining({source:'bookmarks'})" class="pill-btn px-3 py-1.5 rounded-xl text-xs font-bold">⭐ المفضلة (<span id="fav-count-btn">0</span>)</button>
                            <button onclick="startTraining({source:'mistakes'})" class="pill-btn px-3 py-1.5 rounded-xl text-xs font-bold">🎯 مراجعة أخطائي (<span id="mistake-count-btn">0</span>)</button>
                            <button onclick="printCustomPDF('both')" class="pill-btn px-3 py-1.5 rounded-xl text-xs font-bold">🖨️ طباعة PDF</button>
                        </div>
                        <div id="gamemode-fastest-time" class="text-[11px] font-bold text-[var(--text-muted)]">⚡ أسرع وقت في المحاكي: --:--</div>
                    </div>

                    <!-- واحة التسبيح المدمجة -->
                    <div id="home-adhkar-oasis" class="bg-[var(--bg-secondary)]/70 border border-[var(--border-color)]/60 rounded-2xl p-3 space-y-2">
                        <div class="flex justify-between items-center gap-2">
                            <span class="text-xs font-extrabold text-[var(--gold-bright)]">🌿 عدّاد التسبيح والأذكار</span>
                            <button type="button" onclick="toggleAdhkarDrawer()" class="text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--gold-bright)]"><span id="adhkar-toggle-arrow">${adhkarOpen ? 'طي ▴' : 'إظهار التسبيح ▾'}</span></button>
                        </div>
                        <div id="adhkar-collapsible-body" class="${adhkarOpen ? '' : 'hidden'} flex flex-wrap items-center gap-1.5 pt-1">
                            <button onclick="incrementTasbeehCounter(this,'1')" class="pill-btn px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5"><span>سبحان الله وبحمده</span><span class="tasbeeh-count px-1.5 rounded-full bg-[var(--bg-card)] text-[var(--gold-bright)] font-black">${t1}</span></button>
                            <button onclick="incrementTasbeehCounter(this,'2')" class="pill-btn px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5"><span>أستغفر الله</span><span class="tasbeeh-count px-1.5 rounded-full bg-[var(--bg-card)] text-[var(--gold-bright)] font-black">${t2}</span></button>
                            <button onclick="incrementTasbeehCounter(this,'3')" class="pill-btn px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5"><span>اللهم صلِّ على محمد</span><span class="tasbeeh-count px-1.5 rounded-full bg-[var(--bg-card)] text-[var(--gold-bright)] font-black">${t3}</span></button>
                            <button onclick="incrementTasbeehCounter(this,'4')" class="pill-btn px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5"><span>لا حول ولا قوة إلا بالله</span><span class="tasbeeh-count px-1.5 rounded-full bg-[var(--bg-card)] text-[var(--gold-bright)] font-black">${t4}</span></button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- العنصر 3: شبكة المواد الديناميكية (تُملأ تلقائياً من sync-bridge.js) -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6"></div>

            <div class="app-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-right">
                <div class="flex items-center gap-4">
                    <img data-logo class="h-11 hidden sm:block">
                    <div><h4 class="text-base sm:text-lg font-extrabold text-[var(--gold-bright)]">💬 تواصل مع فريق العملي (Practical Team)</h4><p class="text-xs sm:text-sm text-[var(--text-muted)]">لإرسال أي ملاحظات أو تصحيحات أو استفسارات تواصل معنا مباشرة عبر بوت الدفعة</p></div>
                </div>
                <a href="https://t.me/Med26JU_bot" target="_blank" class="w-full sm:w-auto gold-btn px-6 py-3 rounded-2xl text-sm font-black flex justify-center items-center gap-2 shrink-0"><span>✈️ بوت الدفعة:</span><span dir="ltr">@Med26JU_bot</span></a>
            </div>
        </section>

        <!-- 2. الأطلس البصري -->
        <section id="view-atlas" class="${defView === 'atlas' ? '' : 'hidden'} space-y-5">
            ${dhikrBar('dhikr-banner-atlas')}
            <div class="app-card rounded-3xl p-5 sm:p-7 space-y-5">
                <div class="flex flex-wrap justify-between items-center gap-3 border-b border-[var(--border-color)] pb-4">
                    <div class="flex items-center gap-3"><img data-logo class="h-10"><div><h2 class="text-lg sm:text-2xl font-black text-[var(--gold-bright)]">🖼️ الأطلس البصري السريع ومفاتيح البصم</h2><p class="text-xs sm:text-sm text-[var(--text-muted)]">مراجعة خاطفة لجميع صور العينات والكلمات المفتاحية قبل دخول قاعة الـ OSPE بـ 10 دقائق</p></div></div>
                    <div class="flex gap-2">
                        <button onclick="toggleBuzzwordsSubView(false)" id="tab-atlas-imgs" class="gold-btn px-3.5 py-2 rounded-xl text-xs font-black">🖼️ صور العينات</button>
                        <button onclick="toggleBuzzwordsSubView(true)" id="tab-atlas-buzz" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-bold">🔑 جدول مفاتيح البصم</button>
                        <button onclick="switchView('home')" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-bold">⬅️ عودة</button>
                    </div>
                </div>
                <div id="atlas-images-subview" class="space-y-4">
                    <div class="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                        <div class="flex flex-wrap gap-2" id="atlas-filter-bar"><button onclick="filterAtlas('ALL')" data-sub="ALL" class="pill-btn active px-3.5 py-2 rounded-xl text-xs font-bold">الكل</button></div>
                        <input type="text" id="atlas-search" oninput="renderAtlasGrid()" placeholder="🔍 ابحث عن عينة أو تشخيص..." class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl px-4 py-2 text-xs sm:text-sm font-bold w-full sm:w-80 focus:outline-none focus:border-[var(--gold-primary)]">
                    </div>
                    <div id="atlas-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"></div>
                </div>
                <div id="atlas-buzzwords-subview" class="hidden space-y-3"><div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-left" dir="ltr">${buzzHtml}</div></div>
            </div>
        </section>

        <!-- 3. تقرير نقاط الضعف وبطاقة النتيجة + ساحة مواجهة 1v1 -->
        <section id="view-report" class="hidden space-y-5 py-4">
            <div class="app-card max-w-4xl mx-auto rounded-3xl p-5 sm:p-9 space-y-6 border-2 border-[var(--gold-primary)]">
                <img data-logo alt="" class="card-watermark">
                <div class="relative z-10 space-y-6">
                    <!-- بطاقة ساحة المواجهة 1v1 (تظهر تلقائياً عند وجود متحدّي أو عند إنشاء تحدي 1v1) -->
                    <div id="vs-arena-card" class="hidden rounded-3xl p-5 sm:p-6 border-2 border-emerald-400/60 bg-gradient-to-br from-slate-900/95 via-slate-950/95 to-emerald-950/40 space-y-4 shadow-2xl"></div>

                    <div id="luxury-score-card" class="bg-gradient-to-br from-[#26211b] via-[#1c1814] to-[#2e261d] border-2 border-[#cfa96b] rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-2xl">
                        <div class="flex justify-between items-center border-b border-[#cfa96b]/30 pb-3"><img data-logo class="h-10 sm:h-12 object-contain"><span id="scorecard-mode-label" class="text-xs sm:text-sm font-black px-3 py-1 rounded-full gold-btn">محاكي الـ OSPE</span></div>
                        <div class="py-2 space-y-1"><div class="text-xs text-[#c4baa8] font-bold">الدرجة النهائية المعتمدة (من 20)</div><div id="report-score-20" class="text-4xl sm:text-6xl font-black text-[#ebd2a4]" dir="ltr">20 / 20</div><div id="report-score-badge" class="text-xs sm:text-sm font-extrabold text-emerald-400 pt-1">الأداء: ممتاز (100%)</div></div>
                        <div class="grid grid-cols-3 gap-2.5 max-w-lg mx-auto pt-2">
                            <div class="bg-black/35 border border-[#cfa96b]/30 rounded-2xl p-3"><div id="sc-correct" class="text-lg sm:text-2xl font-black text-emerald-400">18/18</div><div class="text-[10px] sm:text-xs text-[#c4baa8] font-bold">المحطات الصحيحة</div></div>
                            <div class="bg-black/35 border border-[#cfa96b]/30 rounded-2xl p-3"><div id="sc-streak" class="text-lg sm:text-2xl font-black text-amber-400">🔥 0</div><div class="text-[10px] sm:text-xs text-[#c4baa8] font-bold">أعلى سلسلة (Combo)</div></div>
                            <div class="bg-black/35 border border-[#cfa96b]/30 rounded-2xl p-3"><div id="sc-time" class="text-lg sm:text-2xl font-black text-sky-300" dir="ltr">00:00</div><div class="text-[10px] sm:text-xs text-[#c4baa8] font-bold">الوقت المستغرق</div></div>
                        </div>
                        <div class="pt-3 flex flex-wrap justify-center gap-2.5">
                            <button onclick="downloadScoreCardImage()" class="gold-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black shadow-lg">📸 حفظ بطاقة النتيجة كصورة</button>
                            <button onclick="shareCurrentChallengeLink(true)" class="pill-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-emerald-300 border-emerald-400/50">⚔️ نسخ رابط تحدي 1v1 بنتيجتي ووقتي</button>
                        </div>
                        <div dir="ltr" class="text-[11px] text-[#c4baa8] pt-1 font-bold">MED26 PORTAL • Done by Lester Crest</div>
                    </div>
                    <div class="space-y-3"><h3 class="text-base sm:text-xl font-black text-[var(--gold-bright)]">📊 تحليل نقاط الضعف حسب المعمل (Lab Breakdown):</h3><div class="space-y-2.5" id="report-labs-breakdown"></div></div>
                    <div class="pt-4 border-t border-[var(--border-color)] flex flex-wrap justify-center gap-2.5">
                        <button id="report-retry-mistakes-btn" onclick="retrySessionMistakes()" class="gold-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-black shadow-lg">🔄 راجع أخطاء هذه الجلسة فوراً</button>
                        <button onclick="printCustomPDF('mistakes')" class="pill-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold">🖨️ طباعة ملف أخطائي (PDF)</button>
                        <button onclick="startExamSimulator()" class="pill-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold">⏱️ اختبار محاكي جديد (18 محطة)</button>
                        <button onclick="switchView('home')" class="pill-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold">🏠 العودة للرئيسية</button>
                    </div>
                </div>
            </div>
        </section>

        <!-- 4. لا توجد تدريبات -->
        <section id="view-no-practice" class="hidden py-6 sm:py-10">
            <div class="app-card max-w-2xl mx-auto rounded-3xl p-7 sm:p-12 text-center space-y-5">
                <img data-logo class="h-20 sm:h-24 mx-auto object-contain">
                <div id="no-practice-subject" class="inline-block px-4 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-extrabold">قسم التدريبات العملية • MED26</div>
                <h2 class="text-xl sm:text-3xl font-black text-[var(--gold-bright)]">لا توجد تدريبات إلى الآن، سيتم إضافتها قريباً</h2>
                <div class="pt-2 flex flex-col sm:flex-row justify-center gap-3">
                    <button onclick="switchView('home')" class="gold-btn px-8 py-3.5 rounded-2xl text-sm font-black shadow-lg">⬅️ العودة للصفحة الرئيسية</button>
                    <a href="https://t.me/Med26JU_bot" target="_blank" class="pill-btn px-6 py-3.5 rounded-2xl text-xs font-bold flex justify-center items-center gap-2"><span>💬 بوت الدفعة:</span><span dir="ltr" class="kw-highlight">@Med26JU_bot</span></a>
                </div>
            </div>
        </section>

        <!-- 5. التدريب المخصص -->
        <section id="view-custom" class="${defView === 'custom' ? '' : 'hidden'} space-y-5">
            ${dhikrBar('dhikr-banner-custom')}
            <div class="app-card rounded-3xl p-5 sm:p-7 space-y-5">
                <div class="flex flex-wrap justify-between items-center gap-3 border-b border-[var(--border-color)] pb-4">
                    <div class="flex items-center gap-3"><img data-logo class="h-9 sm:h-11"><div><h2 class="text-lg sm:text-2xl font-black">🎯 إعداد التدريب السريع المخصص</h2><p class="text-xs sm:text-sm text-[var(--text-muted)]">اختر المواد، المعامل، والسنوات لتوليد اختبارك الخاص</p></div></div>
                    <button onclick="switchView('home')" class="pill-btn px-4 py-2 rounded-xl text-xs font-bold">⬅️ عودة للرئيسية</button>
                </div>
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div class="lg:col-span-7 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 space-y-2.5">
                        <h3 class="text-sm sm:text-base font-extrabold text-[var(--gold-bright)]">1. اختر المواد (Subjects):</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5" id="custom-subjects"></div>
                    </div>
                    <div id="custom-left-stacked-col" class="lg:col-span-5 flex flex-col gap-3.5">
                        <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 space-y-2.5">
                            <h3 class="text-sm sm:text-base font-extrabold text-[var(--gold-bright)]">2. مصدر الأسئلة (Category):</h3>
                            <div class="grid grid-cols-3 gap-2">
                                <label class="flex items-center gap-1.5 cursor-pointer font-bold text-xs bg-[var(--bg-card)] p-2.5 rounded-xl border border-[var(--border-color)]"><input type="radio" name="custom-cat" value="all" checked onchange="updateCustomCount()" class="accent-[#cfa96b]"> الكل</label>
                                <label class="flex items-center gap-1.5 cursor-pointer font-bold text-xs bg-[var(--bg-card)] p-2.5 rounded-xl border border-[var(--border-color)]"><input type="radio" name="custom-cat" value="compilation" onchange="updateCustomCount()" class="accent-[#cfa96b]"> التجميعات</label>
                                <label class="flex items-center gap-1.5 cursor-pointer font-bold text-xs bg-[var(--bg-card)] p-2.5 rounded-xl border border-[var(--border-color)]"><input type="radio" name="custom-cat" value="practice" onchange="updateCustomCount()" class="accent-[#cfa96b]"> التدريبات</label>
                            </div>
                        </div>
                        <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 space-y-2.5">
                            <h3 class="text-sm sm:text-base font-extrabold text-[var(--gold-bright)]">3. سنوات التجميعات (Years):</h3>
                            <div class="grid grid-cols-4 gap-2" id="custom-years">${yearsHtml}</div>
                        </div>
                        <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 space-y-2.5">
                            <h3 class="text-sm sm:text-base font-extrabold text-[var(--gold-bright)]">4. إعدادات الجلسة والمؤقت:</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div><label class="block text-[11px] text-[var(--text-muted)] mb-1 font-bold">نمط الأسئلة:</label><select id="custom-type" onchange="updateCustomCount()" class="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2 text-xs font-bold"><option value="all">الكل</option><option value="flashcard">مقالي</option><option value="mcq">اختيارات MCQ</option></select></div>
                                <div><label class="block text-[11px] text-[var(--text-muted)] mb-1 font-bold">عدد المحطات:</label><select id="custom-limit" class="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2 text-xs font-bold"><option value="999">جميع المحطات المطابقة</option><option value="18">18 محطة</option><option value="10">10 محطات</option><option value="25">25 محطة</option><option value="50">50 محطة</option></select></div>
                                <div><label class="block text-[11px] text-[var(--text-muted)] mb-1 font-bold">المؤقت:</label><select id="custom-timer" class="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2 text-xs font-bold"><option value="0">بدون مؤقت</option><option value="60">60 ثانية</option><option value="90">90 ثانية</option><option value="120">120 ثانية</option></select></div>
                            </div>
                            <div class="flex flex-wrap gap-3 pt-1">
                                <label class="flex items-center gap-1.5 cursor-pointer text-xs font-bold"><input type="checkbox" id="custom-shuffle" class="accent-[#cfa96b]"> ترتيب عشوائي للمحطات</label>
                                <label class="flex items-center gap-1.5 cursor-pointer text-xs font-bold"><input type="checkbox" id="custom-highyield" onchange="updateCustomCount()" class="accent-[#cfa96b]"> الأكثر تكراراً فقط</label>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="pt-4 border-t border-[var(--border-color)] flex flex-col sm:flex-row justify-between items-center gap-3">
                    <div class="text-sm font-bold">عدد المحطات المطابقة لاختياراتك: <span id="custom-match-count" class="text-xl font-black text-[var(--gold-bright)]">0</span></div>
                    <div class="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
                        <button onclick="launchCustomTraining()" class="w-full sm:w-auto gold-btn px-8 py-3 rounded-2xl text-sm font-black shadow-lg">🚀 ابدأ التدريب المخصص الآن</button>
                        <button onclick="launchCustomFriendChallenge()" class="w-full sm:w-auto pill-btn px-6 py-3 rounded-2xl text-sm font-black text-emerald-300 border-emerald-500/50">⚔️ تحدي صاحبي 1v1 بهذه الإعدادات</button>
                    </div>
                </div>
            </div>
        </section>

        <!-- 6. شاشة التدريب -->
        <section id="view-trainer" class="hidden space-y-3.5 sm:space-y-4">
            ${dhikrBar('dhikr-banner-trainer')}
            <div class="app-card rounded-2xl px-3.5 py-2.5 sm:p-4 flex flex-wrap justify-between items-center gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <button onclick="finishOrExitSession()" class="pill-btn px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold shrink-0">📊 إنهاء وتقرير</button>
                    <span id="trainer-title" class="text-xs sm:text-base md:text-lg font-black text-[var(--gold-bright)] truncate">تدريب</span>
                </div>
                <div id="streak-badge" class="hidden items-center gap-1.5 bg-gradient-to-r from-orange-600/30 to-amber-500/30 border border-amber-400 px-3 py-1 rounded-xl text-xs font-black text-amber-200"><span id="streak-text">🔥 سلسلة 3 صح!</span></div>
                <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                    <div id="exam-timer-box" class="hidden items-center gap-1.5 bg-amber-500/20 border border-amber-400 px-3 py-1 rounded-xl"><span id="exam-timer" class="text-sm sm:text-lg font-black text-amber-300">01:30</span></div>
                    <!-- أدوات راحة القراءة: تكبير/تصغير الخط (A-/A+) + تبديل تخطيط العرض للآيباد والبيسي -->
                    <div class="inline-flex items-center bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-0.5 gap-0.5" dir="ltr" title="حجم خط السؤال">
                        <button type="button" onclick="changeReaderFontScale(-1)" class="px-2 py-1 rounded-lg text-[11px] font-black hover:bg-[var(--bg-card)] text-[var(--text-main)]">A-</button>
                        <button type="button" id="reader-font-scale-badge" onclick="resetReaderFontScale()" class="px-1.5 py-1 rounded-lg text-[10px] font-bold text-[var(--gold-bright)] hover:bg-[var(--bg-card)] min-w-[36px] text-center" title="إعادة الحجم الافتراضي">100%</button>
                        <button type="button" onclick="changeReaderFontScale(1)" class="px-2 py-1 rounded-lg text-[11px] font-black hover:bg-[var(--bg-card)] text-[var(--text-main)]">A+</button>
                    </div>
                    <button id="trainer-layout-btn" type="button" onclick="toggleTrainerLayout()" title="تبديل موضع الصورة (بجانب السؤال أو فوقه)" class="hidden md:inline-flex pill-btn px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold items-center gap-1"><span id="trainer-layout-icon">◫</span><span id="trainer-layout-label">الصورة بجانب</span></button>
                    <button onclick="shareCurrentChallengeLink(false)" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold">⚔️ 1v1</button>
                    <button id="zen-mode-toggle-btn" type="button" onclick="toggleZenFocusMode()" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center gap-1"><span>🧘</span><span id="zen-btn-label" class="hidden sm:inline">التركيز</span></button>
                    <span id="question-counter" class="text-xs sm:text-sm font-extrabold bg-[var(--bg-secondary)] px-3 py-1.5 rounded-xl border border-[var(--border-color)]">1 / 18</span>
                    <button id="trainer-theme-btn" onclick="toggleTheme()" title="تبديل المظهر (داكن / AMOLED / فاتح)" class="pill-btn px-2.5 py-1.5 rounded-xl text-xs font-bold">🌙</button>
                </div>
            </div>

            <!-- شريط حالة تحدي 1v1 الحي أثناء الحل -->
            <div id="vs-live-banner" class="hidden rounded-2xl px-4 py-2.5 border border-emerald-400/50 bg-emerald-950/35 text-xs sm:text-sm font-extrabold text-emerald-200 flex flex-wrap justify-between items-center gap-2"></div>

            <div id="timeout-toast" class="hidden bg-red-600/95 border border-red-300 text-white px-4 py-2.5 rounded-2xl text-center text-xs sm:text-sm font-extrabold">🔔 انتهى وقت المحطة! أُضيف السؤال لقسم «مراجعة أخطائي».</div>
            <div id="srs-toast" class="hidden bg-amber-500/95 border border-amber-200 text-black px-4 py-2 rounded-2xl text-center text-xs font-extrabold">🔁 تمت جدولة هذه المحطة لتظهر لك مجدداً بعد قليل!</div>
            <div id="smart-mistake-toast" class="hidden"></div>

            <div id="station-navigator-wrap" class="app-card rounded-2xl px-3.5 py-2 flex items-center justify-between gap-3">
                <span class="text-xs font-black text-[var(--gold-bright)] shrink-0">🗺️ خريطة المحطات:</span>
                <div id="station-navigator-bar" class="flex items-center gap-1.5 overflow-x-auto py-1 flex-1" dir="ltr"></div>
                <div class="hidden sm:flex items-center gap-2 text-[10px] font-bold text-[var(--text-muted)] shrink-0">
                    <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block"></span>صحيحة</span>
                    <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block"></span>خاطئة</span>
                </div>
            </div>

            <div id="station-card" class="app-card rounded-3xl p-4 sm:p-7 md:p-9 flex flex-col justify-between">
                <img data-logo alt="" class="card-watermark">
                <div class="flex flex-wrap justify-between items-center gap-2 border-b border-[var(--border-color)] pb-3.5 z-10">
                    <div id="q-meta-badges" class="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span id="q-subject" class="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-black uppercase"></span>
                        <span id="q-lab" class="bg-[var(--bg-secondary)] border border-[var(--border-color)] px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-bold"></span>
                        <span id="q-year" class="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-extrabold"></span>
                        <span id="q-highyield" class="hidden bg-red-500/20 text-red-300 border border-red-400/40 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-extrabold">🔥 الأكثر تكراراً</span>
                        <span id="q-compilation-tag" class="bg-sky-500/20 text-sky-300 border border-sky-400/40 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-extrabold">📌 تجميعات سابقة</span>
                        <span id="station-mistake-banner" class="hidden"></span>
                    </div>
                    <div id="q-sim-hidden-badge" class="hidden items-center gap-2 bg-amber-500/15 border border-amber-400/40 text-amber-200 px-3 py-1 rounded-xl text-xs font-extrabold">🔒 محطة اختبار محاكي (تم إخفاء المادة واللاب لمنع حرق الإجابة)</div>
                    <div class="flex items-center gap-1.5 sm:gap-2">
                        <button id="bookmark-btn" onclick="toggleBookmarkCurrent()" class="pill-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1"><span id="bookmark-icon">☆</span><span class="hidden sm:inline">المفضلة</span></button>
                        <button onclick="copyStationLink()" class="pill-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1"><span>🔗</span><span id="copy-link-text" class="hidden sm:inline">نسخ رابط السؤال</span></button>
                        <img data-logo alt="MED26" class="h-7 sm:h-9 opacity-85 hidden sm:block">
                    </div>
                </div>

                <div id="station-body-grid" class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-7 my-4 sm:my-6 z-10 items-start">
                    <div class="order-1 lg:order-2 lg:col-span-5 flex flex-col items-center w-full" id="q-img-col">
                        <div id="img-wrapper" class="w-full bg-[var(--bg-secondary)] border-2 border-[var(--border-color)] rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 flex flex-col items-center justify-center relative">
                            <div id="loupe-container" class="relative w-full flex justify-center items-center overflow-hidden rounded-xl">
                                <img id="q-image" src="" alt="Specimen" loading="lazy" onclick="openZoomModal(this.src)" class="w-full h-52 sm:h-64 md:h-72 lg:h-80 object-contain rounded-xl cursor-zoom-in select-none">
                                <div id="magnifier-lens"></div>
                            </div>
                            <div class="mt-2.5 grid grid-cols-2 sm:flex flex-wrap justify-center gap-1.5 w-full">
                                <button id="loupe-toggle-btn" onclick="toggleLoupe()" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold">🔬 العدسة: إيقاف</button>
                                <button id="enhance-slide-btn" onclick="cycleSlideEnhancement()" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold">🔆 توضيح العينة</button>
                                <button onclick="rotateSpecimen()" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold">🔄 تدوير</button>
                                <button onclick="openZoomModal(document.getElementById('q-image').src)" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold">🔍 تكبير</button>
                                <button onclick="toggleFullSlide()" class="col-span-2 sm:col-span-1 pill-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold">📄 الشريحة كاملة</button>
                            </div>
                        </div>
                        <div id="no-sample-badge" class="hidden w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-8 text-center space-y-1">
                            <div class="text-lg sm:text-2xl font-black text-[var(--gold-bright)]">NO SAMPLE</div>
                            <p class="text-xs text-[var(--text-muted)]">سؤال نظري مباشر في الاختبار بدون صورة عينة مرفقة</p>
                        </div>
                    </div>

                    <div class="order-2 lg:order-1 lg:col-span-7 space-y-4 sm:space-y-5 w-full" id="q-text-col">
                        <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-6">
                            <div class="text-[11px] sm:text-xs text-[var(--gold-bright)] font-bold mb-1.5">STATION QUESTION:</div>
                            <h3 id="q-text" class="text-base sm:text-xl md:text-2xl font-extrabold leading-relaxed whitespace-pre-line text-left" dir="ltr"></h3>
                        </div>
                        <div id="mcq-container" class="hidden space-y-2.5" dir="ltr"></div>
                        <div id="flashcard-container" class="space-y-3.5">
                            <div id="typing-checker-box" class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-3 sm:p-4 space-y-2.5">
                                <div class="flex justify-between items-center"><span class="text-[11px] sm:text-xs font-extrabold text-[var(--gold-bright)]">✍️ المصحح التلقائي للإجابة (اختياري):</span><span class="text-[10px] text-[var(--text-muted)]">يتسامح مع الأخطاء الإملائية</span></div>
                                <div class="flex flex-col sm:flex-row gap-2" dir="ltr">
                                    <input type="text" id="user-typed-answer" onkeydown="if(event.key==='Enter'){event.preventDefault();checkTypedAnswer();}" placeholder="Type diagnosis or keywords here..." class="flex-1 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--gold-primary)]">
                                    <button onclick="checkTypedAnswer()" class="gold-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black shrink-0">تحقق من إجابتي ✔️</button>
                                </div>
                                <div id="typing-feedback" class="hidden text-xs sm:text-sm font-extrabold p-2.5 rounded-xl"></div>
                            </div>
                            <button id="reveal-btn" onclick="revealAnswer()" class="w-full gold-btn py-3.5 sm:py-4 rounded-2xl text-base sm:text-lg shadow-lg">👁️ إظهار الإجابة النموذجية</button>
                            <div id="answer-box" class="hidden bg-emerald-950/30 border-2 border-emerald-500/50 rounded-2xl p-4 sm:p-6 space-y-4">
                                <div class="flex flex-wrap justify-between items-center gap-2">
                                    <span class="text-xs font-extrabold text-emerald-400">MODEL ANSWER:</span>
                                    <button onclick="speakCurrentAnswer()" class="pill-btn px-3 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 text-[var(--gold-bright)] border-emerald-500/40"><span>🔊</span><span>استمع للنطق الطبي</span></button>
                                </div>
                                <div id="q-answer" class="text-base sm:text-lg md:text-xl font-bold leading-relaxed text-left" dir="ltr"></div>
                                <div id="flashcard-srs-controls" class="pt-3 border-t border-emerald-500/30 space-y-2">
                                    <div class="text-[11px] text-[var(--text-muted)] font-bold text-center">قيّم إجابتك للبطاقة (المراجعة المتباعدة وبنك الأخطاء):</div>
                                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <button onclick="handleSpacedRepetition('easy')" class="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-2.5 px-3 rounded-xl text-xs sm:text-sm">🟢 عرفته صح (أتقنته)</button>
                                        <button onclick="handleSpacedRepetition('medium')" class="bg-amber-600 hover:bg-amber-500 text-white font-extrabold py-2.5 px-3 rounded-xl text-xs sm:text-sm">🟡 متوسط (أعده آخر الجلسة)</button>
                                        <button onclick="handleSpacedRepetition('hard')" class="bg-red-600 hover:bg-red-500 text-white font-extrabold py-2.5 px-3 rounded-xl text-xs sm:text-sm">🔴 صعب / راجعني فيه</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div id="team-note-box" class="hidden bg-amber-500/10 border border-amber-500/40 rounded-2xl p-3.5 text-xs sm:text-sm text-amber-200 leading-relaxed">
                            <strong>💡 تنبيه فريق العملي (Practical Team Note):</strong><p id="team-note-text" class="mt-1"></p>
                        </div>
                        <div class="bg-[var(--bg-secondary)]/90 border border-[var(--border-color)] rounded-2xl p-3.5 space-y-2">
                            <div class="flex justify-between items-center">
                                <label for="station-personal-note" class="text-xs font-extrabold text-[var(--gold-bright)]">📝 ملاحظتي وربطتي الخاصة على هذه الشريحة:</label>
                                <span id="note-saved-indicator" class="text-[10px] text-emerald-400 font-bold opacity-0 transition-opacity duration-300">تم الحفظ تلقائياً ✓</span>
                            </div>
                            <textarea id="station-personal-note" rows="2" oninput="savePersonalNote()" placeholder="اكتب علامتك الخاصة لربط هذه العينة وتذكرها فوراً في الاختبار (تُحفظ تلقائياً في جهازك)..." class="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--gold-primary)] resize-none"></textarea>
                        </div>
                    </div>
                </div>

                <div class="space-y-3 pt-4 border-t border-[var(--border-color)] z-10">
                    <div class="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                        <div id="station-card-nav-btns" class="grid grid-cols-2 sm:flex gap-2.5 w-full sm:w-auto">
                            <button onclick="prevQuestion()" class="pill-btn px-4 py-3 sm:px-6 rounded-xl text-xs sm:text-sm font-extrabold text-center">➡️ المحطة السابقة</button>
                            <button onclick="nextQuestion()" class="gold-btn px-4 py-3 sm:px-8 rounded-xl text-xs sm:text-sm font-extrabold text-center">المحطة التالية ⬅️</button>
                        </div>
                        <div class="flex flex-wrap justify-between sm:justify-end items-center gap-2.5">
                            <a href="https://t.me/Med26JU_bot" target="_blank" class="w-full sm:w-auto bg-[var(--bg-secondary)] border border-[var(--border-color)] px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex justify-center items-center gap-1.5"><span>💬 بوت الدفعة:</span><span dir="ltr" class="kw-highlight">@Med26JU_bot</span></a>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- 7. لوحة المتصدرين -->
        <section id="view-scoreboard" class="${defView === 'scoreboard' ? '' : 'hidden'} space-y-5">
            ${dhikrBar('dhikr-banner-scoreboard')}
            <div class="app-card rounded-3xl p-5 sm:p-8 space-y-6 border-2 border-[var(--gold-primary)]">
                <div class="flex flex-wrap justify-between items-center gap-3 border-b border-[var(--border-color)] pb-4">
                    <div class="flex items-center gap-3"><span class="text-3xl">🔥</span><div><h2 class="text-xl sm:text-3xl font-black text-[var(--gold-bright)]">لوحة المتصدرين | MED26 Score Board</h2><p class="text-xs sm:text-sm text-[var(--text-muted)]">أفضل 10 طلاب في الدفعة (حسابك المحفوظ: <strong id="sb-current-user" class="text-white">${savedUser}</strong>)</p></div></div>
                    <div class="flex gap-2"><button onclick="changeUsernamePrompt()" class="pill-btn px-3.5 py-2 rounded-xl text-xs font-bold">✏️ تغيير اسمي</button><button onclick="switchView('home')" class="pill-btn px-4 py-2 rounded-xl text-xs font-bold">⬅️ عودة</button></div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 w-full" id="scoreboard-four-lists"></div>
            </div>
        </section>

    </main>

    <!-- شريط تنقّل سفلي ثابت داخل شاشة الأسئلة للجوال والآيباد (طولي وعرضي) -->
    <div id="mobile-trainer-sticky-bar" class="hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--bg-secondary)]/95 border-t border-[var(--border-color)] px-3 sm:px-6 pt-2.5 shadow-2xl">
        <div class="w-full max-w-3xl mx-auto flex items-center gap-2 sm:gap-3">
            <button onclick="prevQuestion()" class="flex-1 pill-btn py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-black text-center"><span class="sm:hidden">➡️ السابق</span><span class="hidden sm:inline">➡️ المحطة السابقة</span></button>
            <button id="mob-sticky-fav-btn" onclick="toggleBookmarkCurrent()" class="pill-btn px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-xl text-sm sm:text-base font-black shrink-0" title="المفضلة"><span id="mob-sticky-fav-icon">☆</span></button>
            <button onclick="nextQuestion()" class="flex-1 gold-btn py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-black text-center"><span class="sm:hidden">التالي ⬅️</span><span class="hidden sm:inline">المحطة التالية ⬅️</span></button>
        </div>
    </div>

    <div id="print-pdf-container" dir="rtl"></div>

    <!-- نافذة تكبير العينات المطوّرة بالقرص والسحب (Pinch-to-Zoom & Pan) -->
    <div id="zoom-modal" class="fixed inset-0 bg-black/95 z-[150] hidden flex-col">
        <div class="flex items-center justify-between px-3 py-2.5 bg-black/75 border-b border-white/10 z-20 shrink-0" dir="ltr">
            <div class="flex items-center gap-1.5">
                <button type="button" onclick="adjustZoomScale(-0.4)" class="pill-btn px-3 py-1 rounded-xl text-xs font-black text-white">➖</button>
                <span id="zoom-scale-label" class="text-xs font-black text-amber-300 min-w-[46px] text-center">100%</span>
                <button type="button" onclick="adjustZoomScale(0.4)" class="pill-btn px-3 py-1 rounded-xl text-xs font-black text-white">➕</button>
                <button type="button" onclick="resetZoomTransform()" class="pill-btn px-2.5 py-1 rounded-xl text-[11px] font-bold text-slate-200">إعادة ضبط</button>
            </div>
            <button type="button" onclick="closeZoomModal()" class="px-3.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black">إغلاق ✕</button>
        </div>
        <div id="zoom-stage" class="flex-1">
            <img id="zoom-img" src="" alt="Zoomed Specimen" class="max-w-[96vw] max-h-[84vh] object-contain rounded-xl border border-[var(--gold-primary)]/60">
        </div>
        <div class="text-center py-1.5 text-[10px] text-slate-400 font-bold bg-black/70 shrink-0">كبّر بإصبعين أو بعجلة الفأرة • اسحب لتحريك العينة • نقرتين للتكبير السريع</div>
    </div>

    <button id="ai-floating-btn" onclick="openAiTutor()" title="اسأل المناضل (AI)" class="fixed left-3 sm:left-5 bottom-4 md:bottom-6 z-40 gold-btn px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2 text-xs sm:text-sm font-black">
        <span class="text-base sm:text-lg">🤖</span><span class="ai-btn-label">اسأل المناضل (AI)</span>
    </button>

    <aside id="ai-tutor-drawer" class="drawer-closed fixed top-0 left-0 h-[100dvh] w-[92vw] sm:w-[420px] z-[90] bg-[var(--bg-card)] border-r-2 border-[var(--gold-primary)] shadow-2xl flex flex-col justify-between">
        <div class="p-4 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] flex justify-between items-center">
            <div class="flex items-center gap-2.5">
                <div class="w-10 h-10 rounded-2xl gold-btn flex items-center justify-center text-xl shadow">🤖</div>
                <div><h3 class="font-black text-sm text-[var(--gold-bright)]">المناضل | مساعد MED26 الذكي</h3><p id="ai-current-station-label" class="text-[11px] text-[var(--text-muted)] font-bold truncate max-w-[210px]">جاهز لأسئلتك اليدوية</p></div>
            </div>
            <div class="flex items-center gap-1.5">
                <button onclick="configureUserApiKey()" class="pill-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold" title="إعدادات الذكاء الاصطناعي">⚙️</button>
                <button onclick="closeAiTutor()" class="pill-btn px-3 py-1.5 rounded-xl text-xs font-extrabold">✕</button>
            </div>
        </div>
        <div id="ai-chat-messages" class="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs sm:text-sm leading-relaxed"></div>
        <div class="p-3 bg-[var(--bg-secondary)]/95 border-t border-[var(--border-color)] space-y-2">
            <div class="grid grid-cols-2 gap-1.5 hidden"></div>
            <div class="flex gap-1.5">
                <input type="text" id="ai-custom-input" onkeydown="if(event.key==='Enter'){event.preventDefault();sendCustomAiMessage();}" placeholder="اسأل المناضل أي سؤال..." class="flex-1 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--gold-primary)]">
                <button onclick="sendCustomAiMessage()" class="gold-btn px-4 py-2 rounded-xl text-xs font-black shrink-0">إرسال</button>
            </div>
        </div>
    </aside>

    <div id="med26-pomo-widget" dir="rtl" class="${pomoHidden} fixed bottom-4 right-4 z-[110] select-none">
        <div id="pomo-collapsed" onclick="document.getElementById('pomo-expanded').classList.remove('hidden');this.classList.add('hidden');" class="cursor-pointer flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900/95 border-2 border-amber-500/70 shadow-xl">
            <span class="text-base leading-none">🍅</span><span id="pomo-mini-time" class="font-mono font-black text-sm text-amber-300">${formatPomoTime(pomoTimeLeft)}</span><span class="pomo-mob-hide text-[11px] font-bold text-slate-200">بومودورو</span>
            <button id="pomo-quick-dismiss-btn" type="button" onclick="event.stopPropagation();hidePomodoroWidget();" class="mr-1 w-5 h-5 rounded-full bg-rose-500/25 hover:bg-rose-500 text-rose-200 text-[10px] font-black flex items-center justify-center">✕</button>
        </div>
        <div id="pomo-expanded" class="hidden w-72 bg-slate-900/95 border-2 border-amber-500/60 rounded-2xl p-3.5 shadow-2xl text-white">
            <div class="flex justify-between items-center pb-2 border-b border-slate-700/80">
                <span class="font-black text-xs text-amber-400">🍅 مؤقت المذاكرة</span>
                <div class="flex gap-1">
                    <button onclick="document.getElementById('pomo-expanded').classList.add('hidden');document.getElementById('pomo-collapsed').classList.remove('hidden');" class="text-slate-300 text-xs font-black px-2 py-0.5 rounded bg-slate-800">تصغير _</button>
                    <button onclick="hidePomodoroWidget()" class="text-rose-300 text-[11px] font-black px-2 py-0.5 rounded bg-rose-950/80 border border-rose-500/40">إخفاء ✕</button>
                </div>
            </div>
            <div class="text-center my-3">
                <div id="pomo-main-time" class="font-mono text-3xl font-black text-amber-300">${formatPomoTime(pomoTimeLeft)}</div>
                <div class="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden"><div id="pomo-prog-bar" class="bg-amber-400 h-full" style="width:0%"></div></div>
            </div>
            <div class="flex gap-1.5 mb-2.5">
                <button id="pomo-toggle-btn" onclick="togglePomoTimer()" class="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs">▶ ابدأ المؤقت</button>
                <button onclick="setPomoCustomMinutes(document.getElementById('pomo-custom-input').value, pomoMode)" class="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 font-bold text-xs">🔄 إعادة</button>
            </div>
            <div class="grid grid-cols-4 gap-1 mb-2 text-[11px] font-bold">
                <button onclick="setPomoCustomMinutes(25,'focus')" class="py-1 rounded-lg bg-slate-800 border border-slate-700">25 د</button>
                <button onclick="setPomoCustomMinutes(45,'focus')" class="py-1 rounded-lg bg-slate-800 border border-slate-700">45 د</button>
                <button onclick="setPomoCustomMinutes(60,'focus')" class="py-1 rounded-lg bg-slate-800 border border-slate-700">60 د</button>
                <button onclick="setPomoCustomMinutes(parseInt(localStorage.getItem('med26_pomo_break_min')||'5',10),'break')" class="py-1 rounded-lg bg-emerald-950/80 border border-emerald-700/60 text-emerald-300">☕ راحة</button>
            </div>
            <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs">
                <span class="text-slate-400 font-bold">تخصيص (بالدقائق):</span>
                <input id="pomo-custom-input" type="number" min="1" max="240" value="${Math.floor(pomoTimeLeft / 60)}" onchange="setPomoCustomMinutes(this.value,'focus')" class="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-center font-black text-amber-300">
            </div>
        </div>
    </div>

    <div id="live-cohort-toast" dir="rtl" class="bg-[var(--bg-card)] border-2 border-[var(--gold-primary)] rounded-2xl p-3.5 shadow-2xl flex items-center gap-3">
        <div id="cohort-toast-icon" class="w-10 h-10 rounded-xl gold-btn flex items-center justify-center text-lg shrink-0">🔥</div>
        <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-2"><span class="text-[10px] font-black text-emerald-400">نبض الدفعة الحي</span><button onclick="hideCohortToast()" class="text-[10px] text-[var(--text-muted)] font-black">✕</button></div>
            <p id="cohort-toast-text" class="text-xs font-extrabold text-[var(--text-main)] truncate mt-0.5"></p>
        </div>
    </div>

    <footer class="border-t border-[var(--border-color)] bg-[var(--bg-secondary)] pt-3 pb-5 mt-10 relative z-10 space-y-3">
        <div class="footer-marquee-wrap"><div class="footer-marquee-track"><div class="flex items-center whitespace-nowrap">${marqueeHtml}</div><div class="flex items-center whitespace-nowrap">${marqueeHtml}</div></div></div>
        <div class="max-w-[1440px] w-[95%] mx-auto flex flex-col sm:flex-row justify-between items-center gap-3 text-center sm:text-right pt-1">
            <div class="flex items-center gap-2.5"><img data-logo alt="MED26 Logo" class="h-8 sm:h-10 object-contain"><span class="text-xs sm:text-sm font-black text-[var(--text-muted)]">MED26 JAZAN UNIVERSITY • FOUNDATION 2 OSPE</span></div>
            <div class="flex flex-wrap justify-center items-center gap-3">
                <a href="https://t.me/Med26JU_bot" target="_blank" class="pill-btn px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5"><span>بوت الدفعة:</span><span dir="ltr" class="kw-highlight">@Med26JU_bot</span></a>
                <div dir="ltr" class="text-xs sm:text-sm font-black text-[var(--text-main)]">Done by <span class="kw-highlight">Lester Crest</span></div>
            </div>
        </div>
    </footer>`;

    updateThemeLabelsUI(localStorage.getItem('med26_theme_mode') || 'dark');
    updateBgMotionLabelsUI(getBgMotionEnabled());
})();
// ================= 2. المؤثرات الصوتية والنطق الطبي =================
function playToneSequence(freqs, type = 'sine', vol = 0.14, step = 0.08, dur = 0.24) {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        freqs.forEach((f, i) => {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.type = type; osc.frequency.setValueAtTime(f, ctx.currentTime + i * step);
            gain.gain.setValueAtTime(vol, ctx.currentTime + i * step);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * step + dur);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(ctx.currentTime + i * step); osc.stop(ctx.currentTime + i * step + dur + 0.02);
        });
    } catch (e) {}
}
function playOspeBell() { playToneSequence([880, 1318.5], 'sine', 0.3, 0.12, 0.9); }
function playExamStartSound() { playToneSequence([523.25, 659.25, 783.99, 1046.5], 'triangle', 0.13, 0.08, 0.22); }
function playExamFinishSound() { playToneSequence([523.25, 659.25, 783.99, 1046.5, 1318.5], 'sine', 0.15, 0.09, 0.35); }
function playPomoStartSound() { playToneSequence([440, 659.25, 880], 'sine', 0.12, 0.09, 0.22); }

function speakMedicalText(rawHtml) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const tmp = document.createElement('div'); tmp.innerHTML = rawHtml || '';
    const kws = Array.from(tmp.querySelectorAll('.kw-highlight')).map(el => el.innerText.trim());
    const txt = (kws.length ? kws.join('. ') : tmp.innerText).replace(/[\u0600-\u06FF]/g, '').replace(/[0-9]+\)|•|-/g, ' ').replace(/\s+/g, ' ').trim();
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'en-US'; u.rate = 0.86;
    window.speechSynthesis.speak(u);
}
function speakCurrentAnswer() { if (currentList[currentIndex]) speakMedicalText(currentList[currentIndex].a); }

// ================= 3. العد التنازلي + الشعار + الأذكار + تبديل المظهر (3 أوضاع) =================
function updateExamCountdown() {
    const dEl = document.getElementById('cd-days');
    if (!dEl) return;
    const diff = Math.max(0, new Date(FIXED_EXAM_DATE).getTime() - Date.now());
    dEl.innerText = String(Math.floor(diff / 86400000)).padStart(2, '0');
    document.getElementById('cd-hours').innerText = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
    document.getElementById('cd-mins').innerText = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    document.getElementById('cd-secs').innerText = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
}
setInterval(updateExamCountdown, 1000); updateExamCountdown();

function loadTransparentLogo() {
    const src = (document.body.dataset.track === 'theory') ? 'logo-theory.png' : 'logo.png';
    globalLogoDataUrl = src;
    document.querySelectorAll('img[data-logo]').forEach(el => {
        el.decoding = 'async';
        el.onerror = function() { if (!this.dataset.fb) { this.dataset.fb = '1'; this.src = 'logo.png'; } };
        el.src = src;
    });
}
loadTransparentLogo();

function rotateGlobalAdhkar() {
    currentDhikrIdx = (currentDhikrIdx + 1) % MED26_ADHKAR_LIST.length;
    const text = MED26_ADHKAR_LIST[currentDhikrIdx];
    document.querySelectorAll('.live-dhikr-text').forEach(el => {
     el.innerText = text;
     if (el.parentElement) el.parentElement.title = text;
 });
}
setInterval(rotateGlobalAdhkar, 7000);

function incrementTasbeehCounter(btnEl, key) {
    const span = btnEl.querySelector('.tasbeeh-count');
    const val = parseInt(localStorage.getItem(`med26_tasbeeh_${key}`) || '0', 10) + 1;
    localStorage.setItem(`med26_tasbeeh_${key}`, String(val));
    if (span) span.innerText = val;
}

function toggleTheme() {
    const cur = localStorage.getItem('med26_theme_mode') || 'dark';
    const next = cur === 'dark' ? 'amoled' : cur === 'amoled' ? 'light' : 'dark';
    applyThemeMode(next);
}

// ================= 4. أدوات العينة + تكبير بالقرص والسحب (Pinch-to-Zoom) =================
function rotateSpecimen() {
    currentRotation = (currentRotation + 90) % 360;
    const img = document.getElementById('q-image');
    if (img) img.style.transform = `rotate(${currentRotation}deg)`;
}
function cycleSlideEnhancement() {
    enhanceLevel = (enhanceLevel + 1) % 3;
    const img = document.getElementById('q-image'), btn = document.getElementById('enhance-slide-btn');
    if (!img || !btn) return;
    img.classList.remove('enhanced-slide-lvl1', 'enhanced-slide-lvl2');
    if (enhanceLevel === 1) { img.classList.add('enhanced-slide-lvl1'); btn.innerText = '🔆 توضيح: متوسط'; btn.classList.add('active'); }
    else if (enhanceLevel === 2) { img.classList.add('enhanced-slide-lvl2'); btn.innerText = '🔆 توضيح: عالي'; btn.classList.add('active'); }
    else { btn.innerText = '🔆 توضيح العينة'; btn.classList.remove('active'); }
}
function toggleLoupe() {
    loupeActive = !loupeActive;
    const btn = document.getElementById('loupe-toggle-btn'), lens = document.getElementById('magnifier-lens');
    if (btn) { btn.innerText = loupeActive ? '🔬 العدسة: مفعّلة' : '🔬 العدسة: إيقاف'; btn.classList.toggle('active', loupeActive); }
    if (!loupeActive && lens) lens.style.display = 'none';
}

var zoomState = { scale: 1, x: 0, y: 0, dragging: false, sx: 0, sy: 0, startX: 0, startY: 0, pinchDist: 0, pinchScale: 1, lastTap: 0 };

function applyZoomTransform(noAnim = false) {
    const img = document.getElementById('zoom-img'), lbl = document.getElementById('zoom-scale-label');
    if (!img) return;
    if (zoomState.scale <= 1) { zoomState.scale = 1; zoomState.x = 0; zoomState.y = 0; }
    img.classList.toggle('zoom-dragging', noAnim);
    img.style.transform = `translate3d(${zoomState.x}px, ${zoomState.y}px, 0) scale(${zoomState.scale})`;
    if (lbl) lbl.innerText = `${Math.round(zoomState.scale * 100)}%`;
}
function adjustZoomScale(delta) {
    zoomState.scale = Math.max(1, Math.min(4.5, +(zoomState.scale + delta).toFixed(2)));
    applyZoomTransform(false);
}
function resetZoomTransform() {
    zoomState.scale = 1; zoomState.x = 0; zoomState.y = 0;
    applyZoomTransform(false);
}

(function bindSpecimenAndZoomInteractions() {
    const img = document.getElementById('q-image'), lens = document.getElementById('magnifier-lens'), lc = document.getElementById('loupe-container');
    if (lc && img && lens) {
        const move = (e) => {
            if (!loupeActive) return;
            e.preventDefault();
            const r = img.getBoundingClientRect();
            const cx = e.touches ? e.touches[0].clientX : e.clientX, cy = e.touches ? e.touches[0].clientY : e.clientY;
            const x = cx - r.left, y = cy - r.top;
            if (x < 0 || y < 0 || x > r.width || y > r.height) { lens.style.display = 'none'; return; }
            lens.style.display = 'block';
            lens.style.backgroundImage = `url('${img.src}')`;
            lens.style.backgroundSize = `${r.width * 2.4}px ${r.height * 2.4}px`;
            lens.style.left = `${x - 75}px`; lens.style.top = `${y - 75}px`;
            lens.style.backgroundPosition = `-${x * 2.4 - 75}px -${y * 2.4 - 75}px`;
        };
        lc.addEventListener('mousemove', move); lc.addEventListener('touchmove', move, { passive: false });
        lc.addEventListener('mouseleave', () => lens.style.display = 'none'); lc.addEventListener('touchend', () => lens.style.display = 'none');
    }

    const stage = document.getElementById('zoom-stage'), zImg = document.getElementById('zoom-img');
    if (stage && zImg) {
        const dist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

        stage.addEventListener('wheel', (e) => {
            e.preventDefault();
            adjustZoomScale(e.deltaY < 0 ? 0.3 : -0.3);
        }, { passive: false });

        zImg.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            if (zoomState.scale > 1.2) resetZoomTransform();
            else { zoomState.scale = 2.4; applyZoomTransform(false); }
        });

        stage.addEventListener('mousedown', (e) => {
            if (e.target === stage && zoomState.scale <= 1) { closeZoomModal(); return; }
            if (zoomState.scale <= 1) return;
            e.preventDefault();
            zoomState.dragging = true;
            zoomState.sx = e.clientX; zoomState.sy = e.clientY;
            zoomState.startX = zoomState.x; zoomState.startY = zoomState.y;
        });
        window.addEventListener('mousemove', (e) => {
            if (!zoomState.dragging) return;
            zoomState.x = zoomState.startX + (e.clientX - zoomState.sx);
            zoomState.y = zoomState.startY + (e.clientY - zoomState.sy);
            applyZoomTransform(true);
        });
        window.addEventListener('mouseup', () => {
            if (zoomState.dragging) { zoomState.dragging = false; applyZoomTransform(false); }
        });

        stage.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2) {
                zoomState.dragging = false;
                zoomState.pinchDist = dist(e.touches[0], e.touches[1]);
                zoomState.pinchScale = zoomState.scale;
            } else if (e.touches.length === 1) {
                const now = Date.now();
                if (now - zoomState.lastTap < 280) {
                    if (zoomState.scale > 1.2) resetZoomTransform();
                    else { zoomState.scale = 2.4; applyZoomTransform(false); }
                    zoomState.lastTap = 0;
                    return;
                }
                zoomState.lastTap = now;
                if (zoomState.scale > 1) {
                    zoomState.dragging = true;
                    zoomState.sx = e.touches[0].clientX; zoomState.sy = e.touches[0].clientY;
                    zoomState.startX = zoomState.x; zoomState.startY = zoomState.y;
                }
            }
        }, { passive: true });

        stage.addEventListener('touchmove', (e) => {
            if (e.touches.length === 2 && zoomState.pinchDist > 0) {
                e.preventDefault();
                const ratio = dist(e.touches[0], e.touches[1]) / zoomState.pinchDist;
                zoomState.scale = Math.max(1, Math.min(4.5, zoomState.pinchScale * ratio));
                applyZoomTransform(true);
            } else if (e.touches.length === 1 && zoomState.dragging) {
                e.preventDefault();
                zoomState.x = zoomState.startX + (e.touches[0].clientX - zoomState.sx);
                zoomState.y = zoomState.startY + (e.touches[0].clientY - zoomState.sy);
                applyZoomTransform(true);
            }
        }, { passive: false });

        stage.addEventListener('touchend', () => {
            zoomState.dragging = false;
            zoomState.pinchDist = 0;
            applyZoomTransform(false);
        }, { passive: true });
    }

    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
        const h = document.getElementById('main-header');
        if (!h || h.classList.contains('hidden')) return;
        h.classList.toggle('header-hidden', window.scrollY > lastY && window.scrollY > 90);
        lastY = window.scrollY;
    }, { passive: true });

    document.addEventListener('click', e => {
        const w = document.getElementById('my-tools-dropdown-wrap'), m = document.getElementById('my-tools-menu');
        if (w && m && !w.contains(e.target)) m.classList.add('hidden');
        const mw = document.getElementById('mob-tools-dropdown-wrap'), mm = document.getElementById('mob-tools-menu');
        if (mw && mm && !mw.contains(e.target)) mm.classList.add('hidden');
    });
})();

// ================= 5. الإحصائيات والرتبة واستئناف الجلسة ومحطة اليوم =================
function getMyDeviceToken() {
    let t = localStorage.getItem('med26_device_token');
    if (!t) { t = String(Math.floor(1000 + Math.random() * 9000)); localStorage.setItem('med26_device_token', t); }
    return t;
}
function getTotalSolvedCount() {
    const saved = parseInt(localStorage.getItem('med26_total_solved_count') || '0', 10);
    const actual = Math.max(saved, masteredIds.length);
    if (actual !== saved) localStorage.setItem('med26_total_solved_count', String(actual));
    return actual;
}
function incrementTotalSolvedCount() {
    const next = getTotalSolvedCount() + 1;
    localStorage.setItem('med26_total_solved_count', String(next));
    return next;
}
function getStudentRankInfo(n) {
    if (n >= 60) return { title: 'أسطورة الـ OSPE', icon: '👑', color: 'text-amber-300 border-amber-400/60 bg-amber-500/20' };
    if (n >= 30) return { title: 'متألق', icon: '🔥', color: 'text-orange-300 border-orange-400/50 bg-orange-500/15' };
    if (n >= 10) return { title: 'متمكن', icon: '⚡', color: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15' };
    return { title: 'مبتدئ', icon: '🌱', color: 'text-sky-300 border-sky-400/40 bg-sky-500/15' };
}
function updateStatsUI() {
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    const trackMistakeCnt = getTrackMistakeQuestions().length;
    setT('stat-total', questionsDB.length); setT('stat-mastered', masteredIds.length);
    setT('stat-mistakes', trackMistakeCnt); setT('stat-bookmarks', bookmarkIds.length);
    setT('home-mini-total', questionsDB.length); setT('home-mini-mastered', masteredIds.length);
    setT('home-mini-mistakes', trackMistakeCnt);
    setT('mistake-count-btn', trackMistakeCnt); setT('fav-count-btn', bookmarkIds.length); setT('mob-fav-count', bookmarkIds.length);
    setT('nav-mistakes-badge', trackMistakeCnt); setT('mob-top-mistake-count', trackMistakeCnt);

    const solved = getTotalSolvedCount(), rank = getStudentRankInfo(solved), user = localStorage.getItem('med26_username') || 'طالب MED26';
    const topB = document.getElementById('top-user-badge');
    if (topB) topB.innerHTML = `<span>👤</span><span id="top-username-text" class="text-[var(--gold-bright)] font-black">${user}</span><span class="px-2 py-0.5 rounded-full text-[10px] font-black border ${rank.color}">${rank.icon} ${rank.title}</span>`;
    setT('bento-welcome-name', user);
    const hr = document.getElementById('bento-welcome-rank');
    if (hr) { hr.className = `px-2.5 py-0.5 rounded-full text-[11px] font-black border ${rank.color}`; hr.innerText = `${rank.icon} ${rank.title}`; }

    const bestS = Math.max(parseInt(localStorage.getItem('med26_best_streak') || '0', 10), currentStreak);
    setT('hero-quick-streak', `🔥 ${bestS} متتالية`);
    const uLow = user.toLowerCase();
    let players = Array.isArray(globalLivePlayers) ? globalLivePlayers.filter(p => p && p.name && typeof p.solved === 'number') : [];
    players.sort((a, b) => (b.solved || 0) - (a.solved || 0));
    const rIdx = players.findIndex(p => (p.name || '').toLowerCase() === uLow);
    setT('hero-quick-rank', rIdx !== -1 ? `🏆 المركز #${rIdx + 1}` : (solved > 0 ? '🏆 المركز #1' : '🏆 ابدأ لتتصدر'));

    const times = players.map(p => p.bestTime).filter(t => typeof t === 'number' && t > 0);
    const myT = parseInt(localStorage.getItem('med26_best_sim_time') || '0', 10);
    if (myT > 0) times.push(myT);
    const bestT = times.length ? Math.min(...times) : 135;
    setT('gamemode-fastest-time', `⚡ أسرع وقت مسجل في الدفعة: ${String(Math.floor(bestT / 60)).padStart(2, '0')}:${String(bestT % 60).padStart(2, '0')} دقيقة`);
}
function updateSubjectCardsLabColors() { fixTheorySubjectCardTopBorders(); }
function updateStreakUI() {
    const sc = document.getElementById('station-card');
    if (sc) {
        sc.classList.remove('streak-glow-1', 'streak-glow-2', 'streak-glow-3');
        if (currentStreak >= 15) sc.classList.add('streak-glow-3');
        else if (currentStreak >= 10) sc.classList.add('streak-glow-2');
        else if (currentStreak >= 5) sc.classList.add('streak-glow-1');
    }
    const b = document.getElementById('streak-badge'), t = document.getElementById('streak-text');
    if (!b || !t) return;
    if (currentStreak >= 3) {
        const title = currentStreak >= 15 ? 'أسطورة MED26 💎' : currentStreak >= 12 ? 'دكتور المستقبل 👑' : currentStreak >= 9 ? 'وحش العملي 🌟' : currentStreak >= 6 ? 'تركيز عالي ⚡' : 'بداية قوية!';
        t.innerText = `🔥 ${currentStreak} إجابات صحيحة متتالية • ${title}`;
        b.classList.remove('hidden'); b.classList.add('flex');
    } else { b.classList.add('hidden'); b.classList.remove('flex'); }
}
function saveLastSessionState() {
    if (document.getElementById('view-trainer')?.classList.contains('hidden') || !currentList[currentIndex]) return;
    const q = currentList[currentIndex];
    localStorage.setItem('med26_last_session', JSON.stringify({ title: document.getElementById('trainer-title')?.innerText || q.subject, subject: q.subject, lab: q.lab, stationId: q.id, index: currentIndex, ids: currentList.map(i => i.id), savedAt: Date.now() }));
    updateContinueSessionBtnUI();
}
function updateContinueSessionBtnUI() {
    const sub = document.getElementById('continue-session-subtext');
    if (!sub) return;
    try {
        const st = JSON.parse(localStorage.getItem('med26_last_session') || 'null');
        if (st && st.ids?.length) { sub.innerText = `${st.subject} • ${st.lab} (${(st.index || 0) + 1}/${st.ids.length})`; return; }
    } catch (e) {}
    sub.innerText = 'ابدأ بالمحطات الأكثر تكراراً';
}
function resumeLastSession() {
    try {
        const st = JSON.parse(localStorage.getItem('med26_last_session') || 'null');
        const list = (st?.ids || []).map(id => questionsDB.find(q => q.id === id)).filter(Boolean);
        if (list.length) {
            activeVsOpponent = null; is1v1CreatorMode = false;
            currentList = list; currentIndex = Math.min(st.index || 0, list.length - 1);
            isExamSimulator = false; isBlitzMode = false; activeTimerSeconds = 0; sessionResults = {}; sessionStartTime = Date.now();
            document.getElementById('trainer-title').innerText = st.title || 'استئناف الجلسة';
            switchView('trainer'); updateVsLiveBanner(); renderQuestion(); return;
        }
    } catch (e) {}
    startTraining({ highYield: true });
}
function pickRandomSpotOfTheDay(forceRandom = false) {
    const pool = questionsDB.filter(q => !q.noSample);
    if (!pool.length) return;
    currentSpotStation = forceRandom ? pool[Math.floor(Math.random() * pool.length)] : pool[(new Date().getDate() + new Date().getMonth() * 31) % pool.length];
    const q = currentSpotStation, img = document.getElementById('spot-day-img'), qEl = document.getElementById('spot-day-q');
    if (!img || !qEl) return;
    if (q.customImage) { img.onerror = null; img.style.display = ''; img.src = q.customImage; }
    else { setSlideSource(img, q.page, q.slot || 0, false); }
    document.getElementById('spot-day-sub').innerText = `${q.subject} • ${q.lab} (${q.year})`;
    qEl.innerText = q.q;
    const ans = document.getElementById('spot-day-ans'); ans.innerHTML = q.a; ans.classList.add('hidden');
    document.getElementById('spot-day-reveal-btn')?.classList.remove('hidden');
}

// ================= 6. التنقل والروابط الذكية (يدعم روابط 1v1 المشفّرة) =================
function getCurrentFileName() { return (window.location.pathname.split('/').pop() || 'index.html').toLowerCase(); }
function switchView(view, skipHistoryPush = false) {
    if (window.MED26_MULTIPAGE_MODE && !skipHistoryPush && MULTI_PAGE_FILES[view]) {
        const target = MULTI_PAGE_FILES[view], cur = getCurrentFileName();
        if (cur !== target && !(cur === '' && target === 'index.html')) { window.location.href = target; return; }
    }
    if (view === 'anki' || view === 'anki-player') { openAnkiPage(); return; }
    const isTrainer = view === 'trainer';
    if (!isTrainer) toggleZenFocusMode(false);
    document.body.classList.toggle('in-trainer-view', isTrainer);
    document.getElementById('trainer-top-progress-wrap')?.classList.toggle('hidden', !isTrainer);
    document.getElementById('mobile-trainer-sticky-bar')?.classList.toggle('hidden', !isTrainer);

    clearInterval(timerInterval);
    document.getElementById('f2-checklist-modal')?.classList.add('hidden');
    ['exam-timer-box', 'timeout-toast', 'srs-toast', 'smart-mistake-toast'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
    ['home', 'atlas', 'report', 'custom', 'trainer', 'no-practice', 'scoreboard'].forEach(v => {
        document.getElementById(`view-${v}`)?.classList.toggle('hidden', view !== v);
        document.getElementById(`nav-${v}`)?.classList.toggle('active', view === v);
        document.getElementById(`mob-${v}`)?.classList.toggle('active', view === v);
    });
    const mh = document.getElementById('main-header');
    if (mh) { if (isTrainer) mh.classList.add('hidden'); else mh.classList.remove('hidden', 'header-hidden'); }
    if (PAGE_TITLES_MAP[view]) document.title = PAGE_TITLES_MAP[view];
    if (!skipHistoryPush && !isHandlingRouteChange) {
        const h = view === 'home' ? '#/home' : `#/${view}`;
        if (window.location.hash !== h) history.pushState({ view }, PAGE_TITLES_MAP[view] || '', h);
    }
    if (view === 'home') fixTheorySubjectCardTopBorders();
    if (view === 'custom') updateCustomCount();
    if (view === 'atlas') renderAtlasGrid();
    if (view === 'scoreboard') renderScoreboardLists();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateVsLiveBanner() {
    const el = document.getElementById('vs-live-banner');
    if (!el) return;
    if (activeVsOpponent) {
        el.className = 'rounded-2xl px-4 py-2.5 border border-emerald-400/60 bg-emerald-950/40 text-xs sm:text-sm font-extrabold text-emerald-200 flex flex-wrap justify-between items-center gap-2';
        el.innerHTML = `<span>⚔️ مواجهة 1v1 ضد <strong class="text-amber-300">${activeVsOpponent.n}</strong></span><span class="px-2.5 py-0.5 rounded-xl bg-black/35 text-[11px] text-amber-200">الهدف: أعلى من ${activeVsOpponent.s}/${activeVsOpponent.t || currentList.length} (أو أسرع من ${formatSecMMSS(activeVsOpponent.sec)})</span>`;
        el.classList.remove('hidden');
    } else if (is1v1CreatorMode) {
        el.className = 'rounded-2xl px-4 py-2.5 border border-amber-400/50 bg-amber-950/35 text-xs sm:text-sm font-extrabold text-amber-200 flex flex-wrap justify-between items-center gap-2';
        el.innerHTML = `<span>⚔️ وضع إنشاء تحدي 1v1</span><span class="text-[11px] opacity-90">أكمل المحطات الآن ليتم توليد رابط التحدي المشفّر باسمك ونتيجتك ووقتك!</span>`;
        el.classList.remove('hidden');
    } else {
        el.classList.add('hidden');
    }
}

function acceptDisclaimer() {
    sessionStorage.setItem('med26_session_agreed', '1');
    document.documentElement.classList.add('session-agreed');
    const dm = document.getElementById('disclaimer-modal'); if (dm) dm.style.display = 'none';
    document.body.classList.remove('modal-open');
    const params = new URLSearchParams(window.location.search);
    if (params.get('challenge')) {
        const matched = params.get('challenge').split(',').map(n => questionsDB.find(q => q.id === parseInt(n, 10))).filter(Boolean);
        if (matched.length) {
            const opp = decodeVsPayload(params.get('vs'));
            startExamSimulator(
                matched,
                opp ? `⚔️ مواجهة 1v1 ضد ${opp.n} (${matched.length} محطة)` : `⚔️ تحدي 1v1 المشترك (${matched.length} محطة)`,
                { opponent: opp, creatorMode: !opp }
            );
            return;
        }
    }
    const stId = parseInt(params.get('station'), 10);
    if (stId) {
        const idx = questionsDB.findIndex(q => q.id === stId);
        if (idx !== -1) {
            activeVsOpponent = null; is1v1CreatorMode = false;
            currentList = [...questionsDB]; currentIndex = idx; isExamSimulator = false; isBlitzMode = false; activeTimerSeconds = 0; sessionResults = {}; sessionStartTime = Date.now();
            document.getElementById('trainer-title').innerText = '🔗 محطة مشتركة';
            switchView('trainer'); updateVsLiveBanner(); renderQuestion();
        }
    }
}

// ================= 7. الأطلس والتدريب والمحاكي والتحدي =================
function getSubjectBadgeClass(sub) { return sub === 'MICROBIOLOGY' ? 'sub-micro' : sub === 'PATHOLOGY' ? 'sub-patho' : sub === 'HISTOLOGY' ? 'sub-histo' : 'sub-surg'; }
function setSlideSource(imgEl, page, slot, isFull) {
    if (!imgEl) return;
    imgEl.style.display = '';
    imgEl.onerror = function() {
        this.onerror = null;
        if (this.id === 'q-image') {
            document.getElementById('img-wrapper')?.classList.add('hidden');
            document.getElementById('no-sample-badge')?.classList.remove('hidden');
        } else {
            this.style.display = 'none';
        }
    };
    imgEl.src = isFull ? `slides/p${page}_full.png` : `slides/p${page}_s${slot}.png`;
}

function toggleBuzzwordsSubView(showBuzz) {
    document.getElementById('atlas-images-subview')?.classList.toggle('hidden', showBuzz);
    document.getElementById('atlas-buzzwords-subview')?.classList.toggle('hidden', !showBuzz);
    document.getElementById('tab-atlas-imgs').className = showBuzz ? 'pill-btn px-3.5 py-2 rounded-xl text-xs font-bold' : 'gold-btn px-3.5 py-2 rounded-xl text-xs font-black';
    document.getElementById('tab-atlas-buzz').className = showBuzz ? 'gold-btn px-3.5 py-2 rounded-xl text-xs font-black' : 'pill-btn px-3.5 py-2 rounded-xl text-xs font-bold';
}
function filterAtlas(sub) {
    currentAtlasFilter = sub;
    document.querySelectorAll('#atlas-filter-bar button').forEach(b => b.classList.toggle('active', b.dataset.sub === sub));
    renderAtlasGrid();
}
function renderAtlasSkeleton(grid) {
    grid.innerHTML = Array.from({ length: 6 }).map(() => `
        <div class="app-card rounded-2xl p-4 space-y-3">
            <div class="flex justify-between gap-2"><div class="med26-skel h-4 w-24"></div><div class="med26-skel h-4 w-28"></div></div>
            <div class="med26-skel h-44 w-full"></div>
            <div class="med26-skel h-12 w-full"></div>
            <div class="flex justify-between gap-2 pt-1"><div class="med26-skel h-7 w-24"></div><div class="med26-skel h-7 w-28"></div></div>
        </div>`).join('');
}
function renderAtlasGrid() {
    const grid = document.getElementById('atlas-grid'); if (!grid) return;
    if (!Array.isArray(questionsDB) || !questionsDB.length) { renderAtlasSkeleton(grid); return; }
    const query = (document.getElementById('atlas-search')?.value || '').toLowerCase().trim(), seen = new Set();
    const filtered = questionsDB.filter(q => {
        if (q.noSample || (currentAtlasFilter !== 'ALL' && String(q.subject || '').trim().toLowerCase() !== String(currentAtlasFilter).trim().toLowerCase())) return false;
        const key = `${q.page}_${q.slot}`; if (seen.has(key)) return false;
        const n = (personalNotes[q.id] || '').toLowerCase();
        if (query && !q.a.toLowerCase().includes(query) && !q.lab.toLowerCase().includes(query) && !q.q.toLowerCase().includes(query) && !n.includes(query)) return false;
        seen.add(key); return true;
    });
    grid.innerHTML = filtered.map(q => `
        <div class="app-card rounded-2xl p-4 flex flex-col justify-between space-y-3">
            <div class="space-y-2.5">
                <div class="flex justify-between items-center gap-1"><span class="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase ${getSubjectBadgeClass(q.subject)}">${q.subject}</span><span class="text-[11px] text-[var(--text-muted)] font-bold truncate">${q.lab} (${q.year})</span></div>
                <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-2 flex items-center justify-center"><img src="${q.customImage || `slides/p${q.page}_s${q.slot || 0}.png`}" loading="lazy" decoding="async" onclick="openZoomModal(this.src)" class="w-full h-44 object-contain rounded-lg cursor-zoom-in"></div>
                <div class="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-3 text-left text-xs sm:text-sm font-bold leading-relaxed" dir="ltr">${q.a}</div>
                ${personalNotes[q.id] ? `<div class="bg-amber-500/15 border border-amber-400/40 rounded-xl p-2 text-xs text-amber-200 font-bold">📝 ربطتي: ${personalNotes[q.id]}</div>` : ''}
            </div>
            <div class="flex justify-between items-center gap-2 pt-2 border-t border-[var(--border-color)]">
                <button onclick="speakMedicalText(\`${q.a.replace(/`/g, "'")}\`)" class="pill-btn px-3 py-1.5 rounded-xl text-xs font-extrabold text-[var(--gold-bright)]">🔊 نطق المصطلح</button>
                <button onclick="openStationFromAtlas(${q.id})" class="gold-btn px-3.5 py-1.5 rounded-xl text-xs font-black">تدرّب على السؤال ⬅️</button>
            </div>
        </div>`).join('');
}
function openStationFromAtlas(qId) {
    const idx = questionsDB.findIndex(q => q.id === qId);
    if (idx === -1) return;
    activeVsOpponent = null; is1v1CreatorMode = false;
    currentList = [...questionsDB]; currentIndex = idx; isExamSimulator = false; isBlitzMode = false; activeTimerSeconds = 0; sessionResults = {}; sessionStartTime = Date.now();
    document.getElementById('trainer-title').innerText = '🖼️ تدريب من الأطلس البصري';
    switchView('trainer'); updateVsLiveBanner(); renderQuestion();
}

function getCustomFilteredList() {
    const subs = Array.from(document.querySelectorAll('#custom-subjects input[type="checkbox"]:not(.sublab-cb):checked')).map(i => i.value);
    const yrs = Array.from(document.querySelectorAll('#custom-years input:checked')).map(i => i.value);
    const cat = document.querySelector('input[name="custom-cat"]:checked')?.value || 'all';
    const type = document.getElementById('custom-type')?.value || 'all';
    const hy = !!document.getElementById('custom-highyield')?.checked;
    const subsLow = subs.map(s => String(s || '').trim().toLowerCase());
 return questionsDB.filter(q => {
     if (!subsLow.includes(String(q.subject || '').trim().toLowerCase())) return false;
        if (cat !== 'all' && q.category !== cat) return false;
        if (q.category === 'compilation') {
            const rawY = String(q.year || q.badgeText || '');
            const yMatch = rawY.match(/\b(20\d{2})\b/);
            const cleanY = yMatch ? yMatch[1] : rawY.trim();
            if (cleanY && !yrs.includes(cleanY)) return false;
        }
        if (type !== 'all' && q.type !== type) return false;
        if (hy && !q.highYield) return false;
        return true;
    });
}
function updateCustomCount() { const el = document.getElementById('custom-match-count'); if (el) el.innerText = getCustomFilteredList().length; }

function launchCustomTraining() {
    let list = getCustomFilteredList();
    if (!list.length) { alert('يرجى اختيار مادة واحدة على الأقل لتوليد الأسئلة.'); return; }
    if (document.getElementById('custom-shuffle')?.checked) list = [...list].sort(() => Math.random() - 0.5);
    activeVsOpponent = null; is1v1CreatorMode = false;
    currentList = list.slice(0, parseInt(document.getElementById('custom-limit')?.value || '999', 10));
    currentIndex = 0; sessionResults = {}; sessionStartTime = Date.now(); currentStreak = 0; maxSessionStreak = 0; isBlitzMode = false;
    activeTimerSeconds = parseInt(document.getElementById('custom-timer')?.value || '0', 10);
    isExamSimulator = activeTimerSeconds > 0; updateStreakUI();
    document.getElementById('trainer-title').innerText = `🎯 تدريب مخصص (${currentList.length} محطة)`;
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound();
    if (activeTimerSeconds > 0) { document.getElementById('exam-timer-box').classList.remove('hidden'); document.getElementById('exam-timer-box').classList.add('flex'); resetStationTimer(); }
    renderQuestion();
}
function launchCustomFriendChallenge() {
    let list = getCustomFilteredList();
    if (!list.length) { alert('يرجى اختيار مادة واحدة على الأقل لإنشاء التحدي.'); return; }
    if (document.getElementById('custom-shuffle')?.checked) list = [...list].sort(() => Math.random() - 0.5);
    const lim = parseInt(document.getElementById('custom-limit')?.value || '18', 10);
    const sel = list.slice(0, Math.min(lim === 999 ? 18 : lim, 25));
    startExamSimulator(sel, `⚔️ تحدي 1v1 مخصص (${sel.length} محطة)`, { opponent: null, creatorMode: true });
}

function startTraining(opts = {}) {
    clearInterval(timerInterval); activeVsOpponent = null; is1v1CreatorMode = false;
    isExamSimulator = false; isBlitzMode = false; sessionResults = {}; sessionStartTime = Date.now(); currentStreak = 0; maxSessionStreak = 0; updateStreakUI();
    if (opts.category === 'practice') { document.getElementById('no-practice-subject').innerText = opts.subject ? `قسم التدريبات العملية • ${opts.subject}` : 'قسم التدريبات العملية • MED26'; switchView('no-practice'); return; }
    activeTimerSeconds = opts.timer || 0;
    if (opts.source === 'mistakes') {
        currentList = getTrackMistakeQuestions();
    } else {
        currentList = questionsDB.filter(q => {
            if (opts.source === 'bookmarks') return bookmarkIds.includes(q.id);
            if (opts.subject && String(q.subject || '').trim().toLowerCase() !== String(opts.subject).trim().toLowerCase()) return false;
         if (opts.lab && !String(q.lab || '').trim().toLowerCase().includes(String(opts.lab).trim().toLowerCase())) return false;
            if (opts.category && opts.category !== 'all' && q.category !== opts.category) return false;
            if (opts.year && q.year !== opts.year) return false;
            if (opts.highYield && !q.highYield) return false;
            return true;
        });
    }
    if (!currentList.length) { alert(opts.source === 'bookmarks' ? 'قائمة المفضلة فارغة حالياً!' : opts.source === 'mistakes' ? '🎉 قسم «مراجعة أخطائي» فارغ حالياً — أحسنت!' : 'لا توجد محطات مطابقة حالياً.'); return; }
    currentIndex = 0;
    document.getElementById('trainer-title').innerText = opts.subject ? `${opts.subject} (${opts.lab || 'بالكامل'})` : opts.source === 'mistakes' ? '🎯 مراجعة أخطائي (التثبيت المزدوج 2×)' : opts.source === 'bookmarks' ? '⭐ المفضلة' : opts.highYield ? '🔥 الأكثر تكراراً' : 'التدريب الشامل';
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound(); renderQuestion();
}

function startExamSimulator(customList = null, customTitle = null, vsOpts = null) {
    activeVsOpponent = vsOpts?.opponent || null;
    is1v1CreatorMode = !!vsOpts?.creatorMode;
    currentList = customList || [...questionsDB].sort(() => Math.random() - 0.5).slice(0, 18);
    currentIndex = 0; activeTimerSeconds = 90; isExamSimulator = true; isBlitzMode = false; sessionResults = {}; sessionStartTime = Date.now(); currentStreak = 0; maxSessionStreak = 0; updateStreakUI();
    document.getElementById('trainer-title').innerText = customTitle || '⏱️ محاكي الـ OSPE الفعلي (18 محطة • من 20 درجة)';
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound();
    document.getElementById('exam-timer-box').classList.remove('hidden'); document.getElementById('exam-timer-box').classList.add('flex');
    renderQuestion(); resetStationTimer();
}
function startBlitzMode() {
    clearInterval(timerInterval); activeVsOpponent = null; is1v1CreatorMode = false;
    currentList = questionsDB.filter(q => q.type === 'mcq').sort(() => Math.random() - 0.5).slice(0, 25);
    currentIndex = 0; isBlitzMode = true; isExamSimulator = true; activeTimerSeconds = 60; timeLeft = 60; currentStreak = 0; maxSessionStreak = 0; sessionResults = {}; sessionStartTime = Date.now(); updateStreakUI();
    document.getElementById('trainer-title').innerText = '⚡ تحدي الـ Blitz السريع (25 سؤال في 60 ثانية)';
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound();
    document.getElementById('exam-timer-box').classList.remove('hidden'); document.getElementById('exam-timer-box').classList.add('flex');
    renderQuestion(); updateTimerDisplay();
    timerInterval = setInterval(() => { timeLeft--; updateTimerDisplay(); if (timeLeft <= 0) { clearInterval(timerInterval); playOspeBell(); showWeaknessReport(); } }, 1000);
}
function resetStationTimer() {
    if (isBlitzMode) return;
    clearInterval(timerInterval); if (activeTimerSeconds <= 0) return;
    timeLeft = activeTimerSeconds; updateTimerDisplay();
    timerInterval = setInterval(() => {
        timeLeft--; updateTimerDisplay();
        if (timeLeft <= 0) {
            clearInterval(timerInterval); playOspeBell();
            if (!currentStationAnswered) markQuestion(false, false);
            const t = document.getElementById('timeout-toast'); t.classList.remove('hidden');
            setTimeout(() => { t.classList.add('hidden'); nextQuestion(); }, 1800);
        }
    }, 1000);
}
function updateTimerDisplay() {
    const el = document.getElementById('exam-timer'); if (!el) return;
    el.innerText = `${String(Math.floor(timeLeft / 60)).padStart(2, '0')}:${String(timeLeft % 60).padStart(2, '0')}`;
    el.className = timeLeft <= 15 ? 'text-sm sm:text-lg font-black text-red-400 animate-pulse' : 'text-sm sm:text-lg font-black text-amber-300';
}

// ================= 8. عرض السؤال والتصحيح وخريطة المحطات =================
function updateTopProgressBar() {
    const bar = document.getElementById('trainer-top-progress-bar');
    if (!bar || !currentList.length) return;
    const pct = Math.min(100, Math.round(((currentIndex + 1) / currentList.length) * 100));
    bar.style.width = `${pct}%`;
}

function renderStationNavigator() {
    const bar = document.getElementById('station-navigator-bar');
    if (!bar || !Array.isArray(currentList)) return;
    bar.innerHTML = currentList.map((q, idx) => {
        const r = sessionResults[q.id];
        return `<button type="button" onclick="jumpToStation(${idx})" class="st-nav-box ${r ? (r.correct ? 'nav-correct' : 'nav-wrong') : ''} ${idx === currentIndex ? 'nav-current' : ''}">${idx + 1}</button>`;
    }).join('');
    const currBtn = bar.querySelector('.nav-current');
    if (currBtn) {
        bar.scrollLeft = Math.max(0, currBtn.offsetLeft - (bar.clientWidth / 2) + (currBtn.offsetWidth / 2));
    }
}
function jumpToStation(idx) {
    if (idx < 0 || idx >= currentList.length) return;
    currentIndex = idx; renderQuestion(); if (activeTimerSeconds > 0 && !isBlitzMode) resetStationTimer();
}
function toggleZenFocusMode(force) {
    const on = typeof force === 'boolean' ? force : !document.body.classList.contains('med26-zen-mode');
    document.body.classList.toggle('med26-zen-mode', on);
    const btn = document.getElementById('zen-mode-toggle-btn'), lbl = document.getElementById('zen-btn-label');
    if (btn) btn.classList.toggle('active', on);
    if (lbl) lbl.innerText = on ? 'إنهاء التركيز (Esc)' : 'وضع التركيز';
}

function renderQuestion() {
    const q = currentList[currentIndex]; if (!q) return;
    showingFullSlide = false; currentStationAnswered = false; currentRotation = 0;

    const bodyGrid = document.getElementById('station-body-grid');
    if (bodyGrid) {
        bodyGrid.classList.remove('station-swap-anim');
        void bodyGrid.offsetWidth;
        bodyGrid.classList.add('station-swap-anim');
    }

    const img = document.getElementById('q-image'); if (img) img.style.transform = 'rotate(0deg)';
    const lens = document.getElementById('magnifier-lens'); if (lens) lens.style.display = 'none';
    document.getElementById('user-typed-answer').value = '';
    document.getElementById('typing-feedback').classList.add('hidden');
    document.getElementById('station-personal-note').value = personalNotes[q.id] || '';
    document.getElementById('question-counter').innerText = `${currentIndex + 1} / ${currentList.length}`;

    const subEl = document.getElementById('q-subject');
    subEl.innerText = q.subject; subEl.className = `px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-black uppercase ${getSubjectBadgeClass(q.subject)}`;
    document.getElementById('q-lab').innerText = q.lab;
    document.getElementById('q-year').innerText = `دفعة ${q.year}`;
    document.getElementById('q-highyield').classList.toggle('hidden', !q.highYield);
    document.getElementById('q-compilation-tag').innerText = q.category === 'compilation' ? '📌 تجميعات سابقة موثقة' : '🧪 تدريب عملي';

    document.getElementById('q-meta-badges').classList.toggle('hidden', isExamSimulator);
    const simB = document.getElementById('q-sim-hidden-badge');
    simB.classList.toggle('hidden', !isExamSimulator); if (isExamSimulator) simB.classList.add('flex');

    updateBookmarkBtnUI(q.id);
    document.getElementById('q-text').innerText = q.q;
    document.getElementById('img-wrapper').classList.toggle('hidden', !!q.noSample);
    document.getElementById('no-sample-badge').classList.toggle('hidden', !q.noSample);
    if (!q.noSample) {
        if (q.customImage) { img.onerror = null; img.style.display = ''; img.src = q.customImage; }
        else { setSlideSource(img, q.page, q.slot || 0, false); }
    }

    document.getElementById('team-note-box').classList.toggle('hidden', !q.note);
    if (q.note) document.getElementById('team-note-text').innerText = q.note;

    const mcqBox = document.getElementById('mcq-container'), typBox = document.getElementById('typing-checker-box');
    const revBtn = document.getElementById('reveal-btn');
    document.getElementById('answer-box').classList.add('hidden');
    document.getElementById('q-answer').innerHTML = q.a;

    if (q.type === 'mcq') {
        typBox.classList.add('hidden');
        if (revBtn) revBtn.classList.add('hidden');
        mcqBox.classList.remove('hidden'); mcqBox.innerHTML = '';
        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        (q.options || []).forEach((opt, i) => {
            const b = document.createElement('button');
            b.className = 'mcq-option-btn p-3 sm:p-3.5 rounded-xl pill-btn font-bold text-sm sm:text-base md:text-lg';
            const badge = document.createElement('span');
            badge.className = 'mcq-letter-badge';
            badge.textContent = letters[i] || String(i + 1);

            const txtSpan = document.createElement('span');
            txtSpan.className = 'mcq-opt-text';
            const rawOpt = String(opt || '').trim();
            txtSpan.textContent = rawOpt.replace(/^[A-Fa-f][\.\)\-\:]\s+/, '') || rawOpt;

            const iconSpan = document.createElement('span');
            iconSpan.className = 'mcq-status-icon';

            b.appendChild(badge);
            b.appendChild(txtSpan);
            b.appendChild(iconSpan);
            b.onclick = () => checkMcq(i, q.correct);
            mcqBox.appendChild(b);
        });
    } else {
        typBox.classList.remove('hidden');
        if (revBtn) revBtn.classList.remove('hidden');
        mcqBox.classList.add('hidden');
    }

    document.getElementById('flashcard-srs-controls')?.classList.toggle('hidden', q.type === 'mcq');
    updateStationMistakeBadge(q.id);
    updateTopProgressBar();
    saveLastSessionState(); rotateGlobalAdhkar(); renderStationNavigator();
}

function checkMcq(selected, correct) {
    lockScrollDuringAnswerUpdate(() => {
        currentStationAnswered = true;
        const btns = document.getElementById('mcq-container').children;
        for (let i = 0; i < btns.length; i++) {
            const btn = btns[i];
            btn.disabled = true;
            const iconEl = btn.querySelector('.mcq-status-icon');
            if (i === correct) {
                btn.classList.add('mcq-opt-correct');
                if (iconEl) iconEl.textContent = '✓';
            } else if (i === selected) {
                btn.classList.add('mcq-opt-wrong');
                if (iconEl) iconEl.textContent = '✕';
            }
        }
        revealAnswer();
        if (selected === correct) incrementTotalSolvedCount();
        markQuestion(selected === correct, false);
        if (isBlitzMode) setTimeout(() => nextQuestion(), 450);
    });
}

function revealAnswer() {
    lockScrollDuringAnswerUpdate(() => {
        document.getElementById('reveal-btn')?.classList.add('hidden');
        const ansBox = document.getElementById('answer-box');
        if (ansBox) {
            ansBox.classList.remove('hidden', 'answer-reveal-anim');
            void ansBox.offsetWidth;
            ansBox.classList.add('answer-reveal-anim');
        }
        document.getElementById('q-meta-badges')?.classList.remove('hidden');
        document.getElementById('q-sim-hidden-badge')?.classList.add('hidden');
    });
}

function levenshteinDistance(a, b) {
    const m = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i++) m[i][0] = i;
    for (let j = 0; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i-1][j]+1, m[i][j-1]+1, m[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
    return m[a.length][b.length];
}
function checkTypedAnswer() {
    const userText = (document.getElementById('user-typed-answer')?.value || '').trim().toLowerCase();
    if (!userText) { alert('اكتب التشخيص أولاً للتحقق منه.'); return; }
    const tmp = document.createElement('div'); tmp.innerHTML = currentList[currentIndex].a;
    const kws = Array.from(tmp.querySelectorAll('.kw-highlight')).map(e => e.innerText.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim()).filter(Boolean);
    const uWords = userText.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2);
    let hits = 0;
    kws.forEach(kw => {
        if (userText.includes(kw) || kw.includes(userText) || kw.split(/\s+/).filter(w => w.length > 3).some(k => uWords.some(u => levenshteinDistance(u, k) <= (k.length > 6 ? 2 : 1)))) hits++;
    });
    const fb = document.getElementById('typing-feedback'); fb.classList.remove('hidden');
    fb.className = hits > 0 ? 'text-xs sm:text-sm font-extrabold p-3 rounded-xl bg-emerald-600/25 border border-emerald-400 text-emerald-300' : 'text-xs sm:text-sm font-extrabold p-3 rounded-xl bg-amber-600/25 border border-amber-400 text-amber-200';
    lockScrollDuringAnswerUpdate(() => {
        fb.innerText = hits > 0 ? '✅ إجابة صحيحة! طابقت الكلمات المفتاحية.' : '⚠️ لم تطابق الكلمات المفتاحية بدقة، راجع الإجابة النموذجية أدناه.';
        revealAnswer();
    });
}

function handleSpacedRepetition(level) {
    const q = currentList[currentIndex];
    if (!q) return;
    if (level === 'easy') {
        incrementTotalSolvedCount();
        markQuestion(true, false);
        nextQuestion();
    } else if (level === 'medium') {
        markQuestion(false, false);
        if (!isExamSimulator && !isBlitzMode && currentList.length < 150) currentList.push({ ...q });
        renderStationNavigator();
        nextQuestion();
    } else {
        markQuestion(false, false);
        if (!isExamSimulator && !isBlitzMode && currentList.length < 150) {
            currentList.splice(Math.min(currentIndex + 3, currentList.length), 0, { ...q });
            const t = document.getElementById('srs-toast');
            if (t) { t.classList.remove('hidden'); setTimeout(() => t.classList.add('hidden'), 2000); }
        }
        renderStationNavigator();
        nextQuestion();
    }
}

function markQuestion(isMastered, autoAdvance = true) {
    currentStationAnswered = true;
    const q = currentList[currentIndex]; if (!q) return;
    const idKey = String(q.id);
    sessionResults[q.id] = { correct: isMastered, q };

    if (isMastered) {
        currentStreak++;
        if (currentStreak > maxSessionStreak) maxSessionStreak = currentStreak;

        if (smartMistakesMap[idKey]) {
            smartMistakesMap[idKey].streak = (smartMistakesMap[idKey].streak || 0) + 1;
            smartMistakesMap[idKey].lastSeen = Date.now();
            if (smartMistakesMap[idKey].streak >= 2) {
                delete smartMistakesMap[idKey];
                if (!masteredIds.includes(q.id)) masteredIds.push(q.id);
                showSmartMistakeToast('🎉 بطل! تم إتقانه مرتين متتاليتين وحذفه من أخطائك', 'emerald');
            } else {
                showSmartMistakeToast('🔥 ممتاز (1/2) — حلّه صح مرة أخرى ليتخرج من أخطائك', 'amber');
            }
        } else {
            if (!masteredIds.includes(q.id)) masteredIds.push(q.id);
        }
    } else {
        currentStreak = 0;
        const prevMisses = smartMistakesMap[idKey]?.misses || 0;
        smartMistakesMap[idKey] = { streak: 0, misses: prevMisses + 1, lastSeen: Date.now() };
        showSmartMistakeToast('🎯 أُضيف لقسم «مراجعة أخطائي» (0/2)', 'rose');
    }

    syncSmartMistakesStorage();
    updateStreakUI();
    localStorage.setItem('med26_f2_mastered', JSON.stringify(masteredIds));
    updateStatsUI();
    renderStationNavigator();
    updateStationMistakeBadge(q.id);
    if (autoAdvance) nextQuestion();
}

function savePersonalNote() {
    const q = currentList[currentIndex]; if (!q) return;
    const v = document.getElementById('station-personal-note').value;
    if (v.trim()) personalNotes[q.id] = v; else delete personalNotes[q.id];
    localStorage.setItem('med26_f2_notes', JSON.stringify(personalNotes));
    const ind = document.getElementById('note-saved-indicator'); ind.style.opacity = '1';
    clearTimeout(noteSaveTimeout); noteSaveTimeout = setTimeout(() => ind.style.opacity = '0', 1400);
}
function updateBookmarkBtnUI(id) {
    const fav = bookmarkIds.includes(id);
    const bi = document.getElementById('bookmark-icon'); if (bi) bi.innerText = fav ? '⭐' : '☆';
    document.getElementById('bookmark-btn')?.classList.toggle('active', fav);
    const mbi = document.getElementById('mob-sticky-fav-icon'); if (mbi) mbi.innerText = fav ? '⭐' : '☆';
    document.getElementById('mob-sticky-fav-btn')?.classList.toggle('active', fav);
}
function toggleBookmarkCurrent() {
    const id = currentList[currentIndex]?.id; if (!id) return;
    bookmarkIds = bookmarkIds.includes(id) ? bookmarkIds.filter(x => x !== id) : [...bookmarkIds, id];
    localStorage.setItem('med26_f2_bookmarks', JSON.stringify(bookmarkIds));
    updateBookmarkBtnUI(id); updateStatsUI();
}
function copyStationLink() {
    const q = currentList[currentIndex]; if (!q) return;
    navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?station=${q.id}`).then(() => {
        const el = document.getElementById('copy-link-text'); el.innerText = 'تم النسخ ✅';
        setTimeout(() => el.innerText = 'نسخ رابط السؤال', 2000);
    });
}
function nextQuestion() { if (currentIndex < currentList.length - 1) { currentIndex++; renderQuestion(); if (activeTimerSeconds > 0 && !isBlitzMode) resetStationTimer(); } else { clearInterval(timerInterval); showWeaknessReport(); } }
function prevQuestion() { if (currentIndex > 0) { currentIndex--; renderQuestion(); if (activeTimerSeconds > 0 && !isBlitzMode) resetStationTimer(); } }
function toggleFullSlide() { showingFullSlide = !showingFullSlide; const q = currentList[currentIndex]; setSlideSource(document.getElementById('q-image'), q.page, q.slot || 0, showingFullSlide); }
function openZoomModal(src) {
    if (!src) return;
    document.getElementById('zoom-img').src = src;
    resetZoomTransform();
    const m = document.getElementById('zoom-modal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
}
function closeZoomModal() {
    const m = document.getElementById('zoom-modal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}
// ================= 9. التقرير والطباعة ونظام المواجهة 1v1 (0 بايت على Firebase) =================
function finishOrExitSession() {
    clearInterval(timerInterval);
    Object.keys(sessionResults).length ? showWeaknessReport() : switchView('home');
}

function getTrackVisibleQuestions() {
    const db = typeof questionsDB !== 'undefined' ? questionsDB : [];
    if (typeof window.isQuestionVisibleInTrack === 'function') {
        return db.filter(window.isQuestionVisibleInTrack);
    }
    const curTrack = document.body.dataset.track === 'theory' ? 'theory' : 'practical';
    return db.filter(q => (q.track || 'practical') === curTrack);
}

function build1v1ChallengeUrl(includeMyResult = false) {
    const trackPool = getTrackVisibleQuestions();
    const trackIds = new Set(trackPool.map(q => q.id));
    const validCurrent = (Array.isArray(currentList) ? currentList : []).filter(q => q && trackIds.has(q.id));
    const list = validCurrent.length ? validCurrent : [...trackPool].sort(() => Math.random() - 0.5).slice(0, Math.min(10, trackPool.length));
    const ids = list.map(q => q.id).join(',');
    let url = `${window.location.origin}${window.location.pathname}?challenge=${ids}`;
    if (includeMyResult && lastFinishedSessionSummary) {
        const payload = encodeVsPayload({
            n: localStorage.getItem('med26_username') || 'طالب MED26',
            s: lastFinishedSessionSummary.ok,
            t: lastFinishedSessionSummary.total,
            sec: lastFinishedSessionSummary.sec,
            st: lastFinishedSessionSummary.streak
        });
        if (payload) url += `&vs=${payload}`;
    }
    return { url, count: list.length };
}

function copyVsTelegramMessage() {
    if (!lastFinishedSessionSummary) { shareCurrentChallengeLink(true); return; }
    const { url } = build1v1ChallengeUrl(true);
    const myName = localStorage.getItem('med26_username') || 'طالب MED26';
    const { ok, total, sec } = lastFinishedSessionSummary;
    const msg = activeVsOpponent
        ? `⚔️ تحدي 1v1 في منصة MED26!\nنتيجتي: ${ok}/${total} في وقت ${formatSecMMSS(sec)} ضد ${activeVsOpponent.n} (${activeVsOpponent.s}/${activeVsOpponent.t || total})\nتقدر تكسر رقمي على نفس الأسئلة؟ 👇\n${url}`
        : `⚔️ اتحداك 1v1 على نفس المحطات في منصة MED26!\nأنا (${myName}) جبت ${ok}/${total} في وقت ${formatSecMMSS(sec)} ⏱️\nادخل وجرب تهزمني 👇\n${url}`;
    navigator.clipboard.writeText(msg)
        .then(() => alert('📋 تم نسخ رسالة التحدي + الرابط! الصقها مباشرة في التلقرام أو الواتساب 🔥'))
        .catch(() => prompt('انسخ الرسالة والرابط:', msg));
}

function rematchVsChallenge() {
    if (!currentList.length) return;
    startExamSimulator(
        [...currentList],
        activeVsOpponent ? `⚔️ إعادة المواجهة 1v1 ضد ${activeVsOpponent.n}` : `⚔️ إعادة تحدي 1v1 (${currentList.length} محطة)`,
        { opponent: activeVsOpponent, creatorMode: !activeVsOpponent }
    );
}

function renderVsArenaResult(summary) {
    const card = document.getElementById('vs-arena-card');
    if (!card) return;
    const myName = localStorage.getItem('med26_username') || 'أنت';

    if (activeVsOpponent) {
        const opp = activeVsOpponent;
        const oppTotal = opp.t || summary.total;
        const myWon = (summary.ok > opp.s) || (summary.ok === opp.s && summary.sec < opp.sec);
        const isTie = (summary.ok === opp.s && summary.sec === opp.sec);
        const timeDiff = Math.abs(summary.sec - opp.sec);

        let verdictTitle = '';
        let verdictSub = '';
        let borderCls = 'border-emerald-400/70';

        if (myWon) {
            verdictTitle = `🏆 كفو يا بطل! هزمت ${opp.n} في مواجهة 1v1!`;
            verdictSub = summary.ok > opp.s
                ? `تفوّقت عليه بفارق ${summary.ok - opp.s} محطات صحيحة (${summary.ok}/${summary.total} مقابل ${opp.s}/${oppTotal}) 🔥`
                : `تعادلتما في الدرجة (${summary.ok}/${summary.total}) لكنك حسمتها بسرعة بفارق ${timeDiff} ثانية ⚡`;
            borderCls = 'border-emerald-400/80';
        } else if (isTie) {
            verdictTitle = `🤝 تعادل تاريخي مع ${opp.n}!`;
            verdictSub = `نفس الدرجة (${summary.ok}/${summary.total}) ونفس الوقت بالثانية (${formatSecMMSS(summary.sec)})!`;
            borderCls = 'border-amber-400/80';
        } else {
            verdictTitle = `🔥 تفوّق عليك ${opp.n} هذه المرة!`;
            verdictSub = opp.s > summary.ok
                ? `تقدّم عليك بفارق ${opp.s - summary.ok} محطات (${opp.s}/${oppTotal} مقابل ${summary.ok}/${summary.total}) — جرب تردّها الآن!`
                : `تعادلتما في الدرجة (${summary.ok}/${summary.total}) لكنه كان أسرع منك بفارق ${timeDiff} ثانية!`;
            borderCls = 'border-rose-400/70';
        }

        card.className = `rounded-3xl p-5 sm:p-6 border-2 ${borderCls} bg-gradient-to-br from-slate-900/95 via-slate-950/95 to-emerald-950/35 space-y-4 shadow-2xl text-white`;
        card.innerHTML = `
            <div class="text-center space-y-1">
                <span class="inline-block px-3 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">⚔️ نتيجة المواجهة المباشرة (1v1 VS MODE)</span>
                <h3 class="text-lg sm:text-2xl font-black text-amber-300 pt-1">${verdictTitle}</h3>
                <p class="text-xs sm:text-sm text-slate-300 font-bold">${verdictSub}</p>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-11 gap-3 items-center">
                <div class="sm:col-span-5 rounded-2xl p-4 border ${myWon ? 'border-emerald-400 bg-emerald-950/40' : 'border-slate-700 bg-black/35'} text-center space-y-1.5">
                    <div class="text-xs font-black text-amber-300">${myWon ? '👑 ' : ''}${myName} (أنت)</div>
                    <div class="text-2xl sm:text-3xl font-black text-white" dir="ltr">${summary.ok} / ${summary.total}</div>
                    <div class="text-xs text-slate-300 font-bold" dir="ltr">⏱️ ${formatSecMMSS(summary.sec)} • 🔥 ${summary.streak}</div>
                </div>
                <div class="sm:col-span-1 text-center text-xl font-black text-amber-400">VS</div>
                <div class="sm:col-span-5 rounded-2xl p-4 border ${!myWon && !isTie ? 'border-rose-400 bg-rose-950/35' : 'border-slate-700 bg-black/35'} text-center space-y-1.5">
                    <div class="text-xs font-black text-sky-300">${!myWon && !isTie ? '👑 ' : ''}${opp.n} (المتحدّي)</div>
                    <div class="text-2xl sm:text-3xl font-black text-white" dir="ltr">${opp.s} / ${oppTotal}</div>
                    <div class="text-xs text-slate-300 font-bold" dir="ltr">⏱️ ${formatSecMMSS(opp.sec)}${typeof opp.st === 'number' ? ` • 🔥 ${opp.st}` : ''}</div>
                </div>
            </div>
            <div class="flex flex-wrap justify-center gap-2 pt-1">
                <button onclick="copyVsTelegramMessage()" class="gold-btn px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black shadow">📤 نسخ رسالة ردّ التحدي 1v1</button>
                <button onclick="rematchVsChallenge()" class="pill-btn px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-amber-300">🔄 إعادة نفس المواجهة</button>
            </div>`;
        card.classList.remove('hidden');
        return;
    }

    if (is1v1CreatorMode) {
        card.className = 'rounded-3xl p-5 sm:p-6 border-2 border-emerald-400/70 bg-gradient-to-br from-slate-900/95 via-slate-950/95 to-emerald-950/40 space-y-3 shadow-2xl text-center text-white';
        card.innerHTML = `
            <span class="inline-block px-3 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">⚔️ رابط تحدي 1v1 جاهز للإرسال!</span>
            <h3 class="text-base sm:text-xl font-black text-amber-300">سجّلت ${summary.ok}/${summary.total} في ${formatSecMMSS(summary.sec)} — أرسل التحدي لصاحبك الآن!</h3>
            <p class="text-xs text-slate-300 font-bold">عندما يفتح زميلك الرابط سيحل نفس المحطات وتظهر له شاشة مقارنة (VS) مباشرة ضد نتيجتك ووقتك.</p>
            <div class="flex flex-wrap justify-center gap-2 pt-1">
                <button onclick="copyVsTelegramMessage()" class="gold-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black shadow-lg">📋 نسخ رسالة ورابط التحدي للتلقرام</button>
                <button onclick="shareCurrentChallengeLink(true)" class="pill-btn px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-emerald-300">🔗 نسخ الرابط فقط</button>
            </div>`;
        card.classList.remove('hidden');
        return;
    }

    card.classList.add('hidden');
}

function recordScoreboardStats() {
    const entries = Object.values(sessionResults), ok = entries.filter(e => e.correct).length;
    const sec = Math.max(5, Math.floor((Date.now() - sessionStartTime) / 1000));
    if (maxSessionStreak > parseInt(localStorage.getItem('med26_best_streak') || '0', 10)) localStorage.setItem('med26_best_streak', String(maxSessionStreak));
    if (isExamSimulator && !isBlitzMode && ok >= 12 && sec < parseInt(localStorage.getItem('med26_best_sim_time') || '9999', 10)) localStorage.setItem('med26_best_sim_time', String(sec));

    const won1v1 = activeVsOpponent
        ? (ok > activeVsOpponent.s || (ok === activeVsOpponent.s && sec < activeVsOpponent.sec))
        : ((window.location.search.includes('challenge=') || (document.getElementById('trainer-title')?.innerText || '').includes('تحدي')) && ok >= Math.ceil(currentList.length * 0.6));
    if (won1v1) {
        localStorage.setItem('med26_challenge_wins', String(parseInt(localStorage.getItem('med26_challenge_wins') || '0', 10) + 1));
    }
    if (typeof window.syncLiveScoreboard === 'function') window.syncLiveScoreboard(true);
}

function showWeaknessReport() {
    clearInterval(timerInterval); toggleZenFocusMode(false);
    const entries = Object.values(sessionResults); if (!entries.length) { switchView('home'); return; }
    playExamFinishSound(); recordScoreboardStats();
    const total = isExamSimulator ? currentList.length : entries.length, ok = entries.filter(e => e.correct).length;
    const pct = Math.round((ok / Math.max(1, total)) * 100), sc20 = Math.round(((ok / Math.max(1, total)) * 20) * 10) / 10;
    const sec = Math.max(1, Math.floor((Date.now() - sessionStartTime) / 1000));

    lastFinishedSessionSummary = { ok, total, sec, streak: maxSessionStreak };
    renderVsArenaResult(lastFinishedSessionSummary);

    document.getElementById('scorecard-mode-label').innerText = isBlitzMode ? '⚡ تحدي 60 ثانية' : (activeVsOpponent ? `⚔️ 1v1 ضد ${activeVsOpponent.n}` : is1v1CreatorMode ? `⚔️ تحدي 1v1 (${total} محطة)` : isExamSimulator ? `⏱️ المحاكي (${total} محطة)` : `📊 تقرير (${total} محطة)`);
    document.getElementById('report-score-20').innerText = `${sc20} / 20`;
    document.getElementById('report-score-badge').innerText = `نسبة الإتقان: ${pct}% (${ok} من ${total})`;
    document.getElementById('sc-correct').innerText = `${ok}/${total}`;
    document.getElementById('sc-streak').innerText = `🔥 ${maxSessionStreak}`;
    document.getElementById('sc-time').innerText = formatSecMMSS(sec);

    const labs = {};
    entries.forEach(e => { const k = `${e.q.subject} • ${e.q.lab}`; if (!labs[k]) labs[k] = { t: 0, c: 0, s: e.q.subject, l: e.q.lab }; labs[k].t++; if (e.correct) labs[k].c++; });
    document.getElementById('report-labs-breakdown').innerHTML = Object.entries(labs).sort((a, b) => (a[1].c / a[1].t) - (b[1].c / b[1].t)).map(([k, st]) => {
        const p = Math.round((st.c / st.t) * 100), w = p < 75;
        return `<div class="bg-[var(--bg-secondary)] border ${w ? 'border-red-400/50' : 'border-emerald-500/40'} rounded-2xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div><span class="text-xs sm:text-sm font-black ${w ? 'text-red-300' : 'text-emerald-300'}">${w ? '⚠️ يحتاج تركيز:' : '✅ متقن:'} ${k}</span><p class="text-xs text-[var(--text-muted)]">أجبت بشكل صحيح على ${st.c} من ${st.t} (${p}%)</p></div>
            <button onclick="startTraining({subject:'${st.s.replace(/'/g,"\\'")}', lab:'${st.l.replace(/'/g,"\\'")}'})" class="pill-btn px-4 py-2 rounded-xl text-xs font-bold shrink-0">تدرّب على هذا المعمل ⬅️</button>
        </div>`;
    }).join('');
    document.getElementById('report-retry-mistakes-btn').classList.toggle('hidden', !entries.some(e => !e.correct));
    switchView('report');
}

function retrySessionMistakes() {
    const m = Object.values(sessionResults).filter(e => !e.correct).map(e => e.q); if (!m.length) return;
    activeVsOpponent = null; is1v1CreatorMode = false;
    currentList = m; currentIndex = 0; activeTimerSeconds = 0; isExamSimulator = false; isBlitzMode = false; sessionResults = {}; sessionStartTime = Date.now();
    document.getElementById('trainer-title').innerText = `🔄 مراجعة أخطاء الجلسة (${m.length})`;
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound(); renderQuestion();
}

function downloadScoreCardImage() {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 680; const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1080, 680); g.addColorStop(0, '#1e1b17'); g.addColorStop(1, '#29221a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 680); ctx.strokeStyle = '#cfa96b'; ctx.lineWidth = 5; ctx.strokeRect(28, 28, 1024, 624);
    ctx.fillStyle = '#cfa96b'; ctx.font = 'bold 28px Cairo, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MED26 FOUNDATION 2 • OFFICIAL SCORE CARD', 540, 105);
    ctx.fillStyle = '#ebd2a4'; ctx.font = '900 96px Cairo, Arial'; ctx.fillText(document.getElementById('report-score-20').innerText, 540, 260);
    ctx.fillStyle = '#6ee7b7'; ctx.font = 'bold 30px Cairo, sans-serif'; ctx.fillText(document.getElementById('report-score-badge').innerText, 540, 330);
    [{ l: 'الصحيحة', v: document.getElementById('sc-correct').innerText, x: 220 }, { l: 'أعلى سلسلة', v: document.getElementById('sc-streak').innerText, x: 540 }, { l: 'الوقت', v: document.getElementById('sc-time').innerText, x: 860 }].forEach(b => {
        ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(b.x - 135, 390, 270, 130); ctx.strokeStyle = 'rgba(207,169,107,0.45)'; ctx.strokeRect(b.x - 135, 390, 270, 130);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 40px Cairo'; ctx.fillText(b.v, b.x, 455); ctx.fillStyle = '#c4baa8'; ctx.font = 'bold 20px Cairo'; ctx.fillText(b.l, b.x, 498);
    });
    ctx.fillStyle = '#c4baa8'; ctx.font = 'bold 22px Arial'; ctx.fillText('MED26 JAZAN UNIVERSITY • Done by Lester Crest', 540, 595);
    const a = document.createElement('a'); a.download = 'MED26_ScoreCard.png'; a.href = c.toDataURL('image/png'); a.click();
}

function shareCurrentChallengeLink(includeMyScore = false) {
    const withScore = includeMyScore || !document.getElementById('view-report')?.classList.contains('hidden');
    const { url, count } = build1v1ChallengeUrl(withScore);
    const msg = withScore && lastFinishedSessionSummary
        ? `⚔️ تم نسخ رابط تحدي 1v1 (${count} محطة) متضمّناً اسمك ودرجتك (${lastFinishedSessionSummary.ok}/${lastFinishedSessionSummary.total}) ووقتك (${formatSecMMSS(lastFinishedSessionSummary.sec)})!\nأرسله لصاحبك الآن لمقارنة النتائج وجهاً لوجه 🔥`
        : `⚔️ تم نسخ رابط تحدي 1v1 (${count} محطة)! (ولمقارنة الدرجة والوقت تلقائياً، أنهِ الجلسة وانسخ الرابط من شاشة النتيجة).`;
    navigator.clipboard.writeText(url)
        .then(() => alert(msg))
        .catch(() => prompt('انسخ رابط تحدي 1v1:', url));
}

function createDirectFriendChallenge() {
    const isTheory = document.body.dataset.track === 'theory';
    const trackPool = getTrackVisibleQuestions();
    const pool = [...trackPool].sort(() => Math.random() - 0.5).slice(0, Math.min(10, trackPool.length));
    if (!pool.length) {
        alert(isTheory ? 'لا توجد أسئلة نظري منشورة حالياً لبدء تحدي 1v1.' : 'لا توجد محطات عملي متاحة حالياً لبدء تحدي 1v1.');
        return;
    }
    const unit = isTheory ? 'سؤال' : 'محطة';
    startExamSimulator(pool, `⚔️ تحدي صاحبي 1v1 (${pool.length} ${unit})`, { opponent: null, creatorMode: true });
}

function printCustomPDF(mode = 'both') {
    const ids = mode === 'mistakes' ? [...mistakeIds] : mode === 'bookmarks' ? [...bookmarkIds] : Array.from(new Set([...mistakeIds, ...bookmarkIds]));
    const list = questionsDB.filter(q => ids.includes(q.id));
    if (!list.length) { alert('سلة الأخطاء والمفضلة فارغة حالياً!'); return; }
    document.getElementById('print-pdf-container').innerHTML = `<div style="text-align:center;border-bottom:3px solid #b88f4d;padding-bottom:12px;margin-bottom:20px;"><h1 style="font-size:22px;font-weight:900;margin:0;">ملف المراجعة الشخصي | MED26 (${list.length})</h1></div>` + list.map((q, i) => `
        <div class="print-station-box"><div style="display:flex;justify-content:space-between;border-bottom:1px solid #ddd;padding-bottom:5px;margin-bottom:8px;font-size:12px;font-weight:bold;"><span>#${i + 1} • ${q.subject} (${q.lab})</span><span>${q.year || ''}</span></div>
        <div style="text-align:left;" dir="ltr"><div style="font-weight:800;font-size:14px;margin-bottom:6px;white-space:pre-line;">${q.q}</div><div style="padding:8px;background:#eefaf4;border:1px solid #10b981;border-radius:8px;font-size:13px;font-weight:bold;">${q.a}</div></div>
        ${personalNotes[q.id] ? `<div style="margin-top:6px;font-size:12px;"><strong>📝 ملاحظتي:</strong> ${personalNotes[q.id]}</div>` : ''}</div>`).join('');
    setTimeout(() => window.print(), 300);
}

// ================= 10. جدول الختم (Checklist) + مؤقت بومودورو =================
function getChecklistData() { try { return JSON.parse(localStorage.getItem('med26_f2_lab_checklist') || '{}'); } catch (e) { return {}; } }
function triggerChecklistCelebration(evt) {
    playToneSequence([587.33, 880, 1174.66], 'triangle', 0.12, 0.07, 0.18);
    const r = evt?.target?.getBoundingClientRect() || { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 10, height: 10 };
    const cols = ['#fbbf24', '#10b981', '#f43f5e', '#8b5cf6', '#38bdf8'];
    for (let i = 0; i < 20; i++) {
        const p = document.createElement('div');
        p.style.cssText = `position:fixed;left:${r.left + r.width/2}px;top:${r.top + r.height/2}px;width:7px;height:7px;background:${cols[i % cols.length]};border-radius:50%;pointer-events:none;z-index:9999;`;
        document.body.appendChild(p);
        const ang = Math.random() * Math.PI * 2, v = 45 + Math.random() * 85;
        p.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(ang)*v}px,${Math.sin(ang)*v+40}px) scale(0.2)`, opacity: 0 }], { duration: 650 }).onfinish = () => p.remove();
    }
}
function saveChecklistItem(labId, field, value, evt) {
    const d = getChecklistData(); if (!d[labId]) d[labId] = {}; d[labId][field] = value;
    localStorage.setItem('med26_f2_lab_checklist', JSON.stringify(d));
    if (field !== 'notes' && value === true) triggerChecklistCelebration(evt);
    updateChecklistProgressUI();
}
function updateChecklistProgressUI() {
    const d = getChecklistData(), labs = window.F2_OSPE_LABS || [];
    let checks = 0, studied = 0;
    labs.forEach(l => { const r = d[l.id] || {}; if (r.study1) studied++; ['study1','rev1','rev2','rev3','qs'].forEach(f => { if (r[f]) checks++; }); });
    const pct = labs.length ? Math.round((checks / (labs.length * 5)) * 100) : 0;
    const bar = document.getElementById('cl-progress-bar'), txt = document.getElementById('cl-progress-text'), b = document.getElementById('nav-cl-badge'), mb = document.getElementById('mob-cl-badge'), hl = document.getElementById('hero-quick-labs');
    if (bar) bar.style.width = `${pct}%`;
    if (txt) txt.innerText = `أنجزت مذاكرة ${studied} من ${labs.length} (${pct}%) 🎉`;
    if (b) b.innerText = `${studied}/${labs.length}`;
    if (mb) mb.innerText = `${studied}/${labs.length}`;
    if (hl) hl.innerText = `✅ ${studied}/${labs.length} (${labs.length ? Math.round((studied / labs.length) * 100) : 0}%)`;
}
function openLabChecklistModal() {
    let m = document.getElementById('f2-checklist-modal');
    if (!m) { m = document.createElement('div'); m.id = 'f2-checklist-modal'; m.className = 'fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-2 sm:p-4 overflow-y-auto'; document.body.appendChild(m); }
    const d = getChecklistData(), labs = window.F2_OSPE_LABS || [];
    const rows = labs.map(l => {
        const r = d[l.id] || {}, cb = f => `<td class="p-2 text-center border-b border-slate-700/60"><input type="checkbox" ${r[f] ? 'checked' : ''} onchange="saveChecklistItem('${l.id}','${f}',this.checked,event)" class="w-5 h-5 rounded accent-emerald-500 cursor-pointer"></td>`;
        return `<tr class="hover:bg-slate-800/60"><td class="p-2 text-center font-black text-xs border-b border-slate-700/60 text-amber-400">${l.num}</td><td class="p-2 border-b border-slate-700/60"><span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold text-white inline-block" style="background:${l.color}">${l.subject}</span></td><td class="p-2 font-bold text-xs text-slate-100 border-b border-slate-700/60" dir="ltr" style="text-align:left">${l.title}</td>${cb('study1')}${cb('rev1')}${cb('rev2')}${cb('rev3')}${cb('qs')}<td class="p-2 border-b border-slate-700/60 min-w-[140px]"><input type="text" value="${(r.notes || '').replace(/"/g, '&quot;')}" placeholder="ملاحظة..." oninput="saveChecklistItem('${l.id}','notes',this.value)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"></td></tr>`;
    }).join('');
    m.innerHTML = `<div class="bg-slate-900 border-2 border-amber-500/40 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-right" dir="rtl">
        <div class="p-4 bg-slate-800 border-b border-slate-700 flex flex-wrap justify-between items-center gap-3">
            <div><h2 class="text-lg font-black text-amber-400">✅ خطة وChecklist لابات F2 OSPE (${labs.length} Labs)</h2><p id="cl-progress-text" class="text-xs text-slate-300 mt-1 font-bold"></p></div>
            <div class="flex gap-2"><button onclick="if(confirm('تصفير الجدول؟')){localStorage.removeItem('med26_f2_lab_checklist');openLabChecklistModal();}" class="px-3 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-bold">🗑️ تصفير</button><button onclick="document.getElementById('f2-checklist-modal').classList.add('hidden')" class="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black">✖ إغلاق</button></div>
            <div class="w-full bg-slate-950 h-2.5 rounded-full overflow-hidden"><div id="cl-progress-bar" class="bg-gradient-to-r from-emerald-500 to-amber-400 h-full" style="width:0%"></div></div>
        </div>
        <div class="overflow-auto p-3 sm:p-5"><table class="w-full border-collapse text-right"><thead><tr class="bg-slate-800 text-amber-300 text-xs font-black"><th class="p-2 text-center">#</th><th class="p-2 text-center">Subject</th><th class="p-2 text-left" dir="ltr">Lab Title</th><th class="p-2 text-center">Study 1</th><th class="p-2 text-center">Rev 1</th><th class="p-2 text-center">Rev 2</th><th class="p-2 text-center">Rev 3</th><th class="p-2 text-center">Qs</th><th class="p-2">Notes</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>`;
    m.classList.remove('hidden'); updateChecklistProgressUI();
}
function updatePomoUI() {
    const s = formatPomoTime(pomoTimeLeft);
    const m1 = document.getElementById('pomo-mini-time'), m2 = document.getElementById('pomo-main-time'), b = document.getElementById('pomo-toggle-btn'), bar = document.getElementById('pomo-prog-bar');
    if (m1) m1.innerText = s; if (m2) m2.innerText = s; if (b) b.innerText = pomoIsRunning ? '⏸ إيقاف' : '▶ ابدأ المؤقت';
    if (bar && pomoTotalTime > 0) bar.style.width = `${Math.min(100, Math.round(((pomoTotalTime - pomoTimeLeft) / pomoTotalTime) * 100))}%`;
}
function togglePomoTimer() {
    if (pomoIsRunning) { clearInterval(pomoInterval); pomoIsRunning = false; }
    else {
        pomoIsRunning = true; playPomoStartSound();
        pomoInterval = setInterval(() => {
            if (pomoTimeLeft > 0) { pomoTimeLeft--; updatePomoUI(); }
            else { clearInterval(pomoInterval); pomoIsRunning = false; playOspeBell(); updatePomoUI(); alert(pomoMode === 'focus' ? '🎉 انتهى وقت المذاكرة!' : '⚡ انتهت الاستراحة!'); }
        }, 1000);
    }
    updatePomoUI();
}
function setPomoCustomMinutes(mins, mode = 'focus') {
    const c = Math.max(1, Math.min(240, parseInt(mins, 10) || 25));
    clearInterval(pomoInterval); pomoIsRunning = false; pomoMode = mode;
    if (mode === 'focus') localStorage.setItem('med26_pomo_custom_min', String(c));
    pomoTimeLeft = c * 60; pomoTotalTime = pomoTimeLeft;
    const inp = document.getElementById('pomo-custom-input'); if (inp) inp.value = c;
    updatePomoUI();
}
function hidePomodoroWidget() { localStorage.setItem('med26_hide_pomo', '1'); document.getElementById('med26-pomo-widget')?.classList.add('hidden'); }
function togglePomodoroVisibility() {
    const w = document.getElementById('med26-pomo-widget'); if (!w) return;
    if (w.classList.contains('hidden')) { localStorage.removeItem('med26_hide_pomo'); w.classList.remove('hidden'); } else hidePomodoroWidget();
}

// ================= 11. لوحة المتصدرين (مع هياكل تحميل نابضة) + المناضل AI + نبض الدفعة =================
function renderScoreboardSkeleton(con) {
    con.innerHTML = Array.from({ length: 4 }).map(() => `
        <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 space-y-3">
            <div class="med26-skel h-5 w-48"></div>
            <div class="space-y-2">${Array.from({ length: 4 }).map(() => `<div class="med26-skel h-10 w-full"></div>`).join('')}</div>
        </div>`).join('');
}

function buildScoreboardHTML() {
    const user = localStorage.getItem('med26_username') || 'طالب MED26', sbU = document.getElementById('sb-current-user'), con = document.getElementById('scoreboard-four-lists');
    if (sbU) sbU.innerText = user; if (!con) return;
    const mySolved = getTotalSolvedCount(), myBestT = parseInt(localStorage.getItem('med26_best_sim_time') || '0', 10), myBestS = Math.max(parseInt(localStorage.getItem('med26_best_streak') || '0', 10), currentStreak), myW = parseInt(localStorage.getItem('med26_challenge_wins') || '0', 10);
    const boards = [
        { title: '🏆 أكثر 10 طلاب حلّوا أسئلة', unit: 'محطة', desc: true, f: 'solved', my: mySolved },
        { title: '⚡ أسرع 10 في المحاكي', unit: 'ثانية', desc: false, f: 'bestTime', my: myBestT > 0 ? myBestT : null },
        { title: '🔥 أعلى 10 في الـ Streak', unit: 'متتالية', desc: true, f: 'bestStreak', my: myBestS },
        { title: '⚔️ أكثر 10 فوزاً بالتحديات', unit: 'فوز', desc: true, f: 'wins', my: myW }
    ];
    con.innerHTML = boards.map(b => {
        let list = (Array.isArray(globalLivePlayers) ? globalLivePlayers : []).filter(p => p && p.name && p[b.f] > 0).map(p => ({ name: p.name, val: p[b.f], me: p.name.toLowerCase() === user.toLowerCase() }));
        if (b.my > 0 && !list.some(i => i.me)) list.push({ name: user, val: b.my, me: true });
        list.sort((a, z) => b.desc ? z.val - a.val : a.val - z.val); list = list.slice(0, 10);
        const rows = !list.length ? `<div class="text-center py-5 text-xs text-[var(--text-muted)] font-bold">لا توجد نتائج مسجلة بعد 🚀</div>` : list.map((it, idx) => {
            const rb = idx === 0 ? '👑 🥇' : idx === 1 ? '⚡ 🥈' : idx === 2 ? '🔥 🥉' : `#${idx + 1}`;
            const st = idx === 0 ? 'rank-1-fx border-2' : idx === 1 ? 'rank-2-fx border-2' : idx === 2 ? 'rank-3-fx border-2' : it.me ? 'bg-amber-500/25 border-amber-400 text-amber-200' : 'bg-[var(--bg-card)] border-[var(--border-color)]';
            return `<div class="flex justify-between items-center px-3.5 py-2.5 rounded-xl border ${st} text-xs sm:text-sm font-bold"><div class="flex items-center gap-2"><span class="min-w-[34px] text-center font-black">${rb}</span><span>${it.name} ${it.me ? '<span class="text-amber-300">(أنت ⭐)</span>' : ''}</span></div><span class="kw-highlight text-xs">${it.val} ${b.unit}</span></div>`;
        }).join('');
        return `<div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 space-y-3"><h3 class="text-sm sm:text-base font-black text-[var(--gold-bright)] border-b border-[var(--border-color)] pb-2">${b.title}</h3><div class="space-y-1.5">${rows}</div></div>`;
    }).join('');
}
async function renderScoreboardLists() {
    const con = document.getElementById('scoreboard-four-lists');
    const CACHE_TTL_MS = 300000; // 5 دقائق كاش محلي للسكور بورد لتقليل استهلاك Firebase
    if (!globalLivePlayers.length) {
        try {
            const cached = JSON.parse(localStorage.getItem('med26_scoreboard_cache_v1') || 'null');
            if (Array.isArray(cached) && cached.length) globalLivePlayers = cached;
        } catch (e) {}
    }
    const cachedTs = parseInt(localStorage.getItem('med26_scoreboard_cache_ts') || '0', 10);
    const lastTs = Math.max(lastScoreboardFetchTime, cachedTs);
    const needFetch = !isFetchingScores && (Date.now() - lastTs > CACHE_TTL_MS || !globalLivePlayers.length);
    if (con && !globalLivePlayers.length && needFetch) {
        renderScoreboardSkeleton(con);
    } else {
        buildScoreboardHTML();
    }
    if (needFetch) {
        isFetchingScores = true; lastScoreboardFetchTime = Date.now();
        try { if (typeof window.syncLiveScoreboard === 'function') await window.syncLiveScoreboard(false, true); } catch (e) {}
        buildScoreboardHTML();
        isFetchingScores = false;
    }
}
function openAiTutor() { document.getElementById('ai-tutor-drawer')?.classList.remove('drawer-closed'); if (typeof window.updateAiTutorStationContext === 'function') window.updateAiTutorStationContext(); }
function closeAiTutor() { document.getElementById('ai-tutor-drawer')?.classList.add('drawer-closed'); }
function appendChatMessage(role, htmlText) {
    const box = document.getElementById('ai-chat-messages'); if (!box) return;
    const d = document.createElement('div'); d.className = role === 'user' ? 'user-msg-bubble p-3 ml-6 font-bold text-xs' : 'ai-msg-bubble p-3.5 mr-2 text-xs whitespace-pre-line leading-relaxed';
    d.innerHTML = htmlText; box.appendChild(d); box.scrollTop = box.scrollHeight;
}
function updateAiTutorStationContext() {}
function askAiPreset() {}
function configureUserApiKey() {}
function sendCustomAiMessage() {}
function changeUsernamePrompt() {}
function syncLiveScoreboard() {}

function hideCohortToast() { document.getElementById('live-cohort-toast')?.classList.remove('toast-visible'); }
function showCohortToast(msg, icon = '🔥') {
    if (document.body.classList.contains('med26-zen-mode')) return;
    const t = document.getElementById('live-cohort-toast'); if (!t) return;
    document.getElementById('cohort-toast-text').innerText = msg;
    document.getElementById('cohort-toast-icon').innerText = icon;
    t.classList.add('toast-visible'); clearTimeout(cohortToastTimer); cohortToastTimer = setTimeout(hideCohortToast, 6000);
}
async function pollLiveCohortActivity() {
    // تم إيقاف سحب scores.json الدوري كل 90 ثانية لتوفير 95%+ من باندويث Firebase
    if (document.hidden || initialPulseShown) return;
    try {
        const cached = Array.isArray(globalLivePlayers) && globalLivePlayers.length
            ? globalLivePlayers
            : JSON.parse(localStorage.getItem('med26_scoreboard_cache_v1') || '[]');
        if (!Array.isArray(cached) || !cached.length) return;
        initialPulseShown = true;
        const me = (localStorage.getItem('med26_username') || '').toLowerCase();
        const top = cached.filter(p => p?.name && p.name.toLowerCase() !== me && p.solved > 0).sort((a, b) => b.solved - a.solved)[0];
        if (top) setTimeout(() => showCohortToast(`يتصدر الدفعة حالياً ${top.name} بـ ${top.solved} محطة! نافسه الآن 💪`, '👑'), 8000);
    } catch (e) {}
}
setTimeout(pollLiveCohortActivity, 4500);

// ================= 12. بوابة بطاقات أنكي المستقلة (لا تحمّل أي بيانات إلا عند دخول anki.html) =================
function openAnkiPage(opts = {}) {
    const params = new URLSearchParams();
    if (document.body.dataset.track === 'theory') params.set('track', 'theory');
    if (opts.kind && opts.kind !== 'all') params.set('kind', opts.kind);
    if (opts.source) params.set('source', opts.source);
    if (opts.custom) params.set('custom', '1');
    const qs = params.toString();
    window.location.href = qs ? `anki.html?${qs}` : 'anki.html';
}

function getMedQuestDueCount() {
    try {
        const srs = JSON.parse(localStorage.getItem('med26_mq_srs_v1') || '{}');
        if (!srs || typeof srs !== 'object') return 0;
        const now = Date.now();
        return Object.values(srs).filter(r => r && (r.interval === 0 || (typeof r.dueDate === 'number' && r.dueDate > 0 && r.dueDate <= now))).length;
    } catch (e) { return 0; }
}

function updateMedQuestStatsUI() {
    try {
        const getLen = (k) => { const a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a.length : 0; };
        const setT = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
        const dueCnt = getMedQuestDueCount();
        setT('home-mq-due', dueCnt);
        setT('home-mq-mastered', getLen('med26_mq_mastered'));
        setT('home-mq-bookmarks', getLen('med26_mq_bookmarks'));
        setT('home-mq-mistakes', getLen('med26_mq_mistakes'));
        const dueBanner = document.getElementById('home-mq-due-banner');
        if (dueBanner) dueBanner.classList.toggle('due-active-highlight', dueCnt > 0);
    } catch (e) {}
}

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const zm = document.getElementById('zoom-modal');
        if (zm && !zm.classList.contains('hidden')) { closeZoomModal(); return; }
        if (document.body.classList.contains('med26-zen-mode')) { toggleZenFocusMode(false); return; }
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (document.getElementById('view-trainer')?.classList.contains('hidden')) return;
    if (e.code === 'ArrowLeft') { e.preventDefault(); nextQuestion(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); prevQuestion(); }
});

window.addEventListener('DOMContentLoaded', () => {
    updateStatsUI(); updateMedQuestStatsUI(); updateContinueSessionBtnUI(); pickRandomSpotOfTheDay(false); updateMistakeToastMenuLabel(); fixTheorySubjectCardTopBorders(); applyReaderFontScale(getReaderFontScale()); applyTrainerLayout(getTrainerLayoutMode());
    const params = new URLSearchParams(window.location.search);
    if ((params.get('challenge') || params.get('station')) && sessionStorage.getItem('med26_session_agreed') === '1') { acceptDisclaimer(); return; }
    if (window.location.hash === '#/anki') { openAnkiPage(); return; }
    const def = document.body.dataset.defaultView || 'home';
    if (def === 'atlas') renderAtlasGrid();
    if (def === 'scoreboard') renderScoreboardLists();
    if (def === 'custom') updateCustomCount();
});
