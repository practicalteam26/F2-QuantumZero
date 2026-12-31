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
var isTheoryMock40Mode = false;
var isBlitzMode = false;
var currentStationAnswered = false;
var sessionResults = {};
var sessionStartTime = Date.now();
var currentStreak = parseInt(localStorage.getItem('med26_live_streak') || '0', 10) || 0;
function isLeaderboardHidden() { return localStorage.getItem('med26_lb_hidden') === '1'; }
window.isLeaderboardHidden = isLeaderboardHidden;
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
    anki: 'قسم بطاقات النظري التفاعلية | MED26',
    'anki-player': 'جلسة بطاقات النظري التفاعلية | MED26'
};
var MULTI_PAGE_FILES = { home: 'practical.html', atlas: 'atlas.html', custom: 'custom.html', scoreboard: 'scoreboard.html' };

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
var lastScoreboardFetchTime = 0;
var isFetchingScores = false;
var prevCohortSnapshot = {};
var cohortToastTimer = null;
var initialPulseShown = false;

// ================= تطبيق المظهر المحفوظ (داكن / أسود عميق AMOLED / فاتح) =================
function applyThemeMode(mode) {
    const valid = ['dark', 'amoled', 'light'].includes(mode) ? mode : 'dark';
    document.body.classList.remove('light-mode', 'amoled-mode');
    document.documentElement.classList.remove('light-mode', 'amoled-mode');
    if (valid === 'light') { document.body.classList.add('light-mode'); document.documentElement.classList.add('light-mode'); }
    else if (valid === 'amoled') { document.body.classList.add('amoled-mode'); document.documentElement.classList.add('amoled-mode'); }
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
        const isMobUa = /Android|iPhone|iPod|Mobile|Tablet/i.test(ua);
        const isCoarseTouch = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
        if (isIPad || isMobUa || isCoarseTouch) document.documentElement.classList.add('is-ipad-or-touch');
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

// ================= نظام الإشعارات الأنيقة ونوافذ التأكيد الموحّدة (بديل alert و confirm) =================
window.med26Toast = function(message, tone = 'info', duration = 3800) {
    let stack = document.getElementById('med26-toast-stack');
    if (!stack) {
        stack = document.createElement('div');
        stack.id = 'med26-toast-stack';
        stack.dir = 'rtl';
        document.body.appendChild(stack);
    }
    const icons = { success: '✅', warn: '⚠️', error: '❌', info: '✦' };
    const autoTone = tone !== 'info' ? tone
        : (/✅|🎉|📋|تم النسخ|بنجاح|أحسنت|بطل/.test(message) ? 'success'
        : (/⚠️|يرجى|اختر|اكتب|فارغة|لا توجد/.test(message) ? 'warn'
        : (/❌|تعذر|خطأ/.test(message) ? 'error' : 'info')));

    const item = document.createElement('div');
    item.className = `med26-toast-item tone-${autoTone}`;
    const iconSpan = document.createElement('span');
    iconSpan.className = 'text-base shrink-0 leading-none';
    iconSpan.textContent = icons[autoTone] || '✦';
    const textSpan = document.createElement('span');
    textSpan.className = 'flex-1 min-w-0 whitespace-pre-line';
    textSpan.textContent = String(message || '');
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-black shrink-0 inline-flex items-center justify-center transition';
    closeBtn.textContent = '✕';

    const dismiss = () => {
        if (item._dismissed) return;
        item._dismissed = true;
        item.classList.add('is-leaving');
        setTimeout(() => item.remove(), 240);
    };
    closeBtn.onclick = dismiss;
    item.appendChild(iconSpan);
    item.appendChild(textSpan);
    item.appendChild(closeBtn);
    stack.appendChild(item);

    while (stack.children.length > 3) stack.firstElementChild?.remove();
    setTimeout(dismiss, duration);
};

window.med26Confirm = function(message, opts = {}) {
    return new Promise((resolve) => {
        let modal = document.getElementById('med26-confirm-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'med26-confirm-modal';
            modal.dir = 'rtl';
            document.body.appendChild(modal);
        }
        const title = opts.title || 'تأكيد الإجراء';
        const confirmText = opts.confirmText || 'نعم، متابعة';
        const cancelText = opts.cancelText || 'إلغاء';
        const isDanger = !!opts.danger;

        const finish = (val) => {
            modal.classList.remove('open');
            document.removeEventListener('keydown', onEsc);
            resolve(val);
        };
        const onEsc = (e) => { if (e.key === 'Escape') finish(false); };
        document.addEventListener('keydown', onEsc);
        modal.onclick = (e) => { if (e.target === modal) finish(false); };

        modal.innerHTML = `<div class="med26-obsidian-card med26-modal-panel text-right space-y-4" onclick="event.stopPropagation()">
            <div class="flex items-center gap-2.5 border-b border-white/10 pb-3">
                <span class="w-9 h-9 rounded-xl ${isDanger ? 'bg-rose-500/20 border border-rose-400/40 text-rose-300' : 'bg-white/5 border border-[var(--border-color)] text-[var(--gold-bright)]'} flex items-center justify-center text-base shrink-0">${isDanger ? '🗑️' : '✦'}</span>
                <h3 class="text-sm sm:text-base font-black text-white">${title}</h3>
            </div>
            <p class="text-xs sm:text-sm font-bold text-[var(--text-muted)] leading-relaxed"></p>
            <div class="flex items-center justify-end gap-2 pt-2">
                <button type="button" id="med26-cfm-cancel" class="med26-slim-pill !rounded-xl px-4 py-2 text-xs font-extrabold">${cancelText}</button>
                <button type="button" id="med26-cfm-ok" class="${isDanger ? 'bg-rose-600 hover:bg-rose-500 text-white' : 'gold-btn'} rounded-xl px-5 py-2 text-xs font-black transition cursor-pointer">${confirmText}</button>
            </div>
        </div>`;
        modal.querySelector('p').textContent = String(message || '');
        modal.querySelector('#med26-cfm-cancel').onclick = () => finish(false);
        modal.querySelector('#med26-cfm-ok').onclick = () => finish(true);
        modal.classList.add('open');
    });
};

window.resetLabChecklistWithConfirm = async function() {
    const ok = await window.med26Confirm('هل تريد تصفير جميع علامات وملاحظات جدول الختم؟', {
        title: 'تصفير جدول الختم',
        confirmText: 'تصفير الآن',
        cancelText: 'تراجع',
        danger: true
    });
    if (ok) {
        localStorage.removeItem('med26_f2_lab_checklist');
        openLabChecklistModal();
        window.med26Toast('تم تصفير جدول الختم بنجاح', 'success');
    }
};

// ================= 1. بناء هيكل الواجهة الموحّد لجميع الصفحات =================
(function mountUnifiedAppShell() {
    const root = document.getElementById('app-root');
    if (!root) return;

    const defView = document.body.dataset.defaultView || 'home';
    const isSubPage = defView !== 'home';
    const isTheoryPage = (document.body.dataset.track || '').toLowerCase() === 'theory';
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
        <label class="med26-custom-chip">
            <input type="checkbox" value="${y}" checked onchange="updateCustomCount()" class="w-3.5 h-3.5"> <span>${y}</span>
        </label>`).join('');

    root.innerHTML = `
    <!-- شريط تقدّم التمرير الفوري (2px) -->
    <div id="med26-scroll-progress" aria-hidden="true"></div>
    <!-- هالة إضاءة ذهبية ناعمة تتبع المؤشر على سطح المكتب -->
    <div id="med26-site-cursor-glow" aria-hidden="true"></div>

    <!-- المسرح المعماري الداكن المطابق للبوابة الرئيسية الفخمة (بدون صورة • ذهبي غني للعملي وقرمزي ملكي للنظري) -->
    <div id="bg-Stage" class="med26-site-stage" aria-hidden="true">
        <div class="med26-portal-gridlines"></div>
        <div class="med26-beam-line med26-beam-1"></div>
        <div class="med26-beam-line med26-beam-2"></div>
        <div class="med26-beam-line med26-beam-3"></div>
        <div class="med26-portal-orb med26-orb-gold"></div>
        <div class="med26-portal-orb med26-orb-crimson"></div>
        <div class="med26-gold-mote med26-mote-1"></div>
        <div class="med26-gold-mote med26-mote-2"></div>
        <div class="med26-gold-mote med26-mote-3"></div>
        <div class="med26-gold-mote med26-mote-4"></div>
        <img data-logo alt="" class="med26-site-watermark">
        <div class="med26-silk-bg">
            <svg class="med26-silk-svg-a" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <linearGradient id="siteSilkWaveA" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" style="stop-color:var(--silk-a-1, #fff1cc);stop-opacity:var(--silk-a-op1, 0.40)"/>
                        <stop offset="48%" style="stop-color:var(--silk-a-2, #d8af67);stop-opacity:var(--silk-a-op2, 0.26)"/>
                        <stop offset="100%" style="stop-color:var(--silk-a-3, #7d5b20);stop-opacity:var(--silk-a-op3, 0.02)"/>
                    </linearGradient>
                    <linearGradient id="siteSilkStrokeA" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" style="stop-color:var(--silk-stroke-a-edge, #cfa96b);stop-opacity:0.05"/>
                        <stop offset="50%" style="stop-color:var(--silk-stroke-a-mid, #fff2ce);stop-opacity:var(--silk-stroke-a-op, 0.62)"/>
                        <stop offset="100%" style="stop-color:var(--silk-stroke-a-edge, #cfa96b);stop-opacity:0.05"/>
                    </linearGradient>
                </defs>
                <path d="M-120,170 C240,10 510,410 880,200 C1160,40 1350,250 1580,100 L1580,320 C1300,460 1090,235 830,400 C450,615 210,230 -120,390 Z" fill="url(#siteSilkWaveA)"/>
                <path d="M-100,265 C270,105 520,475 900,275 C1190,125 1370,305 1580,175" fill="none" stroke="url(#siteSilkStrokeA)" stroke-width="2.4"/>
            </svg>
            <svg class="med26-silk-svg-b" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <linearGradient id="siteSilkWaveB" x1="100%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" style="stop-color:var(--silk-b-1, #ebd2a4);stop-opacity:var(--silk-b-op1, 0.30)"/>
                        <stop offset="48%" style="stop-color:var(--silk-b-2, #b8883a);stop-opacity:var(--silk-b-op2, 0.22)"/>
                        <stop offset="100%" style="stop-color:var(--silk-b-3, #3b2a10);stop-opacity:var(--silk-b-op3, 0.02)"/>
                    </linearGradient>
                    <linearGradient id="siteSilkStrokeB" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" style="stop-color:var(--silk-stroke-b-edge, #b8883a);stop-opacity:0.04"/>
                        <stop offset="50%" style="stop-color:var(--silk-stroke-b-mid, #fce8bd);stop-opacity:var(--silk-stroke-b-op, 0.46)"/>
                        <stop offset="100%" style="stop-color:var(--silk-stroke-b-edge, #b8883a);stop-opacity:0.04"/>
                    </linearGradient>
                </defs>
                <path d="M-140,460 C230,275 560,605 950,375 C1220,225 1390,390 1600,255 L1600,505 C1320,640 1130,415 845,580 C470,775 190,480 -140,645 Z" fill="url(#siteSilkWaveB)"/>
                <path d="M-110,535 C270,365 565,650 945,445 C1230,295 1385,445 1590,325" fill="none" stroke="url(#siteSilkStrokeB)" stroke-width="2"/>
            </svg>
        </div>
    </div>
    <div id="cinematic-fog-stage" class="hidden">
        <div class="fog-layer fog-top-spotlight"></div>
        <div class="fog-layer fog-cloud-right"></div>
        <div class="fog-layer fog-cloud-left"></div>
        <div class="fog-layer fog-bottom-glow"></div>
    </div>

    <!-- شريط التقدّم النحيف المثبّت أعلى شاشة الأسئلة (3px) -->
    <div id="trainer-top-progress-wrap" class="hidden"><div id="trainer-top-progress-bar"></div></div>

    <div id="disclaimer-modal" ${isSubPage ? 'style="display:none;"' : ''}></div>

    <!-- شريط علوي رفيع + شريط أدوات مصغّر بصف واحد مطابق 100% للبوابة الرئيسية الفخمة -->
    <header id="main-header" class="relative z-40 med26-luxury-header">
        <div class="med26-site-topstrip">MED26 JAZAN UNIVERSITY • FOUNDATION 2 INTERACTIVE PORTAL • دفعة 26 • طب جازان</div>
        <div id="main-header-inner" class="med26-slim-nav">
            <!-- اليمين: الشعار والعنوان المضغوط -->
            <div class="flex items-center gap-2.5 cursor-pointer shrink-0" onclick="switchView('home')">
                <img data-logo alt="MED26 Logo" class="h-8 sm:h-9 w-auto object-contain shrink-0 drop-shadow">
                <div class="text-right leading-tight">
                    <div class="flex items-center gap-1.5">
                        <h1 class="font-black text-xs sm:text-sm tracking-wide text-[#ebd2a4] whitespace-nowrap">منصة OSPE التفاعلية | F2</h1>
                    </div>
                    <p class="text-[10px] text-[var(--text-muted)] font-bold line-clamp-1">بنك التجميعات والتدريبات • طب جازان</p>
                </div>
            </div>

            <!-- الوسط: روابط التنقل الرفيعة بصف واحد (نفس أسلوب البوابة الرئيسية الفخمة) -->
            <nav id="desktop-nav-row" class="hidden lg:flex items-center justify-center">
                <div id="desktop-main-nav" class="flex items-center gap-1">
                    <button onclick="switchView('home')" id="nav-home" class="med26-nav-link ${defView === 'home' ? 'active' : ''}">الرئيسية</button>
                    <button onclick="switchView('atlas')" id="nav-atlas" class="med26-nav-link ${defView === 'atlas' ? 'active' : ''}">الأطلس البصري</button>
                    <button onclick="openLabChecklistModal()" id="nav-checklist-btn" type="button" class="med26-nav-link inline-flex items-center gap-1"><span>Checklist</span><span id="nav-cl-badge" class="med26-nav-count">0/12</span></button>
                    <button onclick="startTraining({source:'mistakes'})" id="nav-mistakes-btn" type="button" class="med26-nav-link inline-flex items-center gap-1"><span>أخطائي</span><span id="nav-mistakes-badge" class="med26-nav-count">0</span></button>
                    <button onclick="switchView('scoreboard')" id="nav-scoreboard" class="med26-nav-link inline-flex items-center gap-1 ${defView === 'scoreboard' ? 'active' : ''}"><span>🏆 المتصدرين</span></button>
                </div>
            </nav>

            <!-- اليسار: أزرار صغيرة مصقولة (المستخدم + التبديل + أدواتي) -->
            <div id="header-actions-group" class="flex items-center gap-1.5 shrink-0">
                <div id="top-dhikr-pill" onclick="rotateGlobalAdhkar()" title="اضغط للذكر التالي" class="hidden">
                    <span>📿</span><span class="live-dhikr-text">${initDhikr}</span>
                </div>

                <button id="top-user-badge" onclick="changeUsernamePrompt()" class="med26-slim-pill flex items-center gap-1.5">
                    <span>👤</span><span id="top-username-text" class="text-[var(--gold-bright)] font-black max-w-[92px] truncate">${savedUser}</span>
                </button>

                <!-- قائمة أدواتي الموحّدة المصغّرة (للكمبيوتر والآيباد) -->
                <div id="my-tools-dropdown-wrap" class="relative hidden lg:block">
                    <button type="button" onclick="document.getElementById('my-tools-menu').classList.toggle('hidden')" class="med26-slim-pill flex items-center gap-1"><span>⚙️ أدواتي</span><span class="text-[9px] opacity-75">▼</span></button>
                    <div id="my-tools-menu" class="hidden absolute left-0 mt-2 w-56 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl shadow-2xl p-2 z-50 space-y-1 text-right">
                        <button onclick="openMed26BackupModal();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-white/5 flex items-center justify-between text-[var(--gold-bright)]"><span>💾 نقل التقدّم / نسخ احتياطي</span><span>📲</span></button>
                        <button onclick="printCustomPDF('both');document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span>🖨️ طباعة PDF</span><span>📄</span></button>
                        <button onclick="toggleTheme();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="desktop-theme-label">🖤 تبديل المظهر</span><span>🎨</span></button>
                        <button onclick="toggleBgMotion();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="desktop-bg-motion-label">⏸️ إيقاف حركة الخلفية</span><span>🌌</span></button>
                        <button onclick="toggleSoundMute();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="desktop-sound-label">🔊 الأصوات: مفعّلة</span><span>🎵</span></button>
                        <button onclick="toggleMistakeToastsPref();document.getElementById('my-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="toggle-mistake-toasts-label">🔕 إيقاف إشعارات الأخطاء</span><span>🔔</span></button>
                        <a href="https://t.me/Med26JU_bot" target="_blank" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-white/5 flex items-center justify-between text-[var(--gold-bright)] border-t border-[var(--border-color)]/60 pt-2"><span>✈️ بوت الدفعة</span><span dir="ltr">@Med26JU_bot</span></a>
                    </div>
                </div>

                <!-- قائمة أدواتي المصغّرة للجوال والآيباد -->
                <div id="mob-tools-dropdown-wrap" class="relative lg:hidden">
                    <button type="button" onclick="document.getElementById('mob-tools-menu').classList.toggle('hidden')" class="med26-slim-pill flex items-center gap-1"><span>⚙️</span><span class="hidden sm:inline">أدواتي</span></button>
                    <div id="mob-tools-menu" class="hidden absolute left-0 mt-2 w-56 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl shadow-2xl p-2 z-50 space-y-1 text-right">
                        <button id="mob-fav" onclick="startTraining({source:'bookmarks'});document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span>⭐ المفضلة (<span id="mob-fav-count">0</span>)</span><span>⭐</span></button>
                        <button onclick="openMed26BackupModal();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-white/5 flex items-center justify-between text-[var(--gold-bright)]"><span>💾 نقل التقدّم / نسخ احتياطي</span><span>📲</span></button>
                        <button onclick="printCustomPDF('both');document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span>🖨️ طباعة PDF</span><span>📄</span></button>
                        <button onclick="toggleTheme();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="mob-theme-label">🖤 تبديل المظهر</span><span>🎨</span></button>
                        <button onclick="toggleBgMotion();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="mob-bg-motion-label">⏸️ إيقاف حركة الخلفية</span><span>🌌</span></button>
                        <button onclick="toggleSoundMute();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="mob-sound-label">🔊 الأصوات: مفعّلة</span><span>🎵</span></button>
                        <button onclick="toggleMistakeToastsPref();document.getElementById('mob-tools-menu').classList.add('hidden')" class="w-full text-right px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/5 flex items-center justify-between"><span id="mob-toggle-mistake-toasts-label">🔕 إيقاف إشعارات الأخطاء</span><span>🔔</span></button>
                        <a href="https://t.me/Med26JU_bot" target="_blank" class="w-full text-right px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-white/5 flex items-center justify-between text-[var(--gold-bright)] border-t border-[var(--border-color)]/60 pt-2"><span>✈️ بوت الدفعة</span><span dir="ltr">@Med26JU_bot</span></a>
                    </div>
                </div>
            </div>
        </div>

        <!-- شريط تنقّل مصغّر للجوال والتابلت فقط -->
        <div id="mobile-top-nav-row" class="lg:hidden border-t border-[var(--border-color)]/45 px-2.5 py-1">
            <div id="mobile-top-nav" class="med26-mob-nav-strip grid grid-cols-5 gap-1">
                <button onclick="switchView('home')" id="mob-home" class="med26-mob-tab ${defView === 'home' ? 'active' : ''}">🏠 الرئيسية</button>
                <button onclick="switchView('atlas')" id="mob-atlas" class="med26-mob-tab ${defView === 'atlas' ? 'active' : ''}">🖼️ الأطلس</button>
                <button onclick="openLabChecklistModal()" id="mob-top-checklist-btn" type="button" class="med26-mob-tab">✅ <span id="mob-cl-badge">0/12</span></button>
                <button onclick="startTraining({source:'mistakes'})" id="mob-top-mistakes-btn" type="button" class="med26-mob-tab">🎯 (<span id="mob-top-mistake-count">0</span>)</button>
                <button onclick="switchView('scoreboard')" id="mob-scoreboard" class="med26-mob-tab ${defView === 'scoreboard' ? 'active' : ''}">🏆 المتصدرين</button>
            </div>
        </div>
    </header>

    <main class="flex-grow max-w-[1320px] w-[96%] mx-auto py-5 sm:py-7 space-y-6 relative z-10">

        <!-- 1. الرئيسية: مطابقة 100% لهوية وتصميم البوابة الرئيسية الفخمة (بدون صورة) + هيكلة فخمة للمواد والمحاضرات -->
        <section id="view-home" class="${defView === 'home' ? 'comp-home-shell' : 'hidden comp-home-shell'} space-y-6">

            <!-- أ) الهيرو الملكي المطابق للبوابة + بطاقة أنكي الزجاجية -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch med26-reveal">
                <div id="bento-hero-upgraded" class="${isTheoryPage ? 'lg:col-span-7' : 'lg:col-span-12'} med26-obsidian-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <!-- تأثير الموج الحريري المتحرك داخل البطاقة الرئيسية -->
                    <div class="med26-hero-wave-layer" aria-hidden="true">
                        <svg class="med26-hero-wave-svg" viewBox="0 0 900 320" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
                            <defs>
                                <linearGradient id="heroCardWaveFill" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" style="stop-color:var(--silk-a-1, #fff1cc);stop-opacity:0.20"/>
                                    <stop offset="50%" style="stop-color:var(--silk-a-2, #d8af67);stop-opacity:0.12"/>
                                    <stop offset="100%" style="stop-color:var(--silk-a-3, #7d5b20);stop-opacity:0.01"/>
                                </linearGradient>
                                <linearGradient id="heroCardWaveStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" style="stop-color:var(--silk-stroke-a-edge, #cfa96b);stop-opacity:0.04"/>
                                    <stop offset="50%" style="stop-color:var(--silk-stroke-a-mid, #fff2ce);stop-opacity:0.42"/>
                                    <stop offset="100%" style="stop-color:var(--silk-stroke-a-edge, #cfa96b);stop-opacity:0.04"/>
                                </linearGradient>
                            </defs>
                            <path d="M-60,90 C160,10 340,210 580,105 C730,35 840,145 960,65 L960,215 C780,295 650,155 480,235 C250,335 120,145 -60,225 Z" fill="url(#heroCardWaveFill)"/>
                            <path d="M-40,155 C190,65 360,245 600,145 C750,80 850,175 960,110" fill="none" stroke="url(#heroCardWaveStroke)" stroke-width="1.8"/>
                        </svg>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="med26-luxury-badge"><span>✦</span><span>FOUNDATION 2 • تجميعات وتدريبات 2018 – 2025</span></span>
                        <div class="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-muted)]">
                            <span>أهلاً</span>
                            <span id="bento-welcome-name" class="text-[var(--gold-bright)] font-black">${savedUser}</span>
                            <button type="button" id="bento-welcome-rank" onclick="openRankRoadmapModal()" title="اضغط لعرض سلم الألقاب وتقدّمك" class="med26-rank-badge rank-tier-0"><span class="rank-crest">✦</span><span>بداية المسار</span></button>
                        </div>
                    </div>

                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div class="flex items-center gap-3.5 min-w-0">
                            <div class="med26-hero-logo-box med26-hero-logo-sm hidden sm:flex">
                                <img data-logo alt="MED26" class="w-full h-full object-contain">
                            </div>
                            <div class="space-y-1 min-w-0">
                                <h2 class="text-xl sm:text-2xl xl:text-[28px] font-black text-white leading-tight">تجربة مذاكرة متكاملة <span class="whitespace-nowrap">لـ <span class="med26-gold-foil-text">MED26</span></span></h2>
                                <p class="text-xs sm:text-[13px] text-[var(--text-muted)] font-semibold">اختر المادة لاستعراض المحاضرات واللابات مرتّبة بالتجميعات والتدريبات.</p>
                            </div>
                        </div>
                        <button onclick="resumeLastSession()" class="gold-btn px-4 py-3 rounded-2xl text-xs sm:text-sm font-black shrink-0 flex items-center justify-center gap-2 shadow-xl">
                            <span>▶️</span>
                            <span>أكمل من حيث توقفت</span>
                        </button>
                    </div>
                    <div id="continue-session-subtext" class="hidden">ابدأ بالتجميعات الأكثر تكراراً</div>

                    <div class="pt-3 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                        <button onclick="switchView('custom')" class="med26-slim-pill text-[11px]">🎯 تدريب مخصص</button>
                        ${isTheoryPage
                            ? `<button onclick="openTheoryShortsModal()" class="med26-slim-pill text-[11px] !border-amber-400/50 !text-amber-200">✍️ تدريب الشورت</button>
                               <button onclick="startTheoryMock40Simulator()" class="med26-slim-pill text-[11px] !border-rose-400/60 !text-rose-200">⏱️ اختبار محاكي (40 درجة)</button>`
                            : `<button onclick="startExamSimulator()" class="med26-slim-pill text-[11px]">⏱️ المحاكي (18)</button>`}
                        <button onclick="startBlitzMode()" class="med26-slim-pill text-[11px]">⚡ تحدي 60ث</button>
                        <button onclick="createDirectFriendChallenge()" class="med26-slim-pill text-[11px]">⚔️ تحدي 1v1</button>
                        ${isTheoryPage ? '' : `<button onclick="switchView('atlas')" class="med26-slim-pill text-[11px]">🖼️ الأطلس</button>`}
                    </div>
                </div>

                ${isTheoryPage ? `<!-- بطاقة التدريب المخصص الكبيرة والبارزة لطلاب النظري -->
                <div id="home-theory-custom-card" data-custom-site-text="1" class="lg:col-span-5 med26-obsidian-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 border-2 border-rose-400/40">
                    <div class="flex justify-between items-center gap-2 border-b border-white/10 pb-3">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-400/45 flex items-center justify-center text-xl shrink-0">🎯</span>
                            <div class="min-w-0">
                                <h3 class="text-base sm:text-lg font-black text-white truncate">التدريب المخصص السريع</h3>
                                <p class="text-[11px] text-[var(--text-muted)] font-bold">اصنع اختبارك من أي مواد ومحاضرات محددة</p>
                            </div>
                        </div>
                        <span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-200 border border-rose-400/45 shrink-0">CUSTOM</span>
                    </div>

                    <button type="button" onclick="switchView('custom')" class="w-full bg-black/35 hover:border-rose-400/70 border border-white/12 rounded-2xl px-4 py-3 flex items-center justify-between gap-2 transition text-right">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="text-lg shrink-0">🧩</span>
                            <div class="min-w-0">
                                <div class="text-xs sm:text-sm font-black text-white truncate">اختر محاضراتك وادمجها في اختبار واحد</div>
                                <div class="text-[10.5px] text-[var(--text-muted)] font-bold truncate">تحكّم في المواد، السنوات، عدد الأسئلة، والمؤقت</div>
                            </div>
                        </div>
                        <span id="home-theory-custom-total" class="px-3 py-1 rounded-xl text-xs font-black bg-rose-500/20 text-rose-200 border border-rose-400/40 shrink-0">0 سؤال</span>
                    </button>

                    <div class="grid grid-cols-3 gap-2">
                        <div onclick="openTheoryShortsModal()" class="bg-amber-500/10 border border-amber-400/40 hover:border-amber-300 rounded-xl p-2.5 text-center cursor-pointer transition">
                            <div class="text-sm font-black text-amber-300">✍️ الشورت</div>
                            <div id="home-theory-shorts-count" class="text-[10px] text-amber-100/90 font-extrabold mt-0.5">تدريب الكتابة</div>
                        </div>
                        <div onclick="startTheoryMock40Simulator()" class="bg-rose-500/15 border border-rose-400/50 hover:border-rose-300 rounded-xl p-2.5 text-center cursor-pointer transition">
                            <div class="text-sm font-black text-rose-200">⏱️ محاكي 40</div>
                            <div class="text-[10px] text-rose-100/90 font-extrabold mt-0.5">60 MCQ + 5 كتابة</div>
                        </div>
                        <div onclick="switchView('custom')" class="bg-black/30 border border-white/10 hover:border-rose-400/50 rounded-xl p-2.5 text-center cursor-pointer transition">
                            <div class="text-sm font-black text-emerald-300">🎯 مخصص</div>
                            <div class="text-[10px] text-[var(--text-muted)] font-extrabold mt-0.5">دمج المحاضرات</div>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <button type="button" onclick="startTheoryMock40Simulator()" class="sm:col-span-7 gold-btn py-3 px-3.5 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-xl"><span>🎓</span><span>اختبار محاكي (40 درجة)</span></button>
                        <button type="button" onclick="openTheoryShortsModal()" class="sm:col-span-5 med26-slim-pill !rounded-2xl !border-amber-400/55 !text-amber-200 py-3 px-3 text-xs font-black flex items-center justify-center gap-1.5"><span>✍️</span><span>تدريب الشورت</span></button>
                    </div>
                </div>` : ''}
            </div>

            <!-- ب) مسرح المواد التحريري الفخم (قائمة المواد الشفافة على اليمين مطابقة للبوابة 100% + لوحة المحاضرات ثابتة الحجم على اليسار) -->
            <div id="comp-editorial-stage" class="comp-editorial-stage py-2 sm:py-3 med26-reveal">
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center relative z-10">
                    <!-- اليمين: قائمة المواد الشفافة مباشرة فوق الخلفية المتحركة (نفس البوابة الفخمة) -->
                    <div class="lg:col-span-5 space-y-3.5">
                        <div class="flex items-center justify-between px-2">
                            <span class="comp-section-kicker">✦ المواد الدراسية • SUBJECTS</span>
                            <span id="comp-subjects-counter" class="text-[11px] font-bold text-[var(--text-muted)]">0 مواد</span>
                        </div>
                        <div id="comp-subject-list" class="comp-editorial-list">
                            <div class="comp-editorial-track">
                                <div id="comp-editorial-indicator" class="comp-editorial-indicator"></div>
                            </div>
                            <div id="comp-subject-rows" class="space-y-1.5"></div>
                        </div>
                    </div>

                    <!-- اليسار: لوحة المحاضرات/اللابات ثابتة الحجم بتصميم زجاجي فاخر وانسيابية هادئة -->
                    <div class="lg:col-span-7">
                        <div id="comp-preview-panel" class="comp-preview-frame p-5 sm:p-6 text-right"></div>
                    </div>
                </div>
            </div>

            <!-- حاوية بديلة تُعرض فقط إذا كان القسم فارغاً بدون مواد -->
            <div id="comp-empty-fallback" class="hidden grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6"></div>

            <!-- ج) شريط مضغوط للأذكار والأدوات والإحصائيات الثانوية -->
            <div id="home-extras-bar" class="med26-obsidian-card rounded-2xl px-4 py-3 space-y-3 med26-reveal">
                <div class="flex flex-wrap justify-between items-center gap-2.5">
                    <div onclick="rotateGlobalAdhkar()" class="cursor-pointer flex items-center gap-2 min-w-0 flex-1">
                        <span class="text-sm shrink-0">📿</span>
                        <span class="live-dhikr-text text-xs sm:text-sm font-bold text-[var(--gold-bright)] truncate">${initDhikr}</span>
                    </div>
                    <div class="flex items-center gap-2 sm:gap-3 shrink-0">
                        <div class="hidden sm:flex items-center gap-2 text-[11px] font-bold text-[var(--text-muted)] bg-black/35 px-3 py-1 rounded-full border border-white/10">
                            <span>✓ <strong id="home-mini-mastered" class="text-white">0</strong>/<span id="home-mini-total">0</span></span>
                            <span class="opacity-40">•</span>
                            <button type="button" onclick="startTraining({source:'mistakes'})" class="hover:underline">🎯 أخطائي: <strong id="home-mini-mistakes" class="text-[var(--gold-bright)]">0</strong></button>
                        </div>
                        <button type="button" onclick="toggleHomeExtrasDrawer()" class="med26-slim-pill text-[11px] shrink-0"><span id="home-extras-toggle-label">${homeExtrasOpen ? 'طي الأدوات ▴' : 'أدوات وإحصائيات ▾'}</span></button>
                    </div>
                </div>

                <div id="home-extras-body" class="${homeExtrasOpen ? '' : 'hidden'} pt-3 border-t border-white/10 space-y-3">
                    <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                        <div class="lg:col-span-5 rounded-2xl px-4 py-2.5 flex flex-wrap justify-between items-center gap-2 bg-black/35 border border-white/10">
                            <div class="flex items-center gap-1.5"><span class="text-sm">⏳</span><span class="text-xs font-extrabold text-[var(--gold-bright)]">اختبار F2 OSPE:</span></div>
                            <div class="flex items-center gap-1.5 text-center" dir="ltr">
                                <div class="bg-black/45 px-2 py-1 rounded-lg border border-white/10 min-w-[42px]"><span id="cd-days" class="text-xs sm:text-sm font-black text-[var(--gold-bright)]">00</span><span class="block text-[8px] text-[var(--text-muted)]">DAYS</span></div>
                                <div class="bg-black/45 px-2 py-1 rounded-lg border border-white/10 min-w-[42px]"><span id="cd-hours" class="text-xs sm:text-sm font-black text-white">00</span><span class="block text-[8px] text-[var(--text-muted)]">HRS</span></div>
                                <div class="bg-black/45 px-2 py-1 rounded-lg border border-white/10 min-w-[42px]"><span id="cd-mins" class="text-xs sm:text-sm font-black text-white">00</span><span class="block text-[8px] text-[var(--text-muted)]">MIN</span></div>
                                <div class="bg-black/45 px-2 py-1 rounded-lg border border-white/10 min-w-[42px]"><span id="cd-secs" class="text-xs sm:text-sm font-black text-[var(--gold-bright)]">00</span><span class="block text-[8px] text-[var(--text-muted)]">SEC</span></div>
                            </div>
                        </div>

                        <div class="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div class="bg-black/30 border border-white/10 rounded-xl p-2 text-center"><div class="text-sm sm:text-base font-black text-[var(--gold-bright)]" id="stat-total">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">المحطات</div></div>
                            <div class="bg-black/30 border border-white/10 rounded-xl p-2 text-center"><div class="text-sm sm:text-base font-black text-emerald-400" id="stat-mastered">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">أتقنتها</div></div>
                            <div onclick="startTraining({source:'bookmarks'})" class="bg-black/30 border border-white/10 rounded-xl p-2 text-center cursor-pointer hover:border-[#cfa96b]/60"><div class="text-sm sm:text-base font-black text-[var(--gold-bright)]" id="stat-bookmarks">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">⭐ المفضلة (<span id="fav-count-btn">0</span>)</div></div>
                            <div onclick="startTraining({source:'mistakes'})" class="bg-black/30 border border-white/10 rounded-xl p-2 text-center cursor-pointer hover:border-[#cfa96b]/60"><div class="text-sm sm:text-base font-black text-rose-400" id="stat-mistakes">0</div><div class="text-[10px] text-[var(--text-muted)] font-bold">🎯 أخطائي (<span id="mistake-count-btn">0</span>)</div></div>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div class="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[var(--text-muted)]">
                            <span id="hero-quick-streak" class="text-[var(--gold-bright)] font-black">🔥 0 متتالية</span>
                            <span>•</span>
                            <span onclick="openLabChecklistModal()" id="hero-quick-labs" class="cursor-pointer hover:underline text-white">✅ 0/12 لاب</span>
                            <span>•</span>
                            <span onclick="switchView('scoreboard')" id="hero-quick-rank" class="cursor-pointer hover:underline text-[var(--gold-bright)]">🏆 #--</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <button onclick="startTraining({highYield:true})" class="med26-slim-pill text-[11px]">🔥 الأكثر تكراراً</button>
                            <button onclick="printCustomPDF('both')" class="med26-slim-pill text-[11px]">🖨️ طباعة PDF</button>
                            <span id="gamemode-fastest-time" class="hidden">⚡ --:--</span>
                        </div>
                    </div>

                    <div id="home-adhkar-oasis" class="bg-black/30 border border-white/10 rounded-xl px-3 py-2 space-y-1.5">
                        <div class="flex justify-between items-center gap-2">
                            <span class="text-[11px] font-extrabold text-[var(--gold-bright)]">🌿 عدّاد التسبيح والأذكار</span>
                            <button type="button" onclick="toggleAdhkarDrawer()" class="text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--gold-bright)]"><span id="adhkar-toggle-arrow">${adhkarOpen ? 'طي ▴' : 'إظهار التسبيح ▾'}</span></button>
                        </div>
                        <div id="adhkar-collapsible-body" class="${adhkarOpen ? '' : 'hidden'} flex flex-wrap items-center gap-1.5 pt-1">
                            <button onclick="incrementTasbeehCounter(this,'1')" class="med26-slim-pill text-[11px] flex items-center gap-1.5"><span>سبحان الله وبحمده</span><span class="tasbeeh-count px-1.5 rounded-full bg-black/50 text-[var(--gold-bright)] font-black">${t1}</span></button>
                            <button onclick="incrementTasbeehCounter(this,'2')" class="med26-slim-pill text-[11px] flex items-center gap-1.5"><span>أستغفر الله</span><span class="tasbeeh-count px-1.5 rounded-full bg-black/50 text-[var(--gold-bright)] font-black">${t2}</span></button>
                            <button onclick="incrementTasbeehCounter(this,'3')" class="med26-slim-pill text-[11px] flex items-center gap-1.5"><span>اللهم صلِّ على محمد</span><span class="tasbeeh-count px-1.5 rounded-full bg-black/50 text-[var(--gold-bright)] font-black">${t3}</span></button>
                            <button onclick="incrementTasbeehCounter(this,'4')" class="med26-slim-pill text-[11px] flex items-center gap-1.5"><span>لا حول ولا قوة إلا بالله</span><span class="tasbeeh-count px-1.5 rounded-full bg-black/50 text-[var(--gold-bright)] font-black">${t4}</span></button>
                        </div>
                    </div>
                </div>
            </div>

            <div class="med26-obsidian-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-right med26-reveal">
                <div class="flex items-center gap-3.5">
                    <img data-logo class="h-9 hidden sm:block">
                    <div><h4 class="text-sm sm:text-base font-extrabold text-[var(--gold-bright)]">💬 تواصل مع فريق التجميعات</h4><p class="text-xs text-[var(--text-muted)]">لإرسال أي ملاحظات أو تصحيحات تواصل معنا مباشرة عبر بوت الدفعة</p></div>
                </div>
                <a href="https://t.me/Med26JU_bot" target="_blank" class="w-full sm:w-auto gold-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black flex justify-center items-center gap-2 shrink-0"><span>✈️ بوت الدفعة:</span><span dir="ltr">@Med26JU_bot</span></a>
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

        <!-- 5. التدريب المخصص (بالتصميم الأوبسيدياني الفاخر المطابق للعملي والنظري) -->
        <section id="view-custom" class="${defView === 'custom' ? '' : 'hidden'} space-y-5">
            <!-- هيدر التدريب المخصص -->
            <div class="med26-obsidian-card rounded-3xl p-5 sm:p-6 flex flex-wrap justify-between items-center gap-4">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="med26-hero-logo-box med26-hero-logo-sm hidden sm:flex">
                        <img data-logo alt="MED26" class="w-full h-full object-contain">
                    </div>
                    <div class="space-y-1 min-w-0">
                        <span class="med26-luxury-badge"><span>✦</span><span>CUSTOM SESSION BUILDER • تدريب مخصص</span></span>
                        <h2 class="text-lg sm:text-2xl font-black text-white leading-tight">إعداد التدريب السريع المخصص</h2>
                        <p class="text-xs sm:text-[13px] text-[var(--text-muted)] font-semibold">اختر المواد، المعامل، والسنوات لتوليد اختبارك الخاص</p>
                    </div>
                </div>
                <button onclick="switchView('home')" class="med26-slim-pill px-4 py-2 text-xs font-extrabold">⬅️ عودة للرئيسية</button>
            </div>

            <!-- شبكة الاختيار والإعدادات -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <!-- اليمين: المواد والمعامل/المحاضرات -->
                <div class="lg:col-span-7 med26-obsidian-card rounded-3xl p-5 space-y-4">
                    <div class="flex flex-wrap justify-between items-center gap-2 border-b border-white/10 pb-3">
                        <div class="flex items-center gap-2">
                            <span class="comp-section-kicker">01 • المواد الدراسية</span>
                            <h3 class="text-sm sm:text-base font-black text-white">اختر المواد (Subjects)</h3>
                        </div>
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.querySelectorAll('#custom-subjects input[type=checkbox]').forEach(c=>{c.checked=true;});document.querySelectorAll('#custom-subjects .sublabs-container-box').forEach(b=>b.classList.remove('hidden'));updateCustomCount();" class="med26-slim-pill text-[10.5px]">☑️ تحديد الكل</button>
                            <button type="button" onclick="document.querySelectorAll('#custom-subjects input[type=checkbox]').forEach(c=>{c.checked=false;});document.querySelectorAll('#custom-subjects .sublabs-container-box').forEach(b=>b.classList.add('hidden'));updateCustomCount();" class="med26-slim-pill text-[10.5px]">☐ مسح الكل</button>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3" id="custom-subjects"></div>
                </div>

                <!-- اليسار: الفلاتر وإعدادات الجلسة -->
                <div id="custom-left-stacked-col" class="lg:col-span-5 flex flex-col gap-4">
                    <div class="med26-obsidian-card rounded-3xl p-5 space-y-3">
                        <div class="flex items-center justify-between border-b border-white/10 pb-2.5">
                            <span class="comp-section-kicker">02 • المصدر</span>
                            <h3 class="text-xs sm:text-sm font-black text-white">مصدر الأسئلة (Category)</h3>
                        </div>
                        <div class="${isTheoryPage ? 'comp-custom-cat-grid has-4' : 'grid grid-cols-3 gap-2'}">
                            <label class="med26-custom-chip"><input type="radio" name="custom-cat" value="all" checked onchange="updateCustomCount()" class="w-3.5 h-3.5"><span>الكل</span></label>
                            <label class="med26-custom-chip"><input type="radio" name="custom-cat" value="compilation" onchange="updateCustomCount()" class="w-3.5 h-3.5"><span>التجميعات</span></label>
                            <label class="med26-custom-chip"><input type="radio" name="custom-cat" value="practice" onchange="updateCustomCount()" class="w-3.5 h-3.5"><span>التدريبات</span></label>
                            ${isTheoryPage ? `<label class="med26-custom-chip"><input type="radio" name="custom-cat" value="comprehensive" onchange="updateCustomCount()" class="w-3.5 h-3.5"><span>🌟 شاملة</span></label>` : ''}
                        </div>
                    </div>

                    <div class="med26-obsidian-card rounded-3xl p-5 space-y-3">
                        <div class="flex items-center justify-between border-b border-white/10 pb-2.5">
                            <span class="comp-section-kicker">03 • السنوات</span>
                            <h3 class="text-xs sm:text-sm font-black text-white">سنوات التجميعات (Years)</h3>
                        </div>
                        <div class="grid grid-cols-4 gap-2" id="custom-years">${yearsHtml}</div>
                    </div>

                    <div class="med26-obsidian-card rounded-3xl p-5 space-y-3.5">
                        <div class="flex items-center justify-between border-b border-white/10 pb-2.5">
                            <span class="comp-section-kicker">04 • الجلسة</span>
                            <h3 class="text-xs sm:text-sm font-black text-white">إعدادات الجلسة والمؤقت</h3>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                                <label class="block text-[10.5px] text-[var(--text-muted)] mb-1 font-extrabold">نمط الأسئلة:</label>
                                <select id="custom-type" onchange="updateCustomCount()" class="med26-custom-select"><option value="all">الكل</option><option value="flashcard">مقالي</option><option value="mcq">اختيارات MCQ</option></select>
                            </div>
                            <div>
                                <label class="block text-[10.5px] text-[var(--text-muted)] mb-1 font-extrabold">عدد المحطات:</label>
                                <select id="custom-limit" class="med26-custom-select"><option value="999">جميع المحطات المطابقة</option><option value="18">18 محطة</option><option value="10">10 محطات</option><option value="25">25 محطة</option><option value="50">50 محطة</option></select>
                            </div>
                            <div>
                                <label class="block text-[10.5px] text-[var(--text-muted)] mb-1 font-extrabold">المؤقت:</label>
                                <select id="custom-timer" class="med26-custom-select"><option value="0">بدون مؤقت</option><option value="60">60 ثانية</option><option value="90">90 ثانية</option><option value="120">120 ثانية</option></select>
                            </div>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            <label class="med26-custom-chip justify-start"><input type="checkbox" id="custom-shuffle" class="w-3.5 h-3.5"><span>🔀 ترتيب عشوائي للمحطات</span></label>
                            <label class="med26-custom-chip justify-start"><input type="checkbox" id="custom-highyield" onchange="updateCustomCount()" class="w-3.5 h-3.5"><span>🔥 الأكثر تكراراً فقط</span></label>
                        </div>
                    </div>
                </div>
            </div>

            <!-- شريط البدء الفخم أسفل التدريب المخصص -->
            <div class="med26-obsidian-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-center gap-3">
                <div class="flex items-center gap-2.5 text-sm font-bold text-[var(--text-muted)]">
                    <span>عدد المحطات المطابقة لاختياراتك:</span>
                    <span id="custom-match-count" class="px-3.5 py-1 rounded-full bg-black/45 border border-[var(--border-color)] text-lg font-black text-[var(--gold-bright)]">0</span>
                </div>
                <div class="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
                    <button onclick="launchCustomTraining()" class="w-full sm:w-auto gold-btn px-7 py-3 rounded-2xl text-xs sm:text-sm font-black shadow-lg">🚀 ابدأ التدريب المخصص الآن</button>
                    <button onclick="launchCustomFriendChallenge()" class="w-full sm:w-auto med26-slim-pill !rounded-2xl px-5 py-3 text-xs sm:text-sm font-extrabold">⚔️ تحدي صاحبي 1v1 بهذه الإعدادات</button>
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
                        <button id="bookmark-btn" onclick="toggleBookmarkCurrent()" class="pill-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1"><span id="bookmark-icon">☆</span><span id="bookmark-label" class="hidden sm:inline">المفضلة</span></button>
                        <button id="station-smart-report-btn" type="button" onclick="reportCurrentStation()" class="pill-btn med26-report-trigger-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1" title="بلّغ عن خطأ في هذا السؤال"><span>🐞</span><span class="hidden sm:inline">بلّغ عن خطأ</span></button>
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
                                <div id="mock40-short-grade-controls" class="hidden med26-mock40-grade-wrap">
                                    <div class="med26-mock40-grade-title">✍️ تقييم درجة سؤال الكتابة (الشورت) من 2 درجة في الاختبار المحاكي:</div>
                                    <div class="med26-mock40-grade-grid">
                                        <button type="button" onclick="handleMock40ShortGrade(2)" class="med26-mock40-gbtn is-full">✅ إجابة كاملة (+2 / 2)</button>
                                        <button type="button" onclick="handleMock40ShortGrade(1)" class="med26-mock40-gbtn is-half">⚠️ نصف الدرجة (+1 / 2)</button>
                                        <button type="button" onclick="handleMock40ShortGrade(0)" class="med26-mock40-gbtn is-zero">❌ غير صحيحة (0 / 2)</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div id="team-note-box" class="hidden bg-amber-500/10 border border-amber-500/40 rounded-2xl p-3.5 text-xs sm:text-sm text-amber-200 leading-relaxed">
                            <strong>💡 تنبيه فريق العملي (Practical Team Note):</strong><p id="team-note-text" class="mt-1"></p>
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

        <!-- 7. لوحة المتصدرين الموحّدة (بتصميم خاص لكل صفحة) -->
        <section id="view-scoreboard" class="${defView === 'scoreboard' ? '' : 'hidden'} space-y-5">
            ${dhikrBar('dhikr-banner-scoreboard')}
            <div class="med26-obsidian-card med26-sb-shell p-5 sm:p-7 space-y-6">
                <div class="med26-sb-hero-strip -mx-5 sm:-mx-7 -mt-5 sm:-mt-7 px-5 sm:px-7 pt-5 sm:pt-6 pb-4 flex flex-wrap justify-between items-center gap-3">
                    <div class="flex items-center gap-3.5 min-w-0">
                        <span class="w-12 h-12 rounded-2xl bg-black/35 border border-[var(--border-color)] flex items-center justify-center text-2xl shrink-0 shadow-lg">🏆</span>
                        <div class="min-w-0 space-y-1">
                            <span id="sb-track-edition-pill" class="med26-sb-track-pill"><span>✦</span><span>${isTheoryPage ? 'THEORY BANK • CRIMSON EDITION' : 'PRACTICAL OSPE • GOLD EDITION'}</span></span>
                            <h2 id="sb-track-heading" class="text-lg sm:text-2xl font-black text-[var(--gold-bright)] leading-tight">لوحة المتصدرين الموحّدة | MED26 Score Board</h2>
                            <p class="text-xs text-[var(--text-muted)] font-bold">بيانات موحّدة عبر جميع صفحات المنصة • حسابك: <strong id="sb-current-user" class="text-white">${savedUser}</strong></p>
                        </div>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button id="sb-privacy-toggle-btn" onclick="toggleLeaderboardPrivacy()" class="med26-slim-pill px-3.5 py-2 text-xs font-extrabold">👁️ ظهوري: مفعّل</button>
                        <button onclick="renderScoreboardLists(true)" class="med26-slim-pill px-3.5 py-2 text-xs font-extrabold">🔄 تحديث</button>
                        <button onclick="changeUsernamePrompt()" class="med26-slim-pill px-3.5 py-2 text-xs font-extrabold">✏️ تغيير اسمي</button>
                        <button onclick="switchView('home')" class="gold-btn px-4 py-2 rounded-full text-xs font-black">⬅️ عودة</button>
                    </div>
                </div>
                <div id="sb-my-summary-strip" class="med26-sb-my-strip"></div>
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

    <div id="live-cohort-toast" dir="rtl" role="status" aria-live="polite">
        <div class="flex items-start gap-3">
            <div id="cohort-toast-icon" class="w-9 h-9 rounded-xl gold-btn flex items-center justify-center text-base shrink-0 mt-0.5 shadow-md">👑</div>
            <div class="flex-1 min-w-0 space-y-0.5">
                <div class="flex items-center justify-between gap-3">
                    <span class="inline-flex items-center gap-1.5 text-[10.5px] font-black text-emerald-400 tracking-wide">
                        <span class="cohort-live-dot"></span><span>نبض الدفعة الحي</span>
                    </span>
                    <button type="button" onclick="hideCohortToast()" aria-label="إغلاق التنبيه" class="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] text-[var(--text-muted)] hover:text-white font-black inline-flex items-center justify-center transition shrink-0">✕</button>
                </div>
                <p id="cohort-toast-text" class="text-xs sm:text-[13px] font-extrabold text-[var(--text-main)] leading-relaxed break-words"></p>
            </div>
        </div>
        <div class="cohort-toast-bar"></div>
    </div>

    <footer class="border-t border-[var(--border-color)]/60 bg-[var(--bg-secondary)]/85 pt-5 pb-6 mt-12 relative z-10 backdrop-blur-md">
        <!-- شريط الذكر والآية الهادئ بتلاشي ناعم (بديل أنيق غير مشتّت للشريط المتحرك) -->
        <div class="med26-footer-ribbon" onclick="rotateFooterRibbonVerse()" title="اضغط للذكر التالي" style="cursor:pointer;">
            <span class="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-black tracking-wider text-[var(--text-muted)] shrink-0">
                <span>🌿</span><span>ذِكْرٌ وَطُمَأْنِينَة</span>
            </span>
            <div class="med26-footer-verse-wrap">
                <span class="med26-footer-ornament hidden sm:inline">❖</span>
                <span id="med26-footer-verse" class="med26-footer-verse">${initDhikr}</span>
                <span class="med26-footer-ornament hidden sm:inline">❖</span>
            </div>
            <button type="button" onclick="event.stopPropagation();rotateFooterRibbonVerse();" class="med26-slim-pill !py-1 !px-2.5 text-[10px] shrink-0" title="الذكر التالي">↻</button>
        </div>
        <div class="max-w-[1320px] w-[96%] mx-auto flex flex-col sm:flex-row justify-between items-center gap-3 text-center sm:text-right pt-2">
            <div class="flex items-center gap-2.5"><img data-logo alt="MED26 Logo" class="h-7 sm:h-8 object-contain opacity-90"><span class="text-[11px] sm:text-xs font-black text-[var(--text-muted)] tracking-wide">MED26 JAZAN UNIVERSITY • FOUNDATION 2</span></div>
            <div class="flex flex-wrap justify-center items-center gap-3">
                <a href="https://t.me/Med26JU_bot" target="_blank" class="med26-slim-pill flex items-center gap-1.5 text-[11px]"><span>✈️ بوت الدفعة:</span><span dir="ltr">@Med26JU_bot</span></a>
                <div dir="ltr" class="text-[11px] sm:text-xs font-black text-[var(--text-muted)]">Done by <span class="text-[var(--gold-bright)]">Lester Crest</span></div>
            </div>
        </div>
    </footer>`;

    const _bgStageEl = document.getElementById('bg-Stage');
    if (_bgStageEl && _bgStageEl.parentElement !== document.body) {
        document.body.insertBefore(_bgStageEl, document.body.firstChild);
    }
    updateThemeLabelsUI(localStorage.getItem('med26_theme_mode') || 'dark');
    updateBgMotionLabelsUI(getBgMotionEnabled());
})();
// ================= 2. محرك الأصوات الهادئة (Warm Acoustic Ambient Chimes) + النطق الطبي =================
var _med26AudioCtx = null;
function isSoundMuted() { return localStorage.getItem('med26_sound_muted') === '1'; }
function updateSoundMuteLabelsUI() {
    const muted = isSoundMuted();
    const txt = muted ? '🔇 الأصوات: مكتومة' : '🔊 الأصوات: مفعّلة';
    ['desktop-sound-label', 'mob-sound-label'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerText = txt;
    });
}
function toggleSoundMute() {
    const nextMuted = !isSoundMuted();
    localStorage.setItem('med26_sound_muted', nextMuted ? '1' : '0');
    updateSoundMuteLabelsUI();
    if (!nextMuted) playToneSequence([440, 523.25], 'sine', 0.036, 0.09, 0.34);
}
function getMed26AudioCtx() {
    try {
        if (!_med26AudioCtx) _med26AudioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (_med26AudioCtx.state === 'suspended') _med26AudioCtx.resume();
        return _med26AudioCtx;
    } catch (e) { return null; }
}
function playToneSequence(freqs, type = 'sine', vol = 0.042, step = 0.11, dur = 0.42) {
    if (isSoundMuted()) return;
    try {
        const ctx = getMed26AudioCtx();
        if (!ctx) return;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1550, ctx.currentTime);
        filter.Q.setValueAtTime(0.6, ctx.currentTime);
        filter.connect(ctx.destination);

        const safeVol = Math.min(0.065, Math.max(0.015, vol));
        freqs.forEach((f, i) => {
            const t0 = ctx.currentTime + i * step;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t0);
            gain.gain.setValueAtTime(0.0001, t0);
            // بداية ناعمة جداً (32ms attack) بدون أي طقطقة أو حدة
            gain.gain.linearRampToValueAtTime(safeVol, t0 + 0.032);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(gain);
            gain.connect(filter);
            osc.start(t0);
            osc.stop(t0 + dur + 0.04);
        });
    } catch (e) {}
}
function playOspeBell() { playToneSequence([523.25, 659.25], 'sine', 0.052, 0.18, 0.95); }
function playExamStartSound() { playToneSequence([392.0, 523.25], 'sine', 0.04, 0.11, 0.45); }
function playExamFinishSound() { playToneSequence([392.0, 493.88, 587.33], 'sine', 0.045, 0.13, 0.68); }
function playPomoStartSound() { playToneSequence([440.0, 523.25], 'sine', 0.036, 0.10, 0.40); }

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
    const setIfChanged = (el, val) => { if (el && el.textContent !== val) el.textContent = val; };
    setIfChanged(dEl, String(Math.floor(diff / 86400000)).padStart(2, '0'));
    setIfChanged(document.getElementById('cd-hours'), String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0'));
    setIfChanged(document.getElementById('cd-mins'), String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0'));
    setIfChanged(document.getElementById('cd-secs'), String(Math.floor((diff % 60000) / 1000)).padStart(2, '0'));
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
setInterval(rotateGlobalAdhkar, 9500);

var footerVerseIdx = (currentDhikrIdx + 3) % MED26_ADHKAR_LIST.length;
function rotateFooterRibbonVerse() {
    const el = document.getElementById('med26-footer-verse');
    if (!el) return;
    footerVerseIdx = (footerVerseIdx + 1) % MED26_ADHKAR_LIST.length;
    el.classList.add('is-fading');
    setTimeout(() => {
        el.innerText = MED26_ADHKAR_LIST[footerVerseIdx];
        el.classList.remove('is-fading');
    }, 420);
}
setInterval(rotateFooterRibbonVerse, 12000);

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

    // الشريط العلوي ثابت في أعلى الصفحة دائماً (بدون إخفاء أو تحريك أثناء التمرير)

    document.addEventListener('click', e => {
        const w = document.getElementById('my-tools-dropdown-wrap'), m = document.getElementById('my-tools-menu');
        if (w && m && !w.contains(e.target)) m.classList.add('hidden');
        const mw = document.getElementById('mob-tools-dropdown-wrap'), mm = document.getElementById('mob-tools-menu');
        if (mw && mm && !mw.contains(e.target)) mm.classList.add('hidden');
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            document.getElementById('my-tools-menu')?.classList.add('hidden');
            document.getElementById('mob-tools-menu')?.classList.add('hidden');
        }
    });
})();

// ================= 5. الإحصائيات والرتبة واستئناف الجلسة ومحطة اليوم =================
function getMyDeviceToken() {
    let t = localStorage.getItem('med26_device_token');
    if (!t) { t = String(Math.floor(1000 + Math.random() * 9000)); localStorage.setItem('med26_device_token', t); }
    return t;
}
function getTrackScoreboardCfg() {
    const isTheory = document.body?.dataset?.track === 'theory';
    return {
        track: isTheory ? 'theory' : 'practical',
        fbNode: 'scores',
        solvedKey: 'med26_total_solved_count',
        streakKey: 'med26_best_streak',
        cacheKey: 'med26_scoreboard_cache_v1',
        cacheTsKey: 'med26_scoreboard_cache_ts',
        fbKeyStorage: 'med26_score_fb_key',
        unit: 'سؤال',
        solvedTitle: '🏆 أكثر 15 طالب حلّوا أسئلة في المنصة',
        boardHeading: 'لوحة المتصدرين الموحّدة | MED26 Score Board'
    };
}
window.getTrackScoreboardCfg = getTrackScoreboardCfg;

function getTotalSolvedCount() {
    const saved = parseInt(localStorage.getItem('med26_total_solved_count') || '0', 10);
    const lenOf = (k) => { try { const a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a.length : 0; } catch (e) { return 0; } };
    const totalAcrossPages = (Array.isArray(masteredIds) ? masteredIds.length : 0)
        + lenOf('med26_mq_mastered')
        + lenOf('med26_isl2_mastered')
        + lenOf('med26_ai_mastered');
    const actual = Math.max(saved, totalAcrossPages);
    if (actual !== saved) localStorage.setItem('med26_total_solved_count', String(actual));
    return actual;
}
function getUnifiedBestStreak() {
    return Math.max(
        parseInt(localStorage.getItem('med26_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_theory_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_mq_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_isl2_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_ai_best_streak') || '0', 10),
        typeof currentStreak !== 'undefined' ? (Number(currentStreak) || 0) : 0
    );
}
function updateUnifiedCoreScoreboardCache(mySolved, myBestS) {
    localStorage.setItem('med26_sb_dirty', '1');
    const rawUser = (localStorage.getItem('med26_username') || '').trim();
    if (!rawUser || rawUser === 'طالب MED26') return;
    const cfg = getTrackScoreboardCfg();
    const lowName = rawUser.toLowerCase();
    const fbKey = (localStorage.getItem(cfg.fbKeyStorage) || '').trim();
    let list = [];
    try {
        const cached = JSON.parse(localStorage.getItem(cfg.cacheKey) || '[]');
        if (Array.isArray(cached) && cached.length) list = cached;
    } catch (e) {}
    if (!list.length && Array.isArray(globalLivePlayers) && globalLivePlayers.length) list = [...globalLivePlayers];
    const idx = list.findIndex(p => p && ((fbKey && p._key === fbKey) || String(p.name || '').trim().toLowerCase() === lowName));
    if (idx !== -1) {
        list[idx].solved = Math.max(Number(list[idx].solved) || 0, mySolved);
        list[idx].bestStreak = Math.max(Number(list[idx].bestStreak) || 0, myBestS);
        list[idx].name = rawUser;
        list[idx].updatedAt = Date.now();
    } else if (mySolved > 0 || myBestS > 0) {
        list.push({ _key: fbKey || lowName, name: rawUser, solved: mySolved, bestStreak: myBestS, updatedAt: Date.now() });
    }
    globalLivePlayers = list;
    window.globalLivePlayers = list;
    localStorage.setItem(cfg.cacheKey, JSON.stringify(list));
}
function scheduleCoreScoreboardSync() {
    clearTimeout(window._med26CoreSbSyncTimer);
    window._med26CoreSbSyncTimer = setTimeout(() => {
        if (typeof window.syncLiveScoreboard === 'function') window.syncLiveScoreboard(true, false);
    }, 1200);
}
function updateLeaderboardPrivacyBtnUI() {
    const hidden = isLeaderboardHidden();
    const btn = document.getElementById('sb-privacy-toggle-btn');
    if (btn) {
        btn.innerText = hidden ? '🙈 ظهوري: مخفي' : '👁️ ظهوري: مفعّل';
        btn.style.borderColor = hidden ? 'rgba(244, 63, 94, 0.55)' : 'rgba(16, 185, 129, 0.50)';
        btn.style.color = hidden ? '#fda4af' : '#6ee7b7';
    }
}
window.updateLeaderboardPrivacyBtnUI = updateLeaderboardPrivacyBtnUI;

async function toggleLeaderboardPrivacy() {
    const nextHidden = !isLeaderboardHidden();
    if (nextHidden) localStorage.setItem('med26_lb_hidden', '1');
    else localStorage.removeItem('med26_lb_hidden');
    updateLeaderboardPrivacyBtnUI();

    const cfg = getTrackScoreboardCfg();
    const rawUser = (localStorage.getItem('med26_username') || '').trim();
    const lowName = rawUser.toLowerCase();
    const fbKey = (localStorage.getItem(cfg.fbKeyStorage) || '').trim();

    // Update local cache immediately
    let list = Array.isArray(globalLivePlayers) && globalLivePlayers.length ? [...globalLivePlayers] : [];
    if (!list.length) {
        try { list = JSON.parse(localStorage.getItem(cfg.cacheKey) || '[]') || []; } catch (e) { list = []; }
    }
    const idx = list.findIndex(p => p && ((fbKey && p._key === fbKey) || (lowName && String(p.name || '').trim().toLowerCase() === lowName)));
    if (idx !== -1) {
        list[idx].hidden = nextHidden;
        globalLivePlayers = list;
        window.globalLivePlayers = list;
        localStorage.setItem(cfg.cacheKey, JSON.stringify(list));
    }

    // Patch Firebase immediately so other students see the change right away (including `name` for RTDB rules)
    if (rawUser && rawUser !== 'طالب MED26') {
        const keyToUse = fbKey || (typeof getUnifiedScoreboardKey === 'function' ? getUnifiedScoreboardKey(rawUser) : '');
        if (keyToUse && !keyToUse.startsWith('_')) {
            localStorage.setItem(cfg.fbKeyStorage, keyToUse);
            try {
                await fetch(`${FIREBASE_BASE_URL}/${cfg.fbNode}/${encodeURIComponent(keyToUse)}.json`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: rawUser.slice(0, 60), hidden: nextHidden, updatedAt: Date.now() })
                });
            } catch (e) {}
        }
        if (!nextHidden && typeof window.syncLiveScoreboard === 'function') {
            window.syncLiveScoreboard(true, true);
        }
    }

    if (typeof med26Toast === 'function') {
        med26Toast(nextHidden
            ? '🙈 تم إخفاء اسمك وتقدمك من قائمة المتصدرين (لن تُحتسب أسئلة أو ستريك جديد حتى تعيد التفعيل).'
            : '👁️ تم إظهار اسمك وتفعيل احتساب تقدمك في قائمة المتصدرين من جديد!',
            nextHidden ? 'amber' : 'emerald');
    }
    if (typeof renderScoreboardUI === 'function') renderScoreboardUI();
}
window.toggleLeaderboardPrivacy = toggleLeaderboardPrivacy;

function incrementTotalSolvedCount() {
    if (isLeaderboardHidden()) return parseInt(localStorage.getItem('med26_total_solved_count') || '0', 10);
    const next = getTotalSolvedCount() + 1;
    localStorage.setItem('med26_total_solved_count', String(next));
    const bestS = getUnifiedBestStreak();
    localStorage.setItem('med26_best_streak', String(bestS));
    updateUnifiedCoreScoreboardCache(next, bestS);
    scheduleCoreScoreboardSync();
    return next;
}
var MED26_RANK_TIERS = [
    { tier: 0, min: 0,   next: 100, title: 'بداية المسار',   icon: '✦', sheen: false, desc: 'انطلاقتك الأولى نحو التميّز' },
    { tier: 1, min: 100, next: 200, title: 'متمكّن',         icon: '◆', sheen: false, desc: 'أتممت 100 سؤال بنجاح' },
    { tier: 2, min: 200, next: 300, title: 'متألّق',         icon: '❖', sheen: false, desc: 'تجاوزت حاجز الـ 200 سؤال' },
    { tier: 3, min: 300, next: 400, title: 'خبير المديول',   icon: '✧', sheen: true,  desc: 'إتقان عميق بتجاوز 300 سؤال' },
    { tier: 4, min: 400, next: 500, title: 'طبيب المستقبل',  icon: '★', sheen: true,  desc: 'مستوى استثنائي بـ 400 سؤال' },
    { tier: 5, min: 500, next: null, title: 'أسطورة MED26',  icon: '👑', sheen: true,  desc: 'أعلى وسام شرف بـ 500+ سؤال' }
];
function getStudentRankInfo(n) {
    const count = Math.max(0, parseInt(n, 10) || 0);
    for (let i = MED26_RANK_TIERS.length - 1; i >= 0; i--) {
        if (count >= MED26_RANK_TIERS[i].min) return MED26_RANK_TIERS[i];
    }
    return MED26_RANK_TIERS[0];
}
function openRankRoadmapModal() {
    let m = document.getElementById('med26-rank-modal');
    if (!m) {
        m = document.createElement('div');
        m.id = 'med26-rank-modal';
        m.dir = 'rtl';
        m.onclick = (e) => { if (e.target === m) m.classList.remove('open'); };
        document.body.appendChild(m);
    }
    const solved = getTotalSolvedCount();
    const cur = getStudentRankInfo(solved);
    const nextGoal = cur.next;
    const remain = nextGoal ? Math.max(0, nextGoal - solved) : 0;
    const segPct = nextGoal ? Math.min(100, Math.round(((solved - cur.min) / (nextGoal - cur.min)) * 100)) : 100;

    const rowsHtml = MED26_RANK_TIERS.map(t => {
        const unlocked = solved >= t.min;
        const isCurrent = t.tier === cur.tier;
        return `<div class="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border ${isCurrent ? 'border-[var(--gold-primary)] bg-white/5' : unlocked ? 'border-emerald-500/30 bg-emerald-950/15' : 'border-white/10 bg-black/25 opacity-65'}">
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="med26-rank-badge rank-tier-${t.tier} ${t.sheen ? 'has-sheen' : ''} !cursor-default"><span class="rank-crest">${t.icon}</span><span>${t.title}</span></span>
                <span class="text-[11px] font-bold text-[var(--text-muted)] truncate hidden sm:inline">${t.desc}</span>
            </div>
            <span class="text-[11px] font-black shrink-0 ${unlocked ? 'text-emerald-400' : 'text-[var(--text-muted)]'}" dir="ltr">${t.min === 0 ? '0+' : `${t.min}+`} ${unlocked ? '✓' : '🔒'}</span>
        </div>`;
    }).join('');

    m.innerHTML = `<div class="med26-obsidian-card med26-modal-panel !max-w-lg space-y-4 text-right" onclick="event.stopPropagation()">
        <div class="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
                <div class="text-[10.5px] font-black text-[var(--gold-bright)] tracking-wider">✦ سُلّم الألقاب والأوسمة • MED26</div>
                <h3 class="text-base sm:text-lg font-black text-white mt-0.5">رتبتك الحالية: ${cur.title}</h3>
            </div>
            <button type="button" onclick="document.getElementById('med26-rank-modal').classList.remove('open')" class="med26-slim-pill !px-3 !py-1 text-xs">✕</button>
        </div>
        <div class="bg-black/35 border border-white/10 rounded-2xl p-3.5 space-y-2">
            <div class="flex items-center justify-between text-xs font-extrabold">
                <span class="text-[var(--text-muted)]">${document.body.dataset.track === 'theory' ? 'إجمالي الأسئلة المحلولة:' : 'إجمالي المحطات المحلولة:'} <strong class="text-white">${solved}</strong></span>
                <span class="text-[var(--gold-bright)]">${nextGoal ? `متبقي ${remain} ${document.body.dataset.track === 'theory' ? 'سؤال' : 'محطة'} للرتبة التالية` : 'بلغت القمّة 👑'}</span>
            </div>
            <div class="w-full h-2 bg-black/50 rounded-full overflow-hidden border border-white/10">
                <div class="h-full transition-all duration-500" style="width:${segPct}%; background:linear-gradient(90deg, var(--gold-primary), var(--gold-bright));"></div>
            </div>
        </div>
        <div class="space-y-2">${rowsHtml}</div>
    </div>`;
    m.classList.add('open');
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
    if (topB) topB.innerHTML = `<span>👤</span><span id="top-username-text" class="text-[var(--gold-bright)] font-extrabold max-w-[115px] truncate">${user}</span>`;
    setT('bento-welcome-name', user);
    const hr = document.getElementById('bento-welcome-rank');
    if (hr) {
        hr.className = `med26-rank-badge rank-tier-${rank.tier}${rank.sheen ? ' has-sheen' : ''}`;
        const progressTag = rank.next ? `${solved}/${rank.next}` : `${solved}+`;
        hr.innerHTML = `<span class="rank-crest">${rank.icon}</span><span>${rank.title}</span><span class="rank-tier-tag" dir="ltr">${progressTag}</span>`;
    }

    const _sbCfg = getTrackScoreboardCfg();
    const bestS = getUnifiedBestStreak();
    setT('hero-quick-streak', `🔥 ${bestS} متتالية`);
    const uLow = user.trim().toLowerCase();
    if (!Array.isArray(globalLivePlayers) || !globalLivePlayers.length) {
        try {
            const cached = JSON.parse(localStorage.getItem(_sbCfg.cacheKey) || 'null');
            if (Array.isArray(cached) && cached.length) globalLivePlayers = cached;
        } catch (e) {}
    }
    const dedup = new Map();
    (Array.isArray(globalLivePlayers) ? globalLivePlayers : []).forEach(p => {
        if (!p || !p.name) return;
        const k = String(p.name).trim().toLowerCase();
        const v = Number(p.solved) || 0;
        dedup.set(k, Math.max(dedup.get(k) || 0, v));
    });
    if (solved > 0) dedup.set(uLow, Math.max(dedup.get(uLow) || 0, solved));
    const players = Array.from(dedup.entries()).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const rIdx = players.findIndex(([k]) => k === uLow);
    setT('hero-quick-rank', rIdx !== -1 ? `🏆 المركز #${rIdx + 1}` : (solved > 0 ? '🏆 المركز #1' : '🏆 ابدأ لتتصدر'));


}
function updateSubjectCardsLabColors() { fixTheorySubjectCardTopBorders(); }
var _streakToastHideTimer = null, _streakToastFadeTimer = null;
function hideStreakBadgeNow() {
    clearTimeout(_streakToastHideTimer);
    clearTimeout(_streakToastFadeTimer);
    const b = document.getElementById('streak-badge');
    if (!b) return;
    b.classList.remove('flex', 'streak-toast-in', 'streak-toast-out');
    b.classList.add('hidden');
}
function updateStreakUI(triggerMilestone = false) {
    const sc = document.getElementById('station-card');
    if (sc) {
        sc.classList.remove('streak-glow-1', 'streak-glow-2', 'streak-glow-3');
        if (currentStreak >= 15) sc.classList.add('streak-glow-3');
        else if (currentStreak >= 10) sc.classList.add('streak-glow-2');
        else if (currentStreak >= 5) sc.classList.add('streak-glow-1');
    }
    const b = document.getElementById('streak-badge'), t = document.getElementById('streak-text');
    if (!b || !t) return;
    if (!triggerMilestone) {
        if (currentStreak === 0) hideStreakBadgeNow();
        return;
    }
    if (currentStreak >= 10 && currentStreak % 10 === 0) {
        const title = currentStreak >= 50 ? 'أسطورة خالدة 👑' : currentStreak >= 30 ? 'أسطورة MED26 💎' : currentStreak >= 20 ? 'دكتور المستقبل 👑' : 'وحش السلسلة ⚡';
        t.innerText = `🔥 ${currentStreak} إجابة صحيحة متتالية • ${title}`;
        clearTimeout(_streakToastHideTimer);
        clearTimeout(_streakToastFadeTimer);
        b.classList.remove('hidden', 'streak-toast-out', 'streak-toast-in');
        b.classList.add('flex');
        void b.offsetWidth;
        b.classList.add('streak-toast-in');
        _streakToastHideTimer = setTimeout(() => {
            b.classList.remove('streak-toast-in');
            b.classList.add('streak-toast-out');
            _streakToastFadeTimer = setTimeout(() => {
                b.classList.add('hidden');
                b.classList.remove('flex', 'streak-toast-out');
            }, 280);
        }, 2600);
    }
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
            isTheoryMock40Mode = false; isExamSimulator = false; isBlitzMode = false; activeTimerSeconds = 0; sessionResults = {}; sessionStartTime = Date.now();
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
function getCurrentFileName() { return (window.location.pathname.split('/').pop() || 'practical.html').toLowerCase(); }
function switchView(view, skipHistoryPush = false) {
    if (window.MED26_MULTIPAGE_MODE && !skipHistoryPush && MULTI_PAGE_FILES[view]) {
        const target = MULTI_PAGE_FILES[view], cur = getCurrentFileName();
        if (cur !== target && !(cur === '' && target === 'practical.html')) { window.location.href = target; return; }
    }
    if (view === 'anki' || view === 'anki-player') { openAnkiPage(); return; }
    const isTrainer = view === 'trainer';
    if (!isTrainer) toggleZenFocusMode(false);
    document.body.classList.toggle('in-trainer-view', isTrainer);
    if (typeof syncBgStagePlaybackRate === 'function') syncBgStagePlaybackRate(isTrainer);
    document.getElementById('trainer-top-progress-wrap')?.classList.toggle('hidden', !isTrainer);
    document.getElementById('mobile-trainer-sticky-bar')?.classList.toggle('hidden', !isTrainer);

    clearInterval(timerInterval);
    document.getElementById('f2-checklist-modal')?.classList.add('hidden');
    ['exam-timer-box', 'timeout-toast', 'srs-toast', 'smart-mistake-toast'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
    ['home', 'atlas', 'report', 'custom', 'trainer', 'no-practice', 'scoreboard'].forEach(v => {
        const secEl = document.getElementById(`view-${v}`);
        if (secEl) {
            secEl.classList.toggle('hidden', view !== v);
            if (view === v) {
                secEl.classList.remove('med26-view-enter');
                void secEl.offsetWidth;
                secEl.classList.add('med26-view-enter');
            }
        }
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
            currentList = [...questionsDB]; currentIndex = idx; isTheoryMock40Mode = false; isExamSimulator = false; isBlitzMode = false; activeTimerSeconds = 0; sessionResults = {}; sessionStartTime = Date.now();
            document.getElementById('trainer-title').innerText = '🔗 محطة مشتركة';
            switchView('trainer'); updateVsLiveBanner(); renderQuestion();
        }
    }
}

// ================= 7. الأطلس والتدريب والمحاكي والتحدي =================
function getSubjectBadgeClass(sub) { return sub === 'MICROBIOLOGY' ? 'sub-micro' : sub === 'PATHOLOGY' ? 'sub-patho' : sub === 'HISTOLOGY' ? 'sub-histo' : 'sub-surg'; }
var _med26PreloadedSrcs = new Set();
function preloadSingleImageSrc(src) {
    if (!src || _med26PreloadedSrcs.has(src)) return;
    _med26PreloadedSrcs.add(src);
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
}
function preloadNextStationImages(fromIdx) {
    if (!Array.isArray(currentList) || !currentList.length) return;
    [fromIdx + 1, fromIdx + 2].forEach(i => {
        const nextQ = currentList[i];
        if (!nextQ || nextQ.noSample) return;
        const src = nextQ.customImage || (nextQ.page ? `slides/p${nextQ.page}_s${nextQ.slot || 0}.png` : '');
        if (src) preloadSingleImageSrc(src);
    });
}
function setSlideSource(imgEl, page, slot, isFull) {
    if (!imgEl) return;
    imgEl.style.display = '';
    const targetSrc = isFull ? `slides/p${page}_full.png` : `slides/p${page}_s${slot}.png`;
    if (imgEl.id === 'q-image' && !imgEl.src.endsWith(targetSrc)) {
        imgEl.classList.add('img-preloading');
        imgEl.onload = function() { this.classList.remove('img-preloading'); };
    }
    imgEl.onerror = function() {
        this.onerror = null;
        this.classList.remove('img-preloading');
        if (this.id === 'q-image') {
            document.getElementById('img-wrapper')?.classList.add('hidden');
            document.getElementById('no-sample-badge')?.classList.remove('hidden');
        } else {
            this.style.display = 'none';
        }
    };
    imgEl.src = targetSrc;
    if (imgEl.complete) imgEl.classList.remove('img-preloading');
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
        if (query && !q.a.toLowerCase().includes(query) && !q.lab.toLowerCase().includes(query) && !q.q.toLowerCase().includes(query)) return false;
        seen.add(key); return true;
    });
    grid.innerHTML = filtered.map(q => `
        <div class="app-card rounded-2xl p-4 flex flex-col justify-between space-y-3">
            <div class="space-y-2.5">
                <div class="flex justify-between items-center gap-1"><span class="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase ${getSubjectBadgeClass(q.subject)}">${q.subject}</span><span class="text-[11px] text-[var(--text-muted)] font-bold truncate">${q.lab} (${q.year})</span></div>
                <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-2 flex items-center justify-center"><img src="${q.customImage || `slides/p${q.page}_s${q.slot || 0}.png`}" loading="lazy" decoding="async" onclick="openZoomModal(this.src)" class="w-full h-44 object-contain rounded-lg cursor-zoom-in"></div>
                <div class="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-3 text-left text-xs sm:text-sm font-bold leading-relaxed" dir="ltr">${q.a}</div>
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
    currentList = [...questionsDB]; currentIndex = idx; isTheoryMock40Mode = false; isExamSimulator = false; isBlitzMode = false; activeTimerSeconds = 0; sessionResults = {}; sessionStartTime = Date.now();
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
    if (!list.length) { med26Toast('يرجى اختيار مادة واحدة على الأقل لتوليد الأسئلة.'); return; }
    if (document.getElementById('custom-shuffle')?.checked) list = [...list].sort(() => Math.random() - 0.5);
    activeVsOpponent = null; is1v1CreatorMode = false;
    currentList = list.slice(0, parseInt(document.getElementById('custom-limit')?.value || '999', 10));
    currentIndex = 0; sessionResults = {}; sessionStartTime = Date.now(); maxSessionStreak = currentStreak; isBlitzMode = false;
    activeTimerSeconds = parseInt(document.getElementById('custom-timer')?.value || '0', 10);
    isTheoryMock40Mode = false; isExamSimulator = activeTimerSeconds > 0; hideStreakBadgeNow(); updateStreakUI(false);
    document.getElementById('trainer-title').innerText = `🎯 تدريب مخصص (${currentList.length} محطة)`;
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound();
    if (activeTimerSeconds > 0) { document.getElementById('exam-timer-box').classList.remove('hidden'); document.getElementById('exam-timer-box').classList.add('flex'); resetStationTimer(); }
    renderQuestion();
}
function launchCustomFriendChallenge() {
    let list = getCustomFilteredList();
    if (!list.length) { med26Toast('يرجى اختيار مادة واحدة على الأقل لإنشاء التحدي.'); return; }
    if (document.getElementById('custom-shuffle')?.checked) list = [...list].sort(() => Math.random() - 0.5);
    const lim = parseInt(document.getElementById('custom-limit')?.value || '18', 10);
    const sel = list.slice(0, Math.min(lim === 999 ? 18 : lim, 25));
    startExamSimulator(sel, `⚔️ تحدي 1v1 مخصص (${sel.length} محطة)`, { opponent: null, creatorMode: true });
}

function startTraining(opts = {}) {
    clearInterval(timerInterval); activeVsOpponent = null; is1v1CreatorMode = false;
    isTheoryMock40Mode = false; isExamSimulator = false; isBlitzMode = false; sessionResults = {}; sessionStartTime = Date.now(); maxSessionStreak = currentStreak; hideStreakBadgeNow(); updateStreakUI(false);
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
    if (!currentList.length) { med26Toast(opts.source === 'bookmarks' ? 'قائمة المفضلة فارغة حالياً!' : opts.source === 'mistakes' ? '🎉 قسم «مراجعة أخطائي» فارغ حالياً — أحسنت!' : 'لا توجد محطات مطابقة حالياً.'); return; }
    currentIndex = 0;
    document.getElementById('trainer-title').innerText = opts.subject ? `${opts.subject} (${opts.lab || 'بالكامل'})` : opts.source === 'mistakes' ? '🎯 مراجعة أخطائي (التثبيت المزدوج 2×)' : opts.source === 'bookmarks' ? '⭐ المفضلة' : opts.highYield ? '🔥 الأكثر تكراراً' : 'التدريب الشامل';
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound(); renderQuestion();
}

function startExamSimulator(customList = null, customTitle = null, vsOpts = null) {
    activeVsOpponent = vsOpts?.opponent || null;
    is1v1CreatorMode = !!vsOpts?.creatorMode;
    currentList = customList || [...questionsDB].sort(() => Math.random() - 0.5).slice(0, 18);
    currentIndex = 0; activeTimerSeconds = 90; isTheoryMock40Mode = false; isExamSimulator = true; isBlitzMode = false; sessionResults = {}; sessionStartTime = Date.now(); maxSessionStreak = currentStreak; hideStreakBadgeNow(); updateStreakUI(false);
    document.getElementById('trainer-title').innerText = customTitle || '⏱️ محاكي الـ OSPE الفعلي (18 محطة • من 20 درجة)';
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound();
    document.getElementById('exam-timer-box').classList.remove('hidden'); document.getElementById('exam-timer-box').classList.add('flex');
    renderQuestion(); resetStationTimer();
}
function startBlitzMode() {
    clearInterval(timerInterval); activeVsOpponent = null; is1v1CreatorMode = false;
    currentList = questionsDB.filter(q => q.type === 'mcq').sort(() => Math.random() - 0.5).slice(0, 25);
    currentIndex = 0; isTheoryMock40Mode = false; isBlitzMode = true; isExamSimulator = true; activeTimerSeconds = 60; timeLeft = 60; maxSessionStreak = currentStreak; sessionResults = {}; sessionStartTime = Date.now(); hideStreakBadgeNow(); updateStreakUI(false);
    document.getElementById('trainer-title').innerText = '⚡ تحدي الـ Blitz السريع (25 سؤال في 60 ثانية)';
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound();
    document.getElementById('exam-timer-box').classList.remove('hidden'); document.getElementById('exam-timer-box').classList.add('flex');
    renderQuestion(); updateTimerDisplay();
    timerInterval = setInterval(() => { timeLeft--; updateTimerDisplay(); if (timeLeft <= 0) { clearInterval(timerInterval); playOspeBell(); showWeaknessReport(); } }, 1000);
}

function closeTheoryShortsModal() {
    const m = document.getElementById('theory-shorts-modal');
    if (m) {
        m.classList.remove('is-open');
        m.style.display = 'none';
    }
    document.body.style.overflow = '';
}

function getAllTheoryShortQuestions() {
    const pool = typeof getTrackVisibleQuestions === 'function' ? getTrackVisibleQuestions() : (typeof questionsDB !== 'undefined' ? questionsDB : []);
    return pool.filter(q => q && q.type !== 'mcq');
}

function getOfficialSixShortQuestions() {
    return getAllTheoryShortQuestions().filter(q => q.category !== 'comprehensive' && OFFICIAL_SHORTS_LECTURES.some(spec => spec.subject === q.subject && spec.lab === q.lab));
}

function ensureTheoryShortsModalMounted() {
    let modal = document.getElementById('theory-shorts-modal');
    if (modal && modal.parentElement !== document.body) {
        modal.remove();
        modal = null;
    }
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'theory-shorts-modal';
        modal.className = 'med26-shorts-backdrop';
        modal.setAttribute('dir', 'rtl');
        modal.style.display = 'none';
        modal.onclick = (e) => { if (e.target === modal) closeTheoryShortsModal(); };
        modal.innerHTML = `
            <div class="med26-shorts-dialog" onclick="event.stopPropagation()">
                <div class="med26-shorts-head">
                    <div class="med26-shorts-title-wrap">
                        <span class="med26-shorts-icon">✍️</span>
                        <div>
                            <h3 class="med26-shorts-title">قائمة التدريب على الشورت (الكتابة / MEQ)</h3>
                            <p id="shorts-modal-subtitle" class="med26-shorts-sub">اختر تدريباً شاملاً أو محاضرة محددة لأسئلة الكتابة والشورت</p>
                        </div>
                    </div>
                    <button type="button" onclick="closeTheoryShortsModal()" class="med26-shorts-close-btn">✖ إغلاق</button>
                </div>
                <div id="theory-shorts-modal-body" class="med26-shorts-body"></div>
            </div>`;
        document.body.appendChild(modal);
        if (!window._med26ShortsEscBound) {
            window._med26ShortsEscBound = true;
            document.addEventListener('keydown', (ev) => {
                if (ev.key === 'Escape') {
                    const el = document.getElementById('theory-shorts-modal');
                    if (el && el.style.display !== 'none') closeTheoryShortsModal();
                }
            });
        }
    }
    return modal;
}

const OFFICIAL_SHORTS_LECTURES = [
    { subject: 'Pathology',    lab: 'Healing & Repair',                                                     display: 'Healing & Repair' },
    { subject: 'Pathology',    lab: 'Spread of malignant tumors',                                           display: 'Spread of Malignant Tumors' },
    { subject: 'Biochemistry', lab: 'Oncogenes and Carcinogenesis',                                         display: 'Oncogenesis (Oncogenes & Carcinogenesis)' },
    { subject: 'Microbiology', lab: 'Herpes virus',                                                         display: 'Herpesviruses' },
    { subject: 'Pathology',    lab: 'Thrombosis, Embolism, Infarction and Shock (Hemodynamic disorders-2)', display: 'Infarction: Types and Outcomes' },
    { subject: 'Pharmacology', lab: 'β-lactam antibiotics & other cell-wall inhibitors',                    display: 'Cephalosporins (β-lactam Cases)' }
];

function openTheoryShortsModal() {
    const shorts = getOfficialSixShortQuestions();
    if (!shorts.length) {
        med26Toast('لا توجد أسئلة كتابة (شورت) متاحة حالياً ضمن المحاضرات الست.');
        return;
    }
    const modal = ensureTheoryShortsModalMounted();
    const body = document.getElementById('theory-shorts-modal-body');
    const sub = document.getElementById('shorts-modal-subtitle');
    if (!modal || !body) return;

    const officialShorts = shorts.filter(q => q.id >= 13501 && q.id <= 13599);
    const compShorts = shorts.filter(q => q.category === 'compilation');
    const mockMeqs = shorts.filter(q => (q.id >= 13421 && q.id <= 13425) || q.id === 12308);
    if (sub) sub.innerText = `المحاضرات الست فقط: ${shorts.length} سؤال (${officialShorts.length} تدريبات ملف الشورت + ${compShorts.length} تجميعات سابقة + ${mockMeqs.length} MEQ)`;

    const groupsArr = OFFICIAL_SHORTS_LECTURES.map((spec, idx) => {
        const items = shorts.filter(q => q.subject === spec.subject && q.lab === spec.lab);
        const pracC = items.filter(q => q.category !== 'compilation').length;
        const compC = items.filter(q => q.category === 'compilation').length;
        return { ...spec, num: idx + 1, count: items.length, pracC, compC };
    }).filter(g => g.count > 0);
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    body.innerHTML = `
        <div class="med26-shorts-top-grid">
            <button type="button" onclick="startTheoryShortsTraining({mode:'all'})" class="med26-shorts-mode-card is-primary">
                <div class="med26-shorts-mode-title">🚀 جميع أسئلة الشورت (شامل)</div>
                <div class="med26-shorts-mode-meta">${shorts.length} سؤال ضمن المحاضرات الـ 6 (التدريبات + التجميعات + MEQ)</div>
            </button>
            ${compShorts.length ? `<button type="button" onclick="startTheoryShortsTraining({mode:'compilations'})" class="med26-shorts-mode-card is-emerald">
                <div class="med26-shorts-mode-title">📌 تجميعات الشورت السابقة</div>
                <div class="med26-shorts-mode-meta">${compShorts.length} سؤال كتابي ضمن المحاضرات الـ 6 فقط</div>
            </button>` : ''}
            ${officialShorts.length ? `<button type="button" onclick="startTheoryShortsTraining({mode:'official'})" class="med26-shorts-mode-card is-amber">
                <div class="med26-shorts-mode-title">📄 تدريبات ملف الـ Shorts فقط</div>
                <div class="med26-shorts-mode-meta">${officialShorts.length} سؤال (الـ 6 محاضرات المركّزة)</div>
            </button>` : ''}
            ${mockMeqs.length ? `<button type="button" onclick="startTheoryShortsTraining({mode:'mock_meq'})" class="med26-shorts-mode-card is-rose">
                <div class="med26-shorts-mode-title">🎓 شورت الاختبار التجريبي</div>
                <div class="med26-shorts-mode-meta">${mockMeqs.length} أسئلة MEQ ضمن المحاضرات الـ 6</div>
            </button>` : ''}
        </div>
        <div class="med26-shorts-lec-section">
            <div class="med26-shorts-sec-label">📚 محاضرات ملف الـ Shorts (شاملة التجميعات الشورت الخاصة بكل محاضرة):</div>
            <div class="med26-shorts-lec-grid">
                ${groupsArr.map(g => {
                    const sAttr = g.subject.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                    const lAttr = g.lab.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                    const breakdown = g.compC > 0 ? `${g.pracC} تدريب • ${g.compC} تجميعات` : `${g.pracC} تدريب`;
                    return `<button type="button" onclick="startTheoryShortsTraining({subject:'${sAttr}', lab:'${lAttr}'})" class="med26-shorts-lec-btn">
                        <div class="med26-shorts-lec-info">
                            <div class="med26-shorts-lec-sub">${g.num}. ${esc(g.subject)} • <span style="opacity:0.85">${breakdown}</span></div>
                            <div class="med26-shorts-lec-name" dir="auto">${esc(g.display)}</div>
                        </div>
                        <span class="med26-shorts-lec-badge">${g.count} سؤال</span>
                    </button>`;
                }).join('')}
            </div>
        </div>`;

    modal.style.display = 'flex';
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
}
window.openTheoryShortsModal = openTheoryShortsModal;
window.closeTheoryShortsModal = closeTheoryShortsModal;

function startTheoryShortsTraining(opts = {}) {
    closeTheoryShortsModal();
    clearInterval(timerInterval);
    activeVsOpponent = null; is1v1CreatorMode = false;
    let list = getOfficialSixShortQuestions();
    let title = '✍️ تدريب الشورت الشامل';
    if (opts.mode === 'official') {
        list = list.filter(q => q.id >= 13501 && q.id <= 13599);
        title = `📄 تدريبات ملف الـ Shorts (${list.length} سؤال)`;
    } else if (opts.mode === 'compilations') {
        list = list.filter(q => q.category === 'compilation');
        title = `📌 تجميعات الشورت — المحاضرات الـ 6 (${list.length} سؤال)`;
    } else if (opts.mode === 'mock_meq') {
        list = list.filter(q => (q.id >= 13421 && q.id <= 13425) || q.id === 12308);
        title = `🎓 شورت الاختبار التجريبي MEQ — المحاضرات الـ 6 (${list.length} أسئلة)`;
    } else if (opts.subject && opts.lab) {
        list = list.filter(q => q.subject === opts.subject && q.lab === opts.lab);
        // ترتيب التدريبات أولاً ثم تجميعات الشورت الخاصة بالمحاضرة
        list.sort((a, b) => (a.category === 'compilation' ? 1 : 0) - (b.category === 'compilation' ? 1 : 0));
        title = `✍️ شورت: ${opts.subject} — ${opts.lab} (${list.length})`;
    } else {
        // الوضع الشامل للمحاضرات الست فقط: تدريبات ملف الـ Shorts + تجميعات الشورت + شورت الموك
        list.sort((a, b) => {
            const rank = q => (q.id >= 13501 && q.id <= 13599) ? 0 : (q.category === 'compilation' ? 1 : 2);
            return rank(a) - rank(b);
        });
        title = `🚀 تدريب الشورت الشامل — المحاضرات الـ 6 (${list.length} سؤال)`;
    }
    if (!list.length) { med26Toast('لا توجد أسئلة شورت مطابقة حالياً.'); return; }
    currentList = list; currentIndex = 0; activeTimerSeconds = 0;
    isExamSimulator = false; isTheoryMock40Mode = false; isBlitzMode = false;
    sessionResults = {}; sessionStartTime = Date.now(); maxSessionStreak = currentStreak;
    hideStreakBadgeNow(); updateStreakUI(false);
    document.getElementById('exam-timer-box')?.classList.add('hidden');
    document.getElementById('trainer-title').innerText = title;
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound(); renderQuestion();
}
window.startTheoryShortsTraining = startTheoryShortsTraining;

function startTheoryMock40Simulator() {
    clearInterval(timerInterval);
    activeVsOpponent = null; is1v1CreatorMode = false;
    const pool = typeof getTrackVisibleQuestions === 'function' ? getTrackVisibleQuestions() : (typeof questionsDB !== 'undefined' ? questionsDB : []);
    const allMcqs = pool.filter(q => q && q.type === 'mcq');
    const allShorts = pool.filter(q => q && q.type !== 'mcq');
    if (!allMcqs.length) { med26Toast('لا توجد أسئلة MCQs منشورة في القسم النظري لبدء الاختبار المحاكي!'); return; }

    // 1. اختيار 60 سؤال MCQ بتوزيع متوازن يشمل جميع المواد الـ 6
    const bySub = {};
    allMcqs.forEach(q => { (bySub[q.subject] = bySub[q.subject] || []).push(q); });
    Object.keys(bySub).forEach(s => bySub[s].sort(() => Math.random() - 0.5));
    const targetMcqCount = Math.min(60, allMcqs.length);
    const chosenMcqs = [];
    const chosenIds = new Set();
    const subs = Object.keys(bySub);
    subs.forEach(s => {
        const share = Math.max(2, Math.round((bySub[s].length / allMcqs.length) * targetMcqCount));
        bySub[s].slice(0, share).forEach(q => {
            if (chosenMcqs.length < targetMcqCount && !chosenIds.has(q.id)) {
                chosenMcqs.push(q); chosenIds.add(q.id);
            }
        });
    });
    if (chosenMcqs.length < targetMcqCount) {
        allMcqs.filter(q => !chosenIds.has(q.id)).sort(() => Math.random() - 0.5)
            .slice(0, targetMcqCount - chosenMcqs.length).forEach(q => { chosenMcqs.push(q); chosenIds.add(q.id); });
    }
    chosenMcqs.sort(() => Math.random() - 0.5);

    // 2. اختيار 5 أسئلة كتابة (شورت/MEQ) متنوعة المحاضرات (الأولوية لملف Shorts والـ Mock MEQs)
    const targetShortCount = Math.min(5, allShorts.length);
    const prioShorts = allShorts.filter(q => q.id >= 13421 || q.id === 12308).sort(() => Math.random() - 0.5);
    const otherShorts = allShorts.filter(q => q.id < 13421 && q.id !== 12308).sort(() => Math.random() - 0.5);
    const shortPool = [...prioShorts, ...otherShorts];
    const chosenShorts = [];
    const usedShortLabs = new Set();
    for (const sq of shortPool) {
        if (chosenShorts.length >= targetShortCount) break;
        if (!usedShortLabs.has(sq.lab)) { chosenShorts.push(sq); usedShortLabs.add(sq.lab); }
    }
    for (const sq of shortPool) {
        if (chosenShorts.length >= targetShortCount) break;
        if (!chosenShorts.includes(sq)) chosenShorts.push(sq);
    }

    currentList = [...chosenMcqs, ...chosenShorts];
    currentIndex = 0;
    isExamSimulator = true;
    isTheoryMock40Mode = true;
    isBlitzMode = false;
    activeTimerSeconds = 5400; // 90 دقيقة للاختبار الكامل (60 MCQ + 5 كتابة)
    timeLeft = 5400;
    sessionResults = {};
    sessionStartTime = Date.now();
    maxSessionStreak = currentStreak;
    hideStreakBadgeNow(); updateStreakUI(false);

    document.getElementById('trainer-title').innerText = `🎓 اختبار محاكي (${chosenMcqs.length} MCQ • 30 درجة + ${chosenShorts.length} كتابة • 10 درجات = 40 درجة)`;
    switchView('trainer'); updateVsLiveBanner(); playExamStartSound();
    const tBox = document.getElementById('exam-timer-box');
    if (tBox) { tBox.classList.remove('hidden'); tBox.classList.add('flex'); }
    renderQuestion(); updateTimerDisplay();
    timerInterval = setInterval(() => {
        timeLeft--;
        updateTimerDisplay();
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            playOspeBell();
            showWeaknessReport();
        }
    }, 1000);
}
window.startTheoryMock40Simulator = startTheoryMock40Simulator;

function handleMock40ShortGrade(pts) {
    const q = currentList[currentIndex];
    if (!q) return;
    const isOk = pts >= 1;
    if (pts === 2) incrementTotalSolvedCount();
    markQuestion(isOk, false);
    sessionResults[q.id] = { correct: isOk, q, points: pts, maxPoints: 2, isShort: true };
    renderStationNavigator();
    nextQuestion();
}
window.handleMock40ShortGrade = handleMock40ShortGrade;
function resetStationTimer() {
    if (isBlitzMode || isTheoryMock40Mode) return;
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
    document.getElementById('question-counter').innerText = `${currentIndex + 1} / ${currentList.length}`;

    const subEl = document.getElementById('q-subject');
    subEl.innerText = q.subject; subEl.className = `px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg text-[10px] sm:text-xs font-black uppercase ${getSubjectBadgeClass(q.subject)}`;
    document.getElementById('q-lab').innerText = q.lab;
    document.getElementById('q-year').innerText = `دفعة ${q.year}`;
    document.getElementById('q-highyield').classList.toggle('hidden', !q.highYield);
    document.getElementById('q-compilation-tag').innerText = q.category === 'compilation' ? '📌 تجميعات سابقة موثقة' : (q.category === 'comprehensive' ? '🌟 تدريبات شاملة' : '🧪 تدريب عملي');

    document.getElementById('q-meta-badges').classList.toggle('hidden', isExamSimulator);
    const simB = document.getElementById('q-sim-hidden-badge');
    simB.classList.toggle('hidden', !isExamSimulator);
    if (isExamSimulator) {
        simB.classList.add('flex');
        if (isTheoryMock40Mode) {
            simB.innerHTML = q.type === 'mcq'
                ? '<span>📝 قسم الاختيارات (MCQ) • 0.5 درجة للسؤال</span>'
                : '<span>✍️ قسم الكتابة (الشورت) • 2 درجة للسؤال</span>';
        } else {
            simB.innerHTML = '<span>⏱️ وضع الاختبار المحاكي (البيانات مخفية حتى كشف الإجابة)</span>';
        }
    }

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
            b.type = 'button';
            b.className = 'mcq-option-btn p-3 sm:p-3.5 rounded-xl pill-btn font-bold text-sm sm:text-base md:text-lg';
            const badge = document.createElement('span');
            badge.className = 'mcq-letter-badge';
            badge.textContent = letters[i] || String(i + 1);

            const txtSpan = document.createElement('span');
            txtSpan.className = 'mcq-opt-text';
            const rawOpt = String(opt || '').trim();
            txtSpan.textContent = rawOpt.replace(/^[A-Fa-f][\.\)\-\:]\s+/, '') || rawOpt;

            const strikeBtn = document.createElement('span');
            strikeBtn.className = 'mcq-strike-btn';
            strikeBtn.setAttribute('role', 'button');
            strikeBtn.setAttribute('aria-label', 'استبعاد الخيار');
            strikeBtn.title = 'استبعاد / شطب الخيار (أو كليك يمين)';
            strikeBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" y1="12" x2="20" y2="12"/></svg>';
            strikeBtn.onclick = (ev) => {
                ev.stopPropagation(); ev.preventDefault();
                if (!b.disabled) b.classList.toggle('mcq-opt-struck');
            };

            const iconSpan = document.createElement('span');
            iconSpan.className = 'mcq-status-icon';

            b.appendChild(badge);
            b.appendChild(txtSpan);
            b.appendChild(strikeBtn);
            b.appendChild(iconSpan);
            b.oncontextmenu = (ev) => {
                if (b.disabled) return;
                ev.preventDefault();
                b.classList.toggle('mcq-opt-struck');
            };
            b.onclick = () => checkMcq(i, q.correct);
            mcqBox.appendChild(b);
        });
    } else {
        typBox.classList.remove('hidden');
        if (revBtn) revBtn.classList.remove('hidden');
        mcqBox.classList.add('hidden');
    }

    const showMock40Grade = isTheoryMock40Mode && q.type !== 'mcq';
    document.getElementById('flashcard-srs-controls')?.classList.toggle('hidden', q.type === 'mcq' || showMock40Grade);
    document.getElementById('mock40-short-grade-controls')?.classList.toggle('hidden', !showMock40Grade);
    updateStationMistakeBadge(q.id);
    updateTopProgressBar();
    saveLastSessionState(); rotateGlobalAdhkar(); renderStationNavigator(); preloadNextStationImages(currentIndex);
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
                btn.classList.remove('mcq-opt-struck');
                btn.classList.add('mcq-opt-correct');
                if (iconEl) iconEl.textContent = '✓';
            } else if (i === selected) {
                btn.classList.remove('mcq-opt-struck');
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
    if (!userText) { med26Toast('اكتب التشخيص أولاً للتحقق منه.'); return; }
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
    sessionResults[q.id] = isTheoryMock40Mode
        ? { correct: isMastered, q, points: q.type === 'mcq' ? (isMastered ? 0.5 : 0) : (isMastered ? 2 : 0), maxPoints: q.type === 'mcq' ? 0.5 : 2, isShort: q.type !== 'mcq' }
        : { correct: isMastered, q };

    if (isMastered) {
        currentStreak++;
        localStorage.setItem('med26_live_streak', String(currentStreak));
        if (currentStreak > maxSessionStreak) maxSessionStreak = currentStreak;
        if (!isLeaderboardHidden()) {
            const nextBestS = getUnifiedBestStreak();
            localStorage.setItem('med26_best_streak', String(nextBestS));
            updateUnifiedCoreScoreboardCache(getTotalSolvedCount(), nextBestS);
        }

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
        localStorage.setItem('med26_live_streak', '0');
        const prevMisses = smartMistakesMap[idKey]?.misses || 0;
        smartMistakesMap[idKey] = { streak: 0, misses: prevMisses + 1, lastSeen: Date.now() };
        showSmartMistakeToast('🎯 أُضيف لقسم «مراجعة أخطائي» (0/2)', 'rose');
    }

    syncSmartMistakesStorage();
    updateStreakUI(isMastered);
    localStorage.setItem('med26_f2_mastered', JSON.stringify(masteredIds));
    updateStatsUI();
    renderStationNavigator();
    updateStationMistakeBadge(q.id);
    if (autoAdvance) nextQuestion();
}

function updateBookmarkBtnUI(id, animate = false) {
    const fav = bookmarkIds.includes(id);
    const bi = document.getElementById('bookmark-icon'); if (bi) bi.innerText = fav ? '⭐' : '☆';
    const bl = document.getElementById('bookmark-label'); if (bl) bl.innerText = fav ? 'في المفضلة' : 'المفضلة';
    const bBtn = document.getElementById('bookmark-btn');
    if (bBtn) {
        bBtn.classList.toggle('active', fav);
        bBtn.classList.toggle('is-bookmarked', fav);
        if (animate) {
            bBtn.classList.remove('fav-pop');
            void bBtn.offsetWidth;
            bBtn.classList.add('fav-pop');
        }
    }
    const mbi = document.getElementById('mob-sticky-fav-icon'); if (mbi) mbi.innerText = fav ? '⭐' : '☆';
    const mBtn = document.getElementById('mob-sticky-fav-btn');
    if (mBtn) {
        mBtn.classList.toggle('active', fav);
        mBtn.classList.toggle('is-bookmarked', fav);
        if (animate) {
            mBtn.classList.remove('fav-pop');
            void mBtn.offsetWidth;
            mBtn.classList.add('fav-pop');
        }
    }
}
function toggleBookmarkCurrent() {
    const id = currentList[currentIndex]?.id; if (!id) return;
    const willBeFav = !bookmarkIds.includes(id);
    bookmarkIds = willBeFav ? [...bookmarkIds, id] : bookmarkIds.filter(x => x !== id);
    localStorage.setItem('med26_f2_bookmarks', JSON.stringify(bookmarkIds));
    updateBookmarkBtnUI(id, true);
    updateStatsUI();
    if (typeof playToneSequence === 'function') {
        playToneSequence(willBeFav ? [587.33, 880] : [440, 349.23], 'sine', 0.032, 0.06, 0.22);
    }
    if (typeof window.med26Toast === 'function') {
        window.med26Toast(willBeFav ? '⭐ تم حفظ السؤال في المفضلة' : 'تمت إزالة السؤال من المفضلة', willBeFav ? 'success' : 'info', 1800);
    }
}
function copyStationLink() {
    const q = currentList[currentIndex]; if (!q) return;
    navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?station=${q.id}`).then(() => {
        const el = document.getElementById('copy-link-text'); el.innerText = 'تم النسخ ✅';
        setTimeout(() => el.innerText = 'نسخ رابط السؤال', 2000);
    });
}
function reportCurrentStation() {
    const q = currentList[currentIndex];
    if (!q) return;
    if (typeof window.openMed26SmartReportModal === 'function') {
        const trk = q.track || (document.body.dataset.track === 'theory' ? 'theory' : 'practical');
        window.openMed26SmartReportModal({
            track: trk,
            subject: q.subject || '',
            lab: q.lab || '',
            qId: q.id,
            qSnippet: q.q || ''
        });
    } else if (typeof window.openStudentReportModal === 'function') {
        window.openStudentReportModal();
    }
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
        .then(() => med26Toast('📋 تم نسخ رسالة التحدي + الرابط! الصقها مباشرة في التلقرام أو الواتساب 🔥'))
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
    const bestPrev = Math.max(
        parseInt(localStorage.getItem('med26_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_mq_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_isl2_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_ai_best_streak') || '0', 10)
    );
    if (!isLeaderboardHidden() && maxSessionStreak > bestPrev) localStorage.setItem('med26_best_streak', String(maxSessionStreak));
    localStorage.removeItem('med26_best_sim_time');
    localStorage.removeItem('med26_challenge_wins');
    if (typeof window.syncLiveScoreboard === 'function') window.syncLiveScoreboard(true);
}

function showWeaknessReport() {
    clearInterval(timerInterval); toggleZenFocusMode(false);
    const entries = Object.values(sessionResults); if (!entries.length) { switchView('home'); return; }
    playExamFinishSound(); recordScoreboardStats();
    const total = isExamSimulator ? currentList.length : entries.length, ok = entries.filter(e => e.correct).length;
    const sec = Math.max(1, Math.floor((Date.now() - sessionStartTime) / 1000));
    let mock40SummaryHtml = '';

    if (isTheoryMock40Mode) {
        const mcqTotal = currentList.filter(q => q && q.type === 'mcq').length;
        const shortTotal = currentList.filter(q => q && q.type !== 'mcq').length;
        const mcqEntries = entries.filter(e => e.q && e.q.type === 'mcq');
        const shortEntries = entries.filter(e => e.q && e.q.type !== 'mcq');
        const mcqOk = mcqEntries.filter(e => e.correct).length;
        const mcqPts = Math.round((mcqOk * 0.5) * 10) / 10;
        const mcqMax = Math.round((mcqTotal * 0.5) * 10) / 10;
        const shortPts = Math.round(shortEntries.reduce((s, e) => s + (typeof e.points === 'number' ? e.points : (e.correct ? 2 : 0)), 0) * 10) / 10;
        const shortMax = shortTotal * 2;
        const totalPts = Math.round((mcqPts + shortPts) * 10) / 10;
        const maxPts = Math.round((mcqMax + shortMax) * 10) / 10;
        const pct40 = Math.round((totalPts / Math.max(1, maxPts)) * 100);

        lastFinishedSessionSummary = { ok, total, sec, streak: maxSessionStreak };
        renderVsArenaResult(lastFinishedSessionSummary);

        document.getElementById('scorecard-mode-label').innerText = `🎓 الاختبار المحاكي النظري (${mcqTotal} MCQ + ${shortTotal} كتابة • من ${maxPts} درجة)`;
        document.getElementById('report-score-20').innerText = `${totalPts} / ${maxPts}`;
        document.getElementById('report-score-badge').innerText = `الاختيارات: ${mcqPts}/${mcqMax} (${mcqOk}/${mcqTotal}) • الكتابة (الشورت): ${shortPts}/${shortMax} • النسبة: ${pct40}%`;
        document.getElementById('sc-correct').innerText = `${mcqPts}/${mcqMax} + ${shortPts}/${shortMax}`;
        document.getElementById('sc-streak').innerText = `🔥 ${maxSessionStreak}`;
        document.getElementById('sc-time').innerText = formatSecMMSS(sec);

        mock40SummaryHtml = `<div class="med26-mock40-report-grid">
            <div class="med26-mock40-report-tile is-mcq">
                <div><div class="med26-mock40-rt-title">📝 قسم الاختيارات (MCQs)</div><div class="med26-mock40-rt-sub">أجبت صح على ${mcqOk} من ${mcqTotal} سؤال (0.5 درجة لكل سؤال)</div></div>
                <span class="med26-mock40-rt-score" dir="ltr">${mcqPts} / ${mcqMax}</span>
            </div>
            <div class="med26-mock40-report-tile is-short">
                <div><div class="med26-mock40-rt-title">✍️ قسم الكتابة (الشورت / MEQ)</div><div class="med26-mock40-rt-sub">تم تقييم ${shortEntries.length} من ${shortTotal} أسئلة (2 درجة لكل سؤال)</div></div>
                <span class="med26-mock40-rt-score" dir="ltr">${shortPts} / ${shortMax}</span>
            </div>
        </div>`;
    } else {
        const pct = Math.round((ok / Math.max(1, total)) * 100), sc20 = Math.round(((ok / Math.max(1, total)) * 20) * 10) / 10;
        lastFinishedSessionSummary = { ok, total, sec, streak: maxSessionStreak };
        renderVsArenaResult(lastFinishedSessionSummary);

        document.getElementById('scorecard-mode-label').innerText = isBlitzMode ? '⚡ تحدي 60 ثانية' : (activeVsOpponent ? `⚔️ 1v1 ضد ${activeVsOpponent.n}` : is1v1CreatorMode ? `⚔️ تحدي 1v1 (${total} محطة)` : isExamSimulator ? `⏱️ المحاكي (${total} محطة)` : `📊 تقرير (${total} محطة)`);
        document.getElementById('report-score-20').innerText = `${sc20} / 20`;
        document.getElementById('report-score-badge').innerText = `نسبة الإتقان: ${pct}% (${ok} من ${total})`;
        document.getElementById('sc-correct').innerText = `${ok}/${total}`;
        document.getElementById('sc-streak').innerText = `🔥 ${maxSessionStreak}`;
        document.getElementById('sc-time').innerText = formatSecMMSS(sec);
    }

    const labs = {};
    entries.forEach(e => { const k = `${e.q.subject} • ${e.q.lab}`; if (!labs[k]) labs[k] = { t: 0, c: 0, s: e.q.subject, l: e.q.lab }; labs[k].t++; if (e.correct) labs[k].c++; });
    document.getElementById('report-labs-breakdown').innerHTML = mock40SummaryHtml + Object.entries(labs).sort((a, b) => (a[1].c / a[1].t) - (b[1].c / b[1].t)).map(([k, st]) => {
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
    currentList = m; currentIndex = 0; activeTimerSeconds = 0; isTheoryMock40Mode = false; isExamSimulator = false; isBlitzMode = false; sessionResults = {}; sessionStartTime = Date.now();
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
        .then(() => med26Toast(msg))
        .catch(() => prompt('انسخ رابط تحدي 1v1:', url));
}

function createDirectFriendChallenge() {
    const isTheory = document.body.dataset.track === 'theory';
    const trackPool = getTrackVisibleQuestions();
    const pool = [...trackPool].sort(() => Math.random() - 0.5).slice(0, Math.min(10, trackPool.length));
    if (!pool.length) {
        med26Toast(isTheory ? 'لا توجد أسئلة نظري منشورة حالياً لبدء تحدي 1v1.' : 'لا توجد محطات عملي متاحة حالياً لبدء تحدي 1v1.');
        return;
    }
    const unit = isTheory ? 'سؤال' : 'محطة';
    startExamSimulator(pool, `⚔️ تحدي صاحبي 1v1 (${pool.length} ${unit})`, { opponent: null, creatorMode: true });
}

function printCustomPDF(mode = 'both') {
    const ids = mode === 'mistakes' ? [...mistakeIds] : mode === 'bookmarks' ? [...bookmarkIds] : Array.from(new Set([...mistakeIds, ...bookmarkIds]));
    const list = questionsDB.filter(q => ids.includes(q.id));
    if (!list.length) { med26Toast('سلة الأخطاء والمفضلة فارغة حالياً!'); return; }
    document.getElementById('print-pdf-container').innerHTML = `<div style="text-align:center;border-bottom:3px solid #b88f4d;padding-bottom:12px;margin-bottom:20px;"><h1 style="font-size:22px;font-weight:900;margin:0;">ملف المراجعة الشخصي | MED26 (${list.length})</h1></div>` + list.map((q, i) => `
        <div class="print-station-box"><div style="display:flex;justify-content:space-between;border-bottom:1px solid #ddd;padding-bottom:5px;margin-bottom:8px;font-size:12px;font-weight:bold;"><span>#${i + 1} • ${q.subject} (${q.lab})</span><span>${q.year || ''}</span></div>
        <div style="text-align:left;" dir="ltr"><div style="font-weight:800;font-size:14px;margin-bottom:6px;white-space:pre-line;">${q.q}</div><div style="padding:8px;background:#eefaf4;border:1px solid #10b981;border-radius:8px;font-size:13px;font-weight:bold;">${q.a}</div></div>
        </div>`).join('');
    setTimeout(() => window.print(), 300);
}

// ================= 10. جدول الختم (Checklist) + مؤقت بومودورو =================
function getChecklistData() { try { return JSON.parse(localStorage.getItem('med26_f2_lab_checklist') || '{}'); } catch (e) { return {}; } }
var activeChecklistSubjectFilter = 'ALL';
function triggerChecklistCelebration(evt) {
    playToneSequence([440.0, 587.33], 'sine', 0.036, 0.09, 0.36);
    const r = evt?.target?.getBoundingClientRect() || { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 10, height: 10 };
    const isTheory = document.body.dataset.track === 'theory';
    const cols = isTheory ? ['#fb7185', '#ffe4e6', '#f43f5e', '#34d399'] : ['#ebd2a4', '#cfa96b', '#fff5dc', '#34d399'];
    for (let i = 0; i < 12; i++) {
        const p = document.createElement('div');
        p.style.cssText = `position:fixed;left:${r.left + r.width/2}px;top:${r.top + r.height/2}px;width:5px;height:5px;background:${cols[i % cols.length]};border-radius:50%;pointer-events:none;z-index:9999;`;
        document.body.appendChild(p);
        const ang = Math.random() * Math.PI * 2, v = 30 + Math.random() * 55;
        p.animate([{ transform: 'translate(0,0) scale(1)', opacity: 0.9 }, { transform: `translate(${Math.cos(ang)*v}px,${Math.sin(ang)*v+28}px) scale(0.2)`, opacity: 0 }], { duration: 540, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).onfinish = () => p.remove();
    }
}
function saveChecklistItem(labId, field, value, evt) {
    const d = getChecklistData(); if (!d[labId]) d[labId] = {}; d[labId][field] = value;
    localStorage.setItem('med26_f2_lab_checklist', JSON.stringify(d));
    if (field !== 'notes' && value === true) triggerChecklistCelebration(evt);
    const tr = evt?.target?.closest?.('tr.med26-cl-row');
    if (tr && field === 'study1') tr.classList.toggle('is-studied', !!value);
    updateChecklistProgressUI();
}
function filterChecklistBySubject(sub) {
    activeChecklistSubjectFilter = sub || 'ALL';
    openLabChecklistModal();
}
function updateChecklistProgressUI() {
    const d = getChecklistData(), labs = window.F2_OSPE_LABS || [];
    let checks = 0, studied = 0;
    labs.forEach(l => { const r = d[l.id] || {}; if (r.study1) studied++; ['study1','rev1','rev2','rev3','qs'].forEach(f => { if (r[f]) checks++; }); });
    const pct = labs.length ? Math.round((checks / (labs.length * 5)) * 100) : 0;
    const bar = document.getElementById('cl-progress-bar'), txt = document.getElementById('cl-progress-text'), pctPill = document.getElementById('cl-progress-pct'), b = document.getElementById('nav-cl-badge'), mb = document.getElementById('mob-cl-badge'), hl = document.getElementById('hero-quick-labs');
    if (bar) bar.style.width = `${pct}%`;
    if (pctPill) pctPill.innerText = `${pct}%`;
    if (txt) txt.innerText = `أنجزت مذاكرة ${studied} من ${labs.length} (${pct}%)`;
    if (b) b.innerText = `${studied}/${labs.length}`;
    if (mb) mb.innerText = `${studied}/${labs.length}`;
    if (hl) hl.innerText = `✅ ${studied}/${labs.length} (${labs.length ? Math.round((studied / labs.length) * 100) : 0}%)`;
}
function openLabChecklistModal() {
    let m = document.getElementById('f2-checklist-modal');
    if (!m) {
        m = document.createElement('div');
        m.id = 'f2-checklist-modal';
        m.className = 'fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto';
        m.onclick = (e) => { if (e.target === m) m.classList.add('hidden'); };
        document.body.appendChild(m);
    }
    const isTheory = document.body.dataset.track === 'theory';
    const d = getChecklistData(), allLabs = window.F2_OSPE_LABS || [];
    const subjects = Array.from(new Set(allLabs.map(l => l.subject)));
    if (activeChecklistSubjectFilter !== 'ALL' && !subjects.includes(activeChecklistSubjectFilter)) {
        activeChecklistSubjectFilter = 'ALL';
    }
    const visibleLabs = activeChecklistSubjectFilter === 'ALL' ? allLabs : allLabs.filter(l => l.subject === activeChecklistSubjectFilter);

    const filterTabsHtml = subjects.length > 1 ? `
        <div class="flex flex-wrap items-center gap-1.5 pt-2">
            <button type="button" onclick="filterChecklistBySubject('ALL')" class="comp-filter-tab ${activeChecklistSubjectFilter === 'ALL' ? 'is-active' : ''}">الكل (${allLabs.length})</button>
            ${subjects.map(s => {
                const cnt = allLabs.filter(l => l.subject === s).length;
                const safeS = s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                return `<button type="button" onclick="filterChecklistBySubject('${safeS}')" class="comp-filter-tab ${activeChecklistSubjectFilter === s ? 'is-active' : ''}">${s} (${cnt})</button>`;
            }).join('')}
        </div>` : '';

    const rows = visibleLabs.map(l => {
        const r = d[l.id] || {};
        const cb = f => `<td class="text-center"><input type="checkbox" ${r[f] ? 'checked' : ''} onchange="saveChecklistItem('${l.id}','${f}',this.checked,event)" class="med26-cl-cb"></td>`;
        const col = l.color || (isTheory ? '#f43f5e' : '#cfa96b');
        return `<tr class="med26-cl-row ${r.study1 ? 'is-studied' : ''}">
            <td class="text-center font-black text-xs text-[var(--gold-bright)]" style="font-family:'Oswald','Cairo',sans-serif">${String(l.num).padStart(2, '0')}</td>
            <td><span class="px-2.5 py-1 rounded-full text-[10.5px] font-black inline-flex items-center gap-1 border" style="background:${hexToRgbaGlow(col, 0.16)}; color:${col}; border-color:${hexToRgbaGlow(col, 0.42)};">${l.subject}</span></td>
            <td class="font-extrabold text-xs sm:text-[13px] text-[var(--text-main)]" dir="ltr" style="text-align:left">${l.title}</td>
            ${cb('study1')}${cb('rev1')}${cb('rev2')}${cb('rev3')}${cb('qs')}
            <td class="min-w-[140px]"><input type="text" value="${(r.notes || '').replace(/"/g, '&quot;')}" placeholder="ملاحظة..." oninput="saveChecklistItem('${l.id}','notes',this.value)" class="med26-cl-note-input"></td>
        </tr>`;
    }).join('');

    const barGrad = isTheory ? 'linear-gradient(90deg, #9f1239, #fb7185)' : 'linear-gradient(90deg, #9a7133, #ebd2a4)';
    m.innerHTML = `<div class="med26-obsidian-card med26-cl-dialog text-right" dir="rtl" onclick="event.stopPropagation()">
        <div class="med26-cl-head space-y-3">
            <div class="flex flex-wrap justify-between items-start gap-3">
                <div class="space-y-1">
                    <span class="med26-luxury-badge"><span>✦</span><span>${isTheory ? 'THEORY CHECKLIST • ختم المحاضرات' : 'F2 OSPE CHECKLIST • ختم اللابات'}</span></span>
                    <h2 class="text-base sm:text-xl font-black text-white">${isTheory ? `✅ خطة وChecklist محاضرات النظري (${allLabs.length} Lectures)` : `✅ خطة وChecklist لابات F2 OSPE (${allLabs.length} Labs)`}</h2>
                    <p id="cl-progress-text" class="text-xs text-[var(--text-muted)] font-bold"></p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span id="cl-progress-pct" class="px-3 py-1 rounded-full bg-black/45 border border-[var(--border-color)] text-xs font-black text-[var(--gold-bright)]">0%</span>
                    <button type="button" onclick="resetLabChecklistWithConfirm()" class="med26-slim-pill text-[11px] !text-rose-300">🗑️ تصفير</button>
                    <button type="button" onclick="document.getElementById('f2-checklist-modal').classList.add('hidden')" class="gold-btn px-4 py-1.5 rounded-full text-xs font-black">✖ إغلاق</button>
                </div>
            </div>
            <div class="w-full bg-black/45 h-2 rounded-full overflow-hidden border border-white/10"><div id="cl-progress-bar" class="h-full transition-all duration-500" style="width:0%; background:${barGrad};"></div></div>
            ${filterTabsHtml}
        </div>
        <div class="overflow-auto p-3 sm:p-5 flex-1">
            <table class="med26-cl-table text-right">
                <thead>
                    <tr>
                        <th class="text-center">#</th>
                        <th class="text-center">المادة</th>
                        <th class="text-left" dir="ltr">${isTheory ? 'Lecture Title' : 'Lab Title'}</th>
                        <th class="text-center">Study 1</th>
                        <th class="text-center">Rev 1</th>
                        <th class="text-center">Rev 2</th>
                        <th class="text-center">Rev 3</th>
                        <th class="text-center">Qs</th>
                        <th>ملاحظات</th>
                    </tr>
                </thead>
                <tbody>${rows || `<tr><td colspan="9" class="p-8 text-center text-xs font-bold text-[var(--text-muted)]">لا توجد عناصر مضافة بعد.</td></tr>`}</tbody>
            </table>
        </div>
    </div>`;
    m.classList.remove('hidden');
    updateChecklistProgressUI();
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
            else { clearInterval(pomoInterval); pomoIsRunning = false; playOspeBell(); updatePomoUI(); med26Toast(pomoMode === 'focus' ? '🎉 انتهى وقت المذاكرة!' : '⚡ انتهت الاستراحة!'); }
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
    con.innerHTML = Array.from({ length: 2 }).map(() => `
        <div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-4 space-y-3">
            <div class="med26-skel h-5 w-48"></div>
            <div class="space-y-2">${Array.from({ length: 5 }).map(() => `<div class="med26-skel h-10 w-full"></div>`).join('')}</div>
        </div>`).join('');
}

function buildScoreboardHTML() {
    const cfg = getTrackScoreboardCfg();
    const user = localStorage.getItem('med26_username') || 'طالب MED26';
    const sbU = document.getElementById('sb-current-user');
    const con = document.getElementById('scoreboard-four-lists');
    const stripEl = document.getElementById('sb-my-summary-strip');
    const headingEl = document.getElementById('sb-track-heading');
    const pillEl = document.getElementById('sb-track-edition-pill');
    const isTheory = document.body?.dataset?.track === 'theory';
    if (headingEl) headingEl.innerText = cfg.boardHeading;
    if (pillEl) pillEl.innerHTML = `<span>✦</span><span>${isTheory ? 'THEORY BANK • CRIMSON EDITION' : 'PRACTICAL OSPE • GOLD EDITION'}</span>`;
    if (sbU) sbU.innerText = user;
    if (!con) return;

    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const mySolved = getTotalSolvedCount();
    const myBestS = Math.max(
        parseInt(localStorage.getItem('med26_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_theory_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_mq_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_isl2_best_streak') || '0', 10),
        parseInt(localStorage.getItem('med26_ai_best_streak') || '0', 10),
        currentStreak
    );

    updateLeaderboardPrivacyBtnUI();
    const amHidden = isLeaderboardHidden();
    const uLow = user.trim().toLowerCase();
    const dedupMap = new Map();
    (Array.isArray(globalLivePlayers) ? globalLivePlayers : []).forEach(p => {
        if (!p || !p.name || p.hidden) return;
        const cleanName = String(p.name).trim();
        if (!cleanName) return;
        const k = cleanName.toLowerCase();
        if (amHidden && k === uLow) return;
        const prev = dedupMap.get(k);
        const s = Number(p.solved) || 0, b = Number(p.bestStreak) || 0;
        if (!prev) dedupMap.set(k, { name: cleanName, solved: s, bestStreak: b });
        else {
            prev.solved = Math.max(prev.solved, s);
            prev.bestStreak = Math.max(prev.bestStreak, b);
        }
    });
    const allPlayers = Array.from(dedupMap.values());
    const buildUnifiedBoard = (field, myVal, desc = true) => {
        const out = allPlayers
            .map(p => {
                const isMe = !amHidden && p.name.toLowerCase() === uLow;
                const val = isMe ? Math.max(Number(p[field]) || 0, myVal) : (Number(p[field]) || 0);
                return { name: p.name, val, me: isMe };
            })
            .filter(i => i.val > 0);
        if (!amHidden && myVal > 0 && !out.some(i => i.me)) out.push({ name: user, val: myVal, me: true });
        out.sort((a, z) => desc ? z.val - a.val : a.val - z.val);
        return out;
    };
    const rankList = buildUnifiedBoard('solved', mySolved, true);
    const myRankIdx = rankList.findIndex(i => i.me);
    const myRankStr = myRankIdx !== -1 ? `#${myRankIdx + 1}` : '—';
    const displayMySolved = myRankIdx !== -1 ? Math.max(mySolved, rankList[myRankIdx].val) : mySolved;
    const streakRankList = buildUnifiedBoard('bestStreak', myBestS, true);
    const myStreakItem = streakRankList.find(i => i.me);
    const displayMyBestS = myStreakItem ? Math.max(myBestS, myStreakItem.val) : myBestS;

    if (stripEl) {
        const sbErrBanner = window._med26LastSbError
            ? `<div class="col-span-full rounded-xl bg-amber-500/15 border border-amber-400/40 px-3.5 py-2 text-[11px] font-bold text-amber-200 flex items-center justify-between gap-2"><span>⚠️ تعذّر تحديث الترتيب السحابي حالياً (${esc(window._med26LastSbError)}) — تُعرض آخر نسخة محفوظة.</span><button type="button" onclick="renderScoreboardLists(true)" class="med26-slim-pill px-2.5 py-0.5 text-[11px]">🔄 إعادة المحاولة</button></div>`
            : '';
        stripEl.innerHTML = sbErrBanner + (amHidden
            ? `<div class="col-span-full rounded-2xl bg-rose-500/10 border border-rose-400/35 px-4 py-3 text-xs sm:text-sm font-bold text-rose-200 flex flex-wrap items-center justify-between gap-2"><span>🙈 اسمك وتقدمك مخفيّان حالياً عن قائمة المتصدرين (لن تُحتسب أسئلة جديدة أو ستريك جديد حتى تعيد التفعيل).</span><button type="button" onclick="toggleLeaderboardPrivacy()" class="med26-slim-pill px-3 py-1 text-xs font-black text-emerald-300 border-emerald-400/40">👁️ إعادة التفعيل الآن</button></div>`
            : `<div class="med26-sb-my-tile"><div class="text-lg sm:text-2xl font-black text-[var(--gold-bright)]" dir="ltr">${myRankStr}</div><div class="text-[10.5px] text-[var(--text-muted)] font-extrabold mt-0.5">🏆 ترتيبك الموحّد</div></div>
               <div class="med26-sb-my-tile"><div class="text-lg sm:text-2xl font-black text-white" dir="ltr">${displayMySolved}</div><div class="text-[10.5px] text-[var(--text-muted)] font-extrabold mt-0.5">✅ مجموع أسئلتك</div></div>
               <div class="med26-sb-my-tile"><div class="text-lg sm:text-2xl font-black text-[var(--gold-bright)]" dir="ltr">🔥 ${displayMyBestS}</div><div class="text-[10.5px] text-[var(--text-muted)] font-extrabold mt-0.5">⚡ أعلى سلسلة</div></div>`);
    }

    const boards = [
        { title: cfg.solvedTitle, unit: cfg.unit, desc: true, f: 'solved', my: displayMySolved },
        { title: '🔥 أعلى 15 في الـ Streak', unit: 'متتالية', desc: true, f: 'bestStreak', my: displayMyBestS }
    ];

    con.innerHTML = boards.map(b => {
        const list = buildUnifiedBoard(b.f, b.my, b.desc).slice(0, 15);

        if (!list.length) {
            return `<div class="med26-sb-board-col"><h3 class="text-sm sm:text-base font-black text-[var(--gold-bright)] border-b border-white/10 pb-2.5">${b.title}</h3><div class="text-center py-6 text-xs text-[var(--text-muted)] font-bold">لا توجد نتائج مسجلة بعد — كن أول المتصدرين! 🚀</div></div>`;
        }

        const top3 = list.slice(0, 3);
        const podOrder = top3.length === 3 ? [1, 0, 2] : top3.map((_, i) => i);
        const medals = ['👑 🥇', '⚡ 🥈', '🔥 🥉'];
        const podiumHtml = `<div class="med26-sb-podium-grid">${podOrder.map(rIdx => {
            const it = top3[rIdx];
            if (!it) return '';
            return `<div class="med26-sb-podium-card is-rank-${rIdx + 1}">
                <span class="text-sm sm:text-base font-black">${medals[rIdx]}</span>
                <span class="text-[11px] sm:text-xs font-black text-white truncate max-w-full">${esc(it.name)}${it.me ? ' ⭐' : ''}</span>
                <span class="med26-sb-val-badge">${it.val} ${b.unit}</span>
            </div>`;
        }).join('')}</div>`;

        const restRows = list.slice(3).map((it, i) => `
            <div class="med26-sb-row ${it.me ? 'is-me' : ''}">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="min-w-[30px] text-center font-black text-xs text-[var(--text-muted)]">#${i + 4}</span>
                    <span class="truncate">${esc(it.name)} ${it.me ? '<span class="text-[var(--gold-bright)]">(أنت ⭐)</span>' : ''}</span>
                </div>
                <span class="med26-sb-val-badge">${it.val} ${b.unit}</span>
            </div>`).join('');

        return `<div class="med26-sb-board-col">
            <h3 class="text-sm sm:text-base font-black text-[var(--gold-bright)] border-b border-white/10 pb-2.5">${b.title}</h3>
            ${podiumHtml}
            ${restRows ? `<div class="space-y-1.5">${restRows}</div>` : ''}
        </div>`;
    }).join('');
}
async function renderScoreboardLists(forceRefresh = false) {
    const cfg = getTrackScoreboardCfg();
    const con = document.getElementById('scoreboard-four-lists');
    const CACHE_TTL_MS = 45000;
    try {
        const cached = JSON.parse(localStorage.getItem(cfg.cacheKey) || 'null');
        if (Array.isArray(cached) && cached.length) globalLivePlayers = cached;
    } catch (e) {}
    const cachedTs = parseInt(localStorage.getItem(cfg.cacheTsKey) || '0', 10);
    const lastTs = Math.max(lastScoreboardFetchTime, cachedTs);
    const isDirty = localStorage.getItem('med26_sb_dirty') === '1';
    const needFetch = forceRefresh || isDirty || (!isFetchingScores && (Date.now() - lastTs > CACHE_TTL_MS || !globalLivePlayers.length));
    if (con && (!globalLivePlayers.length || forceRefresh) && needFetch) {
        renderScoreboardSkeleton(con);
    } else {
        buildScoreboardHTML();
    }
    if (needFetch) {
        isFetchingScores = true;
        try {
            if (typeof window.syncLiveScoreboard === 'function') await window.syncLiveScoreboard(true, true);
            lastScoreboardFetchTime = Date.now();
        } catch (e) {
            window._med26LastSbError = 'NETWORK';
        } finally {
            isFetchingScores = false;
        }
        buildScoreboardHTML();
        updateStatsUI();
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
async function changeUsernamePrompt() {
    const cur = (localStorage.getItem('med26_username') || '').trim();
    const next = prompt('اكتب اسمك أو لقبك للظهور في لوحة المتصدرين الموحّدة:', cur === 'طالب MED26' ? '' : cur);
    if (!next || !next.trim()) return;
    const clean = next.trim().slice(0, 32);
    localStorage.setItem('med26_username', clean);
    localStorage.setItem('med26_sb_dirty', '1');
    if (typeof med26Toast === 'function') med26Toast(`✅ تم تحديث اسمك إلى: ${clean}`, 'success');
    updateStatsUI();
    await renderScoreboardLists(true);
}
window.addEventListener('storage', (ev) => {
    if (!ev || !ev.key) return;
    if (ev.key === 'med26_total_solved_count' || ev.key === 'med26_best_streak' || ev.key === 'med26_scoreboard_cache_v1' || ev.key === 'med26_username') {
        try {
            const cached = JSON.parse(localStorage.getItem('med26_scoreboard_cache_v1') || 'null');
            if (Array.isArray(cached) && cached.length) globalLivePlayers = cached;
        } catch (e) {}
        updateStatsUI();
        const sbSec = document.getElementById('view-scoreboard');
        if (sbSec && !sbSec.classList.contains('hidden')) buildScoreboardHTML();
    }
});
function syncLiveScoreboard() {}

function hideCohortToast() { document.getElementById('live-cohort-toast')?.classList.remove('toast-visible'); }
function showCohortToast(msg, icon = '👑') {
    if (document.body.classList.contains('med26-zen-mode')) return;
    const t = document.getElementById('live-cohort-toast'); if (!t) return;
    document.getElementById('cohort-toast-text').innerText = msg;
    document.getElementById('cohort-toast-icon').innerText = icon;
    t.classList.remove('toast-visible');
    void t.offsetWidth;
    t.classList.add('toast-visible');
    clearTimeout(cohortToastTimer);
    cohortToastTimer = setTimeout(hideCohortToast, 6000);
}
async function pollLiveCohortActivity() {
    // تم إيقاف سحب scores.json الدوري كل 90 ثانية لتوفير 95%+ من باندويث Firebase
    if (document.hidden || initialPulseShown) return;
    try {
        const cached = Array.isArray(globalLivePlayers) && globalLivePlayers.length
            ? globalLivePlayers
            : JSON.parse(localStorage.getItem(getTrackScoreboardCfg().cacheKey) || '[]');
        if (!Array.isArray(cached) || !cached.length) return;
        initialPulseShown = true;
        const me = (localStorage.getItem('med26_username') || '').toLowerCase();
        const top = cached.filter(p => p?.name && p.name.toLowerCase() !== me && p.solved > 0).sort((a, b) => b.solved - a.solved)[0];
        const unitLbl = document.body.dataset.track === 'theory' ? 'سؤال' : 'محطة';
        if (top) setTimeout(() => showCohortToast(`يتصدر الدفعة حالياً ${top.name} بـ ${top.solved} ${unitLbl}! نافسه الآن 💪`, '👑'), 8000);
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
        const theoryTotalEl = document.getElementById('home-theory-custom-total');
        if (theoryTotalEl && typeof questionsDB !== 'undefined' && Array.isArray(questionsDB)) {
            const tCount = questionsDB.filter(q => q && q.track === 'theory').length;
            theoryTotalEl.innerText = `${tCount} سؤال`;
        }
        const theoryShortsEl = document.getElementById('home-theory-shorts-count');
        if (theoryShortsEl && typeof questionsDB !== 'undefined' && Array.isArray(questionsDB)) {
            const sCount = typeof getOfficialSixShortQuestions === 'function'
                ? getOfficialSixShortQuestions().length
                : questionsDB.filter(q => q && q.track === 'theory' && q.type !== 'mcq').length;
            theoryShortsEl.innerText = `${sCount} سؤال كتابة`;
        }
    } catch (e) {}
}

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const rm = document.getElementById('med26-rank-modal');
        if (rm && rm.classList.contains('open')) { rm.classList.remove('open'); return; }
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
    updateStatsUI(); updateMedQuestStatsUI(); updateSoundMuteLabelsUI(); updateContinueSessionBtnUI(); pickRandomSpotOfTheDay(false); updateMistakeToastMenuLabel(); fixTheorySubjectCardTopBorders(); applyReaderFontScale(getReaderFontScale()); applyTrainerLayout(getTrainerLayoutMode());
    const params = new URLSearchParams(window.location.search);
    if ((params.get('challenge') || params.get('station')) && sessionStorage.getItem('med26_session_agreed') === '1') { acceptDisclaimer(); return; }
    if (window.location.hash === '#/anki') { openAnkiPage(); return; }
    const hashView = (window.location.hash || '').replace(/^#\/?/, '').trim();
    const def = ['home', 'atlas', 'custom', 'scoreboard'].includes(hashView) ? hashView : (document.body.dataset.defaultView || 'home');
    if (hashView && hashView !== (document.body.dataset.defaultView || 'home') && ['home', 'atlas', 'custom', 'scoreboard'].includes(hashView)) {
        switchView(hashView, true);
    }
    if (def === 'atlas') renderAtlasGrid();
    if (def === 'scoreboard') renderScoreboardLists();
    if (def === 'custom') updateCustomCount();
});

// ================= 13. محرك الانسيابية الفائقة + ستارة الدخول لكل صفحة + إضاءة البطاقات + أنيميشن التمرير الثنائي =================
(function initMed26ButterMotionEngine() {
    if (window._med26ButterEngineLoaded) return;
    window._med26ButterEngineLoaded = true;

    // 0. ستارة الدخول السينمائية المخصّصة حسب ثيم الصفحة (العملي ذهبي / النظري قرمزي)
    function mountThemedPageCurtain() {
        const defView = document.body.dataset.defaultView || 'home';
        if (defView !== 'home') return;
        if (document.getElementById('med26-page-curtain')) return;

        const isTheory = (document.body.dataset.track || '').toLowerCase() === 'theory';
        const letters = isTheory
            ? [
                { ch: 'T', acc: false }, { ch: 'H', acc: false },
                { ch: 'E', acc: true  }, { ch: 'O', acc: true  },
                { ch: 'R', acc: false }, { ch: 'Y', acc: false }
            ]
            : [
                { ch: 'F', acc: true  }, { ch: '2', acc: true  },
                { ch: 'O', acc: false }, { ch: 'S', acc: false },
                { ch: 'P', acc: true  }, { ch: 'E', acc: true  }
            ];

        const curtain = document.createElement('div');
        curtain.id = 'med26-page-curtain';
        curtain.className = `med26-page-curtain cols-6 ${isTheory ? 'theme-theory' : 'theme-practical'} is-counting`;
        curtain.title = 'اضغط للتجاوز الفوري';
        curtain.innerHTML = `
            <div class="med26-pc-crest">
                <img src="${isTheory ? 'logo-theory.png' : 'logo.png'}" onerror="this.onerror=null;this.src='logo.png';" alt="MED26">
                <span class="med26-pc-crest-sub">${isTheory ? 'THEORY QUESTION BANK • MED26' : 'PRACTICAL F2 OSPE • MED26'}</span>
            </div>
            ${letters.map((it, i) => `<div class="med26-pc-col ${it.acc ? 'is-accent' : ''}"><span class="med26-pc-letter" style="animation-delay:${i * 45}ms">${it.ch}</span></div>`).join('')}
            <div class="med26-pc-bottom">
                <div class="med26-pc-bar-track"><div class="med26-pc-bar-fill"></div></div>
                <div class="med26-pc-hint">${isTheory ? '✦ جاري تهيئة بنك النظري • اضغط للتجاوز ✦' : '✦ جاري تهيئة بنك العملي OSPE • اضغط للتجاوز ✦'}</div>
            </div>
        `;

        let splitDone = false;
        const doSplit = () => {
            if (splitDone) return;
            splitDone = true;
            clearTimeout(timer);
            curtain.classList.add('is-splitting');
            setTimeout(() => { curtain.classList.add('is-done'); }, 1050);
        };
        curtain.addEventListener('click', doSplit);
        document.body.appendChild(curtain);
        const timer = setTimeout(doSplit, 1380);
    }

    // 1. شريط تقدّم التمرير العلوي + بارالاكس ناعم للكمبيوتر فقط (صفر عمل JS أثناء التمرير على الجوال والآيباد لمنع هبوط الفريمات)
    const _isTouchInitial = document.documentElement.classList.contains('is-ipad-or-touch');
    if (!_isTouchInitial) {
        let scrollTicking = false;
        window.addEventListener('scroll', () => {
            if (document.documentElement.classList.contains('is-ipad-or-touch')) return;
            if (scrollTicking) return;
            scrollTicking = true;
            requestAnimationFrame(() => {
                scrollTicking = false;
                const sy = window.scrollY || 0;
                const bar = document.getElementById('med26-scroll-progress');
                const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
                const pct = Math.min(1, Math.max(0, sy / docH));
                if (bar) bar.style.transform = `scaleX(${pct})`;
                if (!document.body.classList.contains('no-bg-motion') && window.innerWidth > 1024) {
                    const wm = document.querySelector('#bg-Stage .med26-site-watermark');
                    if (wm) wm.style.transform = `translate(-50%, calc(-50% + ${(sy * 0.08).toFixed(1)}px))`;
                    const silkA = document.querySelector('#bg-Stage .med26-silk-bg');
                    if (silkA) silkA.style.transform = `translate3d(0, ${(-sy * 0.06).toFixed(1)}px, 0)`;
                }
            });
        }, { passive: true });
    }

    window.addEventListener('DOMContentLoaded', () => {
        mountThemedPageCurtain();

        const glow = document.getElementById('med26-site-cursor-glow');
        const isFinePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

        // 2. هالة المؤشر + إضاءة المؤشر التفاعلية الفخمة على البطاقات الرئيسية
        if (isFinePointer) {
            let raf = false, gx = -999, gy = -999;
            window.addEventListener('mousemove', (e) => {
                if (document.body.classList.contains('no-bg-motion')) { if (glow) glow.style.opacity = '0'; return; }
                if (glow) {
                    gx = e.clientX - 270;
                    gy = e.clientY - 270;
                    glow.style.opacity = '1';
                    if (!raf) {
                        raf = true;
                        requestAnimationFrame(() => {
                            raf = false;
                            glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
                        });
                    }
                }
                const card = e.target && e.target.closest ? e.target.closest('.med26-obsidian-card, .comp-preview-frame') : null;
                if (card) {
                    const r = card.getBoundingClientRect();
                    card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
                    card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
                }
            }, { passive: true });
            document.addEventListener('mouseleave', () => { if (glow) glow.style.opacity = '0'; });
        }

        // 3. أنيميشن التمرير الناعم للكمبيوتر فقط (إظهار فوري على الجوال والآيباد لتمرير 60-120fps بدون تقطيع)
        const _isTouchOrMobile = document.documentElement.classList.contains('is-ipad-or-touch') || window.innerWidth <= 1024;
        if (_isTouchOrMobile) {
            document.querySelectorAll('.med26-reveal').forEach(el => el.classList.add('is-visible'));
        } else if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver((entries) => {
                entries.forEach(en => {
                    if (en.isIntersecting) {
                        en.target.classList.add('is-visible');
                        io.unobserve(en.target);
                    }
                });
            }, { threshold: _isTouchOrMobile ? 0.03 : 0.06, rootMargin: _isTouchOrMobile ? '0px 0px -8px 0px' : '0px 0px -20px 0px' });

            const REVEAL_SEL = '.med26-reveal:not([data-med26-reveal-bound]), footer .med26-footer-ribbon:not([data-med26-reveal-bound]), #view-custom .med26-obsidian-card:not([data-med26-reveal-bound]), #atlas-grid > div:not([data-med26-reveal-bound]), #scoreboard-four-lists > div:not([data-med26-reveal-bound])';
            const observeScrollTargets = () => {
                const targets = document.querySelectorAll(REVEAL_SEL);
                if (!targets.length) return;
                targets.forEach((el, idx) => {
                    el.dataset.med26RevealBound = '1';
                    el.classList.add('med26-reveal');
                    if (!el.style.getPropertyValue('--reveal-delay')) {
                        const stepMs = _isTouchOrMobile ? 35 : 55;
                        el.style.setProperty('--reveal-delay', `${Math.min((idx % 3) * stepMs, stepMs * 3)}ms`);
                    }
                    const rect = el.getBoundingClientRect();
                    if (rect.top < window.innerHeight * 0.95 && rect.bottom > 0) {
                        el.classList.add('is-visible');
                    } else {
                        io.observe(el);
                    }
                });
            };
            observeScrollTargets();
            if (typeof MutationObserver !== 'undefined' && document.body) {
                let obsTimer = null;
                new MutationObserver(() => {
                    if (obsTimer) return;
                    obsTimer = setTimeout(() => { obsTimer = null; observeScrollTargets(); }, 220);
                }).observe(document.body, { childList: true, subtree: true });
            }
        } else {
            document.querySelectorAll('.med26-reveal').forEach(el => el.classList.add('is-visible'));
        }

        // 4. تمرير انسيابي ناعم لعجلة الفأرة على سطح المكتب (Lenis-style inertia)
        if (isFinePointer) {
            let targetY = window.scrollY;
            let currentY = window.scrollY;
            let running = false;

            const isScrollableChild = (node, deltaY) => {
                let el = node;
                while (el && el !== document.body && el !== document.documentElement) {
                    const st = window.getComputedStyle(el);
                    const oy = st.overflowY;
                    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
                        if (deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
                        if (deltaY < 0 && el.scrollTop > 1) return true;
                    }
                    el = el.parentElement;
                }
                return false;
            };

            const step = () => {
                const diff = targetY - currentY;
                if (Math.abs(diff) < 0.45) {
                    window.scrollTo(0, targetY);
                    currentY = targetY;
                    running = false;
                    return;
                }
                currentY += diff * 0.092;
                window.scrollTo(0, currentY);
                requestAnimationFrame(step);
            };

            window.addEventListener('wheel', (e) => {
                if (e.ctrlKey || document.body.classList.contains('no-bg-motion') || document.body.classList.contains('modal-open')) return;
                if (document.getElementById('zoom-modal') && !document.getElementById('zoom-modal').classList.contains('hidden')) return;
                if (isScrollableChild(e.target, e.deltaY)) return;

                e.preventDefault();
                const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
                if (!running) {
                    currentY = window.scrollY;
                    targetY = currentY;
                }
                const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
                targetY = Math.max(0, Math.min(maxScroll, targetY + delta * 1.05));
                if (!running) {
                    running = true;
                    requestAnimationFrame(step);
                }
            }, { passive: false });

            window.addEventListener('scroll', () => {
                if (!running) {
                    currentY = window.scrollY;
                    targetY = window.scrollY;
                }
            }, { passive: true });
        }
    });
})();

// ================= إبطاء حركة الخلفية بسلاسة إلى 25% عند حل الأسئلة لمنع التشتت =================
window.syncBgStagePlaybackRate = function(isSolving) {
    const stage = document.getElementById('bg-Stage');
    const targetRate = isSolving ? 0.25 : 1;
    if (stage && typeof stage.getAnimations === 'function') {
        try {
            const anims = stage.getAnimations({ subtree: true });
            if (anims && anims.length) {
                anims.forEach(a => { try { a.playbackRate = targetRate; } catch (e) {} });
                document.body.classList.remove('bg-slow-fallback');
                return;
            }
        } catch (e) {}
    }
    document.body.classList.toggle('bg-slow-fallback', !!isSolving);
};


// ================= دعم زر الرجوع في المتصفح للتبديل الداخلي بين الأقسام =================
window.addEventListener('popstate', (e) => {
    const hashView = (window.location.hash || '').replace(/^#\/?/, '').trim();
    const target = (e.state && e.state.view) || hashView || (document.body.dataset.defaultView || 'home');
    if (['home', 'atlas', 'custom', 'scoreboard', 'report', 'trainer'].includes(target)) {
        isHandlingRouteChange = true;
        try { switchView(target, true); } finally { isHandlingRouteChange = false; }
    }
});
