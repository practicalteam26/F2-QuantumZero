/* ================= MED26 Unified Flashcards Engine (flashcards-engine.js) =================
   المحرك الموحّد لصفحات البطاقات (anki.html • islamic2.html • ai.html)
   يعتمد على window.MED26_FC_CONFIG + med26-tools.js
   ========================================================================================== */
(function () {
    const CFG = Object.assign({
        track: 'anki',
        trackLabel: 'بطاقات النظري',
        dataVar: 'MEDQUEST_CARDS',
        colorsVar: 'MEDQUEST_SUBJECT_COLORS',
        dataFile: 'medquest-data.js',
        slidesDir: 'medquest-slides',
        storagePrefix: 'med26_mq',
        accentHex: '#38bdf8',
        accentGradEnd: '#7dd3fc',
        accentTw: 'sky',
        logoSrc: 'logo-anki.png',
        unitSingular: 'مادة',
        unitPlural: 'مواد',
        lessonSingular: 'محاضرة',
        lessonPlural: 'محاضرات',
        unitLabel: 'المادة',
        lessonListLabel: 'محاضرات المادة',
        sourceMode: 'none', // 'none' | 'islamic2' | 'ai'
        subjectOrder: null,
        defaultDir: 'auto', // 'ltr' | 'rtl' | 'auto'
        emptyTitle: 'القسم جاهز لاستقبال البطاقات ✨',
        emptySub: 'سيتم إضافة البطاقات هنا قريباً بإذن الله.'
    }, window.MED26_FC_CONFIG || {});

    const FB_URL = 'https://med26-f2-ospe-default-rtdb.firebaseio.com';
    const DAY_MS = 86400000;
    const SRS_KEY = `${CFG.storagePrefix}_srs_v1`;
    const MASTERED_KEY = `${CFG.storagePrefix}_mastered`;
    const MISTAKES_KEY = `${CFG.storagePrefix}_mistakes`;
    const BOOKMARKS_KEY = `${CFG.storagePrefix}_bookmarks`;

    const PAGE_SB_CFG = {
        fbNode: 'scores',
        solvedKey: 'med26_total_solved_count',
        streakKey: 'med26_best_streak',
        cacheKey: 'med26_scoreboard_cache_v1',
        cacheTsKey: 'med26_scoreboard_cache_ts',
        fbKeyStore: 'med26_score_fb_key',
        solvedTitle: '🏆 أكثر 15 طالب حلّوا أسئلة في المنصة'
    };

    function getCardsArray() {
        const arr = window[CFG.dataVar];
        return Array.isArray(arr) ? arr : [];
    }

    // ================= 1. ستارة الدخول + إبطاء الخلفية + الأصوات الهادئة =================
    let ankiCurtainSplit = false;
    let ankiCurtainTimer = null;
    function dismissAnkiCurtain() {
        const c = document.getElementById('med26-page-curtain');
        if (!c || ankiCurtainSplit) return;
        ankiCurtainSplit = true;
        clearTimeout(ankiCurtainTimer);
        c.classList.add('is-splitting');
        setTimeout(() => { c.classList.add('is-done'); }, 1050);
    }
    ankiCurtainTimer = setTimeout(dismissAnkiCurtain, 1380);

    function syncBgStagePlaybackRate(isSolving) {
        const stage = document.getElementById('bg-Stage');
        const rate = isSolving ? 0.25 : 1;
        if (stage && typeof stage.getAnimations === 'function') {
            try {
                const anims = stage.getAnimations({ subtree: true });
                if (anims && anims.length) {
                    anims.forEach(a => { try { a.playbackRate = rate; } catch (e) {} });
                    document.body.classList.remove('bg-slow-fallback');
                    return;
                }
            } catch (e) {}
        }
        document.body.classList.toggle('bg-slow-fallback', !!isSolving);
    }

    let _audioCtx = null;
    function isSoundMuted() { return localStorage.getItem('med26_sound_muted') === '1'; }
    function updateSoundMuteBtnUI() {
        const ic = isSoundMuted() ? '🔇' : '🔊';
        ['anki-sound-btn', 'mq-sound-btn'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerText = ic;
        });
    }
    function toggleSoundMute() {
        const next = !isSoundMuted();
        localStorage.setItem('med26_sound_muted', next ? '1' : '0');
        updateSoundMuteBtnUI();
        if (!next) playSoftChime([440, 523.25], 0.036, 0.09, 0.34);
    }
    function playSoftChime(freqs, vol = 0.038, step = 0.10, dur = 0.38) {
        if (isSoundMuted()) return;
        try {
            if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (_audioCtx.state === 'suspended') _audioCtx.resume();
            const ctx = _audioCtx;
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(1500, ctx.currentTime);
            filter.Q.setValueAtTime(0.6, ctx.currentTime);
            filter.connect(ctx.destination);
            const safeVol = Math.min(0.06, Math.max(0.015, vol));
            freqs.forEach((f, i) => {
                const t0 = ctx.currentTime + i * step;
                const osc = ctx.createOscillator(), gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(f, t0);
                gain.gain.setValueAtTime(0.0001, t0);
                gain.gain.linearRampToValueAtTime(safeVol, t0 + 0.032);
                gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
                osc.connect(gain); gain.connect(filter);
                osc.start(t0); osc.stop(t0 + dur + 0.04);
            });
        } catch (e) {}
    }

    // ================= 2. القراءة والمظهر والأذكار وتثبيت التمرير =================
    const READER_FONT_STEPS = [0.85, 0.92, 1.0, 1.12, 1.24, 1.36];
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

    function applyThemeMode(mode) {
        const valid = ['dark', 'amoled', 'light'].includes(mode) ? mode : 'dark';
        document.body.classList.remove('light-mode', 'amoled-mode');
        document.documentElement.classList.remove('light-mode', 'amoled-mode');
        if (valid === 'light') { document.body.classList.add('light-mode'); document.documentElement.classList.add('light-mode'); }
        else if (valid === 'amoled') { document.body.classList.add('amoled-mode'); document.documentElement.classList.add('amoled-mode'); }
        localStorage.setItem('med26_theme_mode', valid);
        const icon = valid === 'dark' ? '🌙' : valid === 'amoled' ? '🖤' : '☀️';
        ['anki-header-theme-btn', 'mq-theme-btn'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerText = icon;
        });
    }
    function toggleTheme() {
        const cur = localStorage.getItem('med26_theme_mode') || 'dark';
        applyThemeMode(cur === 'dark' ? 'amoled' : cur === 'amoled' ? 'light' : 'dark');
    }
    function applyBgMotionPref(enabled) {
        document.body.classList.toggle('no-bg-motion', !enabled);
        localStorage.setItem('med26_bg_motion_v2', enabled ? 'on' : 'off');
        const btn = document.getElementById('anki-motion-btn');
        if (btn) btn.innerText = enabled ? '🌌' : '⏸️';
    }
    function toggleBgMotion() { applyBgMotionPref(localStorage.getItem('med26_bg_motion_v2') === 'off'); }
    function goBackToMainSite() { window.location.href = 'index.html'; }

    (function initEnvPrefs() {
        try {
            const ua = navigator.userAgent || '';
            const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            const isMobUa = /Android|iPhone|iPod|Mobile|Tablet/i.test(ua);
            const isCoarseTouch = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
            if (isIPad || isMobUa || isCoarseTouch) document.documentElement.classList.add('is-ipad-or-touch');
        } catch (e) {}
        applyThemeMode(localStorage.getItem('med26_theme_mode') || 'dark');
        applyBgMotionPref(localStorage.getItem('med26_bg_motion_v2') !== 'off');
        applyReaderFontScale(getReaderFontScale());
        updateSoundMuteBtnUI();
    })();

    const ADHKAR = [
        "📖 ﴿وَقُل رَّبِّ زِدْنِي عِلْمًا﴾",
        "📖 ﴿رَبِّ اشْرَحْ لِي صَدْرِي ۝ وَيَسِّرْ لِي أَمْرِي﴾",
        "📖 ﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾",
        "📖 ﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾",
        "📖 ﴿وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ عَلَيْهِ تَوَكَّلْتُ وَإِلَيْهِ أُنِيبُ﴾",
        "🌿 سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
        "🤲 اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا",
        "✨ اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
        "💎 لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ",
        "💡 اللَّهُمَّ انْفَعْنِي بِمَا عَلَّمْتَنِي، وَعَلِّمْنِي مَا يَنْفَعُنِي، وَزِدْنِي عِلْمًا"
    ];
    let footerVerseIdx = Math.floor(Math.random() * ADHKAR.length);
    function rotateFooterRibbonVerse() {
        const el = document.getElementById('med26-footer-verse');
        if (!el) return;
        footerVerseIdx = (footerVerseIdx + 1) % ADHKAR.length;
        el.classList.add('is-fading');
        setTimeout(() => {
            el.innerText = ADHKAR[footerVerseIdx];
            el.classList.remove('is-fading');
        }, 420);
    }
    setInterval(rotateFooterRibbonVerse, 12000);

    let _scrollLockDepth = 0;
    function lockScrollDuringAnswerUpdate(fn) {
        if (_scrollLockDepth > 0) return fn();
        _scrollLockDepth++;
        const lockedY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
        const lockedX = window.scrollX || window.pageXOffset || 0;
        if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        try { return fn(); } finally {
            _scrollLockDepth--;
            let userMoved = false;
            const cancel = () => { userMoved = true; };
            window.addEventListener('touchstart', cancel, { passive: true, once: true });
            window.addEventListener('wheel', cancel, { passive: true, once: true });
            const restore = () => {
                if (userMoved) return;
                const curY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
                if (Math.abs(curY - lockedY) > 1) window.scrollTo({ top: lockedY, left: lockedX, behavior: 'instant' });
            };
            restore();
            requestAnimationFrame(() => { restore(); requestAnimationFrame(restore); });
            setTimeout(() => {
                restore();
                window.removeEventListener('touchstart', cancel);
                window.removeEventListener('wheel', cancel);
            }, 80);
        }
    }

    function speakMedicalText(rawText) {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const txt = String(rawText || '').replace(/\s+/g, ' ').trim();
        if (!txt) return;
        const u = new SpeechSynthesisUtterance(txt);
        u.lang = /[\u0600-\u06FF]/.test(txt) ? 'ar-SA' : 'en-US';
        u.rate = 0.90;
        window.speechSynthesis.speak(u);
    }

    function getSubjectIconSvg(subjectName, size = 20) {
        const key = String(subjectName || '').trim().toLowerCase();
        const s = Number(size) || 20;
        let inner = '';
        if (key.includes('genet')) inner = `<path d="M8 3c0 4 8 4 8 9s-8 5-8 9"/><path d="M16 3c0 4-8 4-8 9s8 5 8 9"/><line x1="9" y1="6" x2="15" y2="6"/><line x1="9.5" y1="12" x2="14.5" y2="12"/><line x1="9" y1="18" x2="15" y2="18"/>`;
        else if (key.includes('micro')) inner = `<circle cx="12" cy="12" r="5.2"/><circle cx="10.5" cy="10.8" r="1" fill="currentColor" stroke="none"/><circle cx="13.8" cy="13.2" r="0.9" fill="currentColor" stroke="none"/><line x1="12" y1="3" x2="12" y2="6.8"/><line x1="12" y1="17.2" x2="12" y2="21"/><line x1="3" y1="12" x2="6.8" y2="12"/><line x1="17.2" y1="12" x2="21" y2="12"/>`;
        else if (key.includes('histo')) inner = `<path d="M12 3.5c4.9 0 8.5 3.3 8.5 8.1 0 4.9-3.9 8.9-8.8 8.9-4.7 0-8.2-3.4-8.2-8.2 0-5 3.6-8.8 8.5-8.8z"/><circle cx="11.5" cy="12" r="3.1"/>`;
        else if (key.includes('pharm')) inner = `<path d="M10.5 4.5a4.24 4.24 0 0 1 6 6l-6 6a4.24 4.24 0 0 1-6-6l6-6z"/><line x1="7.5" y1="7.5" x2="13.5" y2="13.5"/>`;
        else if (key.includes('patho')) inner = `<path d="M6 19.5h12"/><path d="M10 19.5v-2.5"/><path d="M14.5 17a5.5 5.5 0 0 0-1-10.9"/><path d="M9.5 4.5l3 1.5-2.5 5-3-1.5 2.5-5z"/>`;
        else if (key.includes('bioch')) inner = `<polygon points="12,4 18,7.5 18,14.5 12,18 6,14.5 6,7.5"/><circle cx="12" cy="11" r="2.2"/>`;
        else if (key.includes('physio')) inner = `<path d="M2.5 12h4l2.2-6 3.1 12 2.4-7.5 1.8 1.5h5.5"/>`;
        else inner = `<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>`;
        return `<span class="subject-svg-icon" aria-hidden="true"><svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></span>`;
    }

    function hexToRgbaGlow(hex, alpha = 0.36) {
        const m = String(hex || '').trim().match(/^#?([0-9a-fA-F]{6})$/);
        if (!m) return hex || 'rgba(56,189,248,0.36)';
        const n = parseInt(m[1], 16);
        return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
    }

    function mqEscapeHtml(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // ================= 3. محرك تكبير السلايدات (Pinch-to-Zoom & Pan) =================
    const zoomState = { scale: 1, x: 0, y: 0, dragging: false, sx: 0, sy: 0, startX: 0, startY: 0, pinchDist: 0, pinchScale: 1, lastTap: 0 };
    function applyZoomTransform(noAnim = false) {
        const img = document.getElementById('zoom-img'), lbl = document.getElementById('zoom-scale-label');
        if (!img) return;
        if (zoomState.scale <= 1) { zoomState.scale = 1; zoomState.x = 0; zoomState.y = 0; }
        img.classList.toggle('zoom-dragging', noAnim);
        img.style.transform = `translate3d(${zoomState.x}px, ${zoomState.y}px, 0) scale(${zoomState.scale})`;
        if (lbl) lbl.innerText = `${Math.round(zoomState.scale * 100)}%`;
    }
    function adjustZoomScale(delta) { zoomState.scale = Math.max(1, Math.min(4.5, +(zoomState.scale + delta).toFixed(2))); applyZoomTransform(false); }
    function resetZoomTransform() { zoomState.scale = 1; zoomState.x = 0; zoomState.y = 0; applyZoomTransform(false); }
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
    (function bindZoomEvents() {
        const stage = document.getElementById('zoom-stage'), zImg = document.getElementById('zoom-img');
        if (!stage || !zImg) return;
        const dist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        stage.addEventListener('wheel', (e) => { e.preventDefault(); adjustZoomScale(e.deltaY < 0 ? 0.3 : -0.3); }, { passive: false });
        zImg.addEventListener('dblclick', (e) => { e.stopPropagation(); if (zoomState.scale > 1.2) resetZoomTransform(); else { zoomState.scale = 2.4; applyZoomTransform(false); } });
        stage.addEventListener('mousedown', (e) => {
            if (e.target === stage && zoomState.scale <= 1) { closeZoomModal(); return; }
            if (zoomState.scale <= 1) return;
            e.preventDefault(); zoomState.dragging = true; zoomState.sx = e.clientX; zoomState.sy = e.clientY; zoomState.startX = zoomState.x; zoomState.startY = zoomState.y;
        });
        window.addEventListener('mousemove', (e) => {
            if (!zoomState.dragging) return;
            zoomState.x = zoomState.startX + (e.clientX - zoomState.sx);
            zoomState.y = zoomState.startY + (e.clientY - zoomState.sy);
            applyZoomTransform(true);
        });
        window.addEventListener('mouseup', () => { if (zoomState.dragging) { zoomState.dragging = false; applyZoomTransform(false); } });
        stage.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2) { zoomState.dragging = false; zoomState.pinchDist = dist(e.touches[0], e.touches[1]); zoomState.pinchScale = zoomState.scale; }
            else if (e.touches.length === 1) {
                const now = Date.now();
                if (now - zoomState.lastTap < 280) { if (zoomState.scale > 1.2) resetZoomTransform(); else { zoomState.scale = 2.4; applyZoomTransform(false); } zoomState.lastTap = 0; return; }
                zoomState.lastTap = now;
                if (zoomState.scale > 1) { zoomState.dragging = true; zoomState.sx = e.touches[0].clientX; zoomState.sy = e.touches[0].clientY; zoomState.startX = zoomState.x; zoomState.startY = zoomState.y; }
            }
        }, { passive: true });
        stage.addEventListener('touchmove', (e) => {
            if (e.touches.length === 2 && zoomState.pinchDist > 0) {
                e.preventDefault(); zoomState.scale = Math.max(1, Math.min(4.5, zoomState.pinchScale * (dist(e.touches[0], e.touches[1]) / zoomState.pinchDist))); applyZoomTransform(true);
            } else if (e.touches.length === 1 && zoomState.dragging) {
                e.preventDefault(); zoomState.x = zoomState.startX + (e.touches[0].clientX - zoomState.sx); zoomState.y = zoomState.startY + (e.touches[0].clientY - zoomState.sy); applyZoomTransform(true);
            }
        }, { passive: false });
        stage.addEventListener('touchend', () => { zoomState.dragging = false; zoomState.pinchDist = 0; applyZoomTransform(false); }, { passive: true });
    })();

    // ================= 4. خوارزمية SM-2 والحالة والمزامنة السحابية =================
    let mqSrsMap = {};
    try {
        const rawSrs = JSON.parse(localStorage.getItem(SRS_KEY) || '{}');
        if (rawSrs && typeof rawSrs === 'object' && !Array.isArray(rawSrs)) mqSrsMap = rawSrs;
    } catch (e) { mqSrsMap = {}; }

    let mqMasteredIds = JSON.parse(localStorage.getItem(MASTERED_KEY) || '[]');
    let mqMistakeIds = JSON.parse(localStorage.getItem(MISTAKES_KEY) || '[]');
    let mqBookmarkIds = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]');
    let mqKindFilter = 'all';
    let mqSourceFilter = 'all';
    let mqCurrentList = [];
    let mqCurrentIndex = 0;
    let mqSessionResults = {};
    let mqCurrentCardRated = false;
    let mqFlashcardMode = false;
    let mqMatchState = null;
    let mqWbState = null;
    let mqOrderState = null;
    let mqToastTimer = null;

    let selectedAnkiSubject = null;
    let selectedAnkiLecSearch = '';
    let expandedAnkiLecKey = null;
    let ankiHoverTimer = null;

    function mqIsCardDue(id, now = Date.now()) {
        const r = mqSrsMap[id];
        return !!(r && (r.interval === 0 || (typeof r.dueDate === 'number' && r.dueDate > 0 && r.dueDate <= now)));
    }
    function mqGetDueCount() {
        const now = Date.now();
        return Object.keys(mqSrsMap).filter(id => mqIsCardDue(id, now)).length;
    }
    function mqFormatIntervalArabic(days, isAgain = false) {
        if (isAgain || days === 0) return '10 دقائق';
        if (days < 1) return '12 ساعة';
        if (days === 1) return 'يوم واحد';
        if (days === 2) return 'يومان';
        if (days <= 10) return `${days} أيام`;
        if (days < 30) return `${days} يوماً`;
        const months = Math.round((days / 30) * 10) / 10;
        return months === 1 ? 'شهر واحد' : `${months} شهر`;
    }
    function mqComputeSm2(state, rating) {
        const now = Date.now();
        const prevReps = state?.reps || 0, prevInt = state?.interval || 0, prevEase = state?.ease || 2.5, prevLapses = state?.lapses || 0;
        if (rating === 1) return { reps: 0, interval: 0, ease: Math.max(1.3, +(prevEase - 0.2).toFixed(2)), lapses: prevLapses + 1, dueDate: now + 10 * 60 * 1000, lastReviewed: now, label: mqFormatIntervalArabic(0, true) };
        if (rating === 2) {
            const nextInt = prevReps === 0 ? 0.5 : Math.max(1, Math.round(Math.max(1, prevInt) * 1.2));
            return { reps: Math.max(1, prevReps + 1), interval: nextInt, ease: Math.max(1.3, +(prevEase - 0.15).toFixed(2)), lapses: prevLapses, dueDate: now + Math.round(nextInt * DAY_MS), lastReviewed: now, label: mqFormatIntervalArabic(nextInt) };
        }
        if (rating === 3) {
            const nextInt = prevReps === 0 ? 1 : prevReps === 1 ? 6 : Math.max(2, Math.round(Math.max(1, prevInt) * prevEase));
            return { reps: prevReps + 1, interval: nextInt, ease: prevEase, lapses: prevLapses, dueDate: now + nextInt * DAY_MS, lastReviewed: now, label: mqFormatIntervalArabic(nextInt) };
        }
        const baseInt = prevReps === 0 ? 4 : prevReps === 1 ? 8 : Math.max(3, Math.round(Math.max(1, prevInt) * prevEase * 1.3));
        return { reps: prevReps + 1, interval: baseInt, ease: Math.min(3.0, +(prevEase + 0.15).toFixed(2)), lapses: prevLapses, dueDate: now + baseInt * DAY_MS, lastReviewed: now, label: mqFormatIntervalArabic(baseInt) };
    }
    function mqShowToast(msg) {
        const el = document.getElementById('mq-requeue-toast');
        if (!el) return;
        el.innerText = msg;
        el.classList.remove('hidden');
        clearTimeout(mqToastTimer);
        mqToastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
    }

    function applyFlashcardCloudOverrides(cardsArr, ov) {
        if (!Array.isArray(cardsArr) || !ov || typeof ov !== 'object') return cardsArr || [];
        const delSet = new Set((Array.isArray(ov.deleted) ? ov.deleted : []).map(String));
        const out = cardsArr.filter(c => c && !delSet.has(String(c.id)));
        const editedObj = (ov.edited && typeof ov.edited === 'object') ? ov.edited : {};
        Object.values(editedObj).forEach(card => {
            if (!card || !card.id || delSet.has(String(card.id))) return;
            const idx = out.findIndex(x => String(x.id) === String(card.id));
            if (idx !== -1) out[idx] = card;
            else out.push(card);
        });
        return out;
    }

    async function syncFlashcardsCloudOverrides(baseCards) {
        const TRK = CFG.track;
        const VER_KEY = `med26_ver_fc_${TRK}`;
        const CACHE_KEY = `med26_fc_overrides_${TRK}`;
        let ov = null;
        try { ov = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) {}
        if (/^https?:$/i.test(window.location.protocol) && typeof fetch === 'function') {
            try {
                const vr = await fetch(`${FB_URL}/content/version/fc_${TRK}.json?t=${Date.now()}`, { cache: 'no-store' });
                const cloudVer = vr.ok ? await vr.json() : null;
                if (cloudVer !== null && cloudVer !== undefined && String(cloudVer) !== localStorage.getItem(VER_KEY)) {
                    const r = await fetch(`${FB_URL}/content/flashcards/${TRK}.json?t=${Date.now()}`, { cache: 'no-store' });
                    if (r.ok) {
                        ov = await r.json();
                        localStorage.setItem(CACHE_KEY, JSON.stringify(ov || {}));
                        localStorage.setItem(VER_KEY, String(cloudVer));
                    }
                }
            } catch (e) {}
        }
        return ov ? applyFlashcardCloudOverrides(baseCards, ov) : baseCards;
    }

    async function ensureDataReady() {
        if (!Array.isArray(window[CFG.dataVar])) {
            if (/^https?:$/i.test(window.location.protocol) && typeof fetch === 'function') {
                for (const url of [CFG.dataFile, `./${CFG.dataFile}`, `/${CFG.dataFile}`]) {
                    try {
                        const res = await fetch(`${url}?v=${Date.now()}`, { cache: 'no-store' });
                        if (!res.ok) continue;
                        const txt = (await res.text()).trim();
                        if (!txt || txt.startsWith('<')) continue;
                        const cm = txt.match(new RegExp(`window\\.${CFG.colorsVar}\\s*=\\s*(\\{[\\s\\S]*?\\});`));
                        if (cm) { try { window[CFG.colorsVar] = JSON.parse(cm[1]); } catch (e) {} }
                        const dm = txt.match(new RegExp(`window\\.${CFG.dataVar}\\s*=\\s*(\\[[\\s\\S]*\\])\\s*;?`));
                        if (dm) {
                            const parsed = JSON.parse(dm[1]);
                            if (Array.isArray(parsed)) { window[CFG.dataVar] = parsed; break; }
                        }
                    } catch (e) {}
                }
            }
            if (!Array.isArray(window[CFG.dataVar])) window[CFG.dataVar] = [];
        }
        const flagKey = `_fcCloudSynced_${CFG.track}`;
        if (!window[flagKey]) {
            window[flagKey] = true;
            window[CFG.dataVar] = await syncFlashcardsCloudOverrides(window[CFG.dataVar]);
        }
        return window[CFG.dataVar];
    }

    function mqSaveProgress() {
        localStorage.setItem(MASTERED_KEY, JSON.stringify(mqMasteredIds));
        localStorage.setItem(MISTAKES_KEY, JSON.stringify(mqMistakeIds));
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(mqBookmarkIds));
        localStorage.setItem(SRS_KEY, JSON.stringify(mqSrsMap));
        updateMedQuestStatsUI();
    }

    async function resetMedQuestProgress() {
        const ok = await window.med26Confirm(`هل تريد تصفير جميع إحصائيات وجدول المراجعة المتباعدة (SM-2) ومفضلة وأخطاء ${CFG.trackLabel}؟`, {
            title: `تصفير تقدّم ${CFG.trackLabel}`,
            confirmText: 'تصفير الكل',
            cancelText: 'تراجع',
            danger: true
        });
        if (!ok) return;
        mqMasteredIds = []; mqMistakeIds = []; mqBookmarkIds = []; mqSrsMap = {};
        mqSaveProgress();
        renderMedQuestSubjectsGrid();
        window.med26Toast(`تم تصفير إحصائيات ${CFG.trackLabel} بنجاح`, 'success');
    }

    // ================= 5. تصفية المصدر والنوع (تجميعات / تدريبات / بنوك) =================
    function mqCardTag(c) { return (c && c.tag) ? String(c.tag) : 'practice'; }
    function mqMatchesSource(c, srcFilter = mqSourceFilter) {
        if (CFG.sourceMode === 'none') return true;
        const t = mqCardTag(c);
        if (!srcFilter || srcFilter === 'all') return true;
        if (CFG.sourceMode === 'islamic2') {
            if (srcFilter === 'comp') return t === 'comp';
            if (srcFilter === 'practice') return t === 'practice';
            return t === srcFilter;
        }
        if (CFG.sourceMode === 'ai') {
            if (srcFilter === 'exams') return t === 'final' || t === 'midterm' || t === 'bb';
            if (srcFilter === 'comp_all') return t === 'final' || t === 'midterm' || t === 'bb' || t === 'bank';
            if (srcFilter === 'practice') return t === 'practice' || t === 'bank';
            if (srcFilter === 'bank') return t === 'bank';
            return t === srcFilter;
        }
        return true;
    }
    function mqApplyActiveFilters(cards) {
        return (cards || []).filter(c => mqMatchesSource(c, mqSourceFilter) && (mqKindFilter === 'all' || c.k === mqKindFilter));
    }
    function mqGetTagMeta(tag) {
        if (CFG.sourceMode === 'islamic2') {
            if (tag === 'comp') return { label: '🏆 تجميعات', cls: 'mq-src-comp' };
            return { label: '✏️ تدريبات', cls: 'mq-src-practice' };
        }
        const map = {
            final:    { label: '🏆 تجميعات • فاينال',      cls: 'mq-src-final' },
            midterm:  { label: '🔥 تجميعات • ميدتيرم',     cls: 'mq-src-midterm' },
            bb:       { label: '⚡ تجميعات • بلاكبورد',    cls: 'mq-src-bb' },
            bank:     { label: '✏️ تدريبات • بنك الشابتر', cls: 'mq-src-bank' },
            practice: { label: '✏️ تدريبات',               cls: 'mq-src-practice' }
        };
        return map[tag] || map.practice;
    }
    function setMedQuestSourceFilter(src, scrollToStage = false) {
        mqSourceFilter = src || 'all';
        document.querySelectorAll('#mq-source-filter-bar button').forEach(b => {
            b.classList.toggle('is-active', b.dataset.mqSource === mqSourceFilter);
        });
        updateMedQuestStatsUI();
        renderMedQuestSubjectsGrid();
        if (scrollToStage) document.getElementById('anki-editorial-stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function startMedQuestCompilationsDirect(mode) {
        const src = CFG.sourceMode === 'islamic2' ? 'comp' : (mode === 'comp_all' ? 'comp_all' : 'exams');
        startMedQuestSession({ source: src, ignoreKindFilter: true, ignoreSourceFilter: true });
    }
    function setMedQuestKindFilter(kind) {
        mqKindFilter = kind || 'all';
        document.querySelectorAll('#mq-kind-filter-bar button').forEach(b => {
            b.classList.toggle('is-active', b.dataset.mqKind === mqKindFilter);
        });
        renderMedQuestSubjectsGrid();
    }

    function updateMedQuestStatsUI() {
        const cards = getCardsArray();
        const setT = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
        const dueCnt = mqGetDueCount();
        setT('mq-stat-due', dueCnt);
        setT('nav-due-badge', dueCnt);
        setT('mob-due-badge', dueCnt);
        setT('mq-stat-total', cards.length);
        setT('mq-stat-mastered', mqMasteredIds.length);
        setT('mq-stat-bookmarks', mqBookmarkIds.length);
        setT('mq-stat-mistakes', mqMistakeIds.length);
        setT('nav-mistakes-badge', mqMistakeIds.length);
        setT('mob-mistakes-badge', mqMistakeIds.length);
        const dueCard = document.getElementById('mq-due-stat-card');
        if (dueCard) dueCard.classList.toggle('due-active-highlight', dueCnt > 0);
        const subjCount = new Set(cards.map(c => c.s)).size;
        setT('mq-header-sub', `SM-2 تكرار متباعد • ${cards.length} بطاقة • ${subjCount} ${CFG.unitPlural}`);
        setT('mq-hero-count-pill', `${cards.length} بطاقة • ${subjCount} ${CFG.unitPlural}`);

        if (CFG.sourceMode === 'islamic2') {
            const compCnt = cards.filter(c => mqMatchesSource(c, 'comp')).length;
            const pracCnt = cards.filter(c => mqMatchesSource(c, 'practice')).length;
            setT('mq-hero-comp-cnt', compCnt);
            setT('mq-hero-prac-cnt', pracCnt);
            setT('mq-src-cnt-all', cards.length);
            setT('mq-src-cnt-comp', compCnt);
            setT('mq-src-cnt-practice', pracCnt);
        } else if (CFG.sourceMode === 'ai') {
            const examsCnt = cards.filter(c => mqMatchesSource(c, 'exams')).length;
            const bankCnt = cards.filter(c => mqMatchesSource(c, 'bank')).length;
            const pracCnt = cards.filter(c => mqMatchesSource(c, 'practice')).length;
            setT('mq-hero-exams-cnt', examsCnt);
            setT('mq-hero-prac-cnt', pracCnt);
            setT('mq-src-cnt-all', cards.length);
            setT('mq-src-cnt-exams', examsCnt);
            setT('mq-src-cnt-practice', pracCnt);
            setT('mq-src-cnt-bank', bankCnt);
        }

        const srcScoped = cards.filter(c => mqMatchesSource(c, mqSourceFilter));
        setT('mq-cnt-all', srcScoped.length);
        ['mcq', 'tf', 'case', 'match', 'wb', 'order'].forEach(k => {
            setT(`mq-cnt-${k}`, srcScoped.filter(c => c.k === k).length);
        });
        const ctaLbl = document.getElementById('mq-primary-cta-label');
        if (ctaLbl) ctaLbl.innerText = dueCnt > 0 ? `ابدأ المستحق اليوم (${dueCnt})` : 'ابدأ مراجعة البطاقات';
    }

    function startMedQuestSmartPrimary() {
        if (mqGetDueCount() > 0) startMedQuestSession({ source: 'due' });
        else if (selectedAnkiSubject) startMedQuestSession({ subject: selectedAnkiSubject });
        else startMedQuestSession({ source: 'all' });
    }

    function setViewMode(mode) {
        const isPlayer = mode === 'player', isCustom = mode === 'custom', isScoreboard = mode === 'scoreboard';
        document.body.classList.toggle('in-anki-player-view', isPlayer);
        syncBgStagePlaybackRate(isPlayer);
        const activeSecId = isPlayer ? 'view-anki-player' : isCustom ? 'view-anki-custom' : isScoreboard ? 'view-anki-scoreboard' : 'view-anki';
        ['view-anki', 'view-anki-custom', 'view-anki-player', 'view-anki-scoreboard'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.toggle('hidden', id !== activeSecId);
            if (id === activeSecId) {
                el.classList.remove('med26-view-enter');
                void el.offsetWidth;
                el.classList.add('med26-view-enter');
            }
        });
        document.getElementById('main-header')?.classList.toggle('hidden', isPlayer);
        document.getElementById('trainer-top-progress-wrap')?.classList.toggle('hidden', !isPlayer);
        document.getElementById('mq-sticky-bar')?.classList.toggle('hidden', !isPlayer);
        document.getElementById('anki-nav-dash')?.classList.toggle('active', !isPlayer && !isCustom && !isScoreboard);
        document.getElementById('anki-nav-custom')?.classList.toggle('active', isCustom);
        document.getElementById('anki-nav-scoreboard')?.classList.toggle('active', isScoreboard);
        document.getElementById('mob-anki-dash')?.classList.toggle('active', !isPlayer && !isCustom && !isScoreboard);
        document.getElementById('mob-anki-custom')?.classList.toggle('active', isCustom);
        document.getElementById('mob-anki-scoreboard')?.classList.toggle('active', isScoreboard);
        if (!isPlayer && !isCustom && !isScoreboard) requestAnimationFrame(updateAnkiIndicatorPos);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function mqSubjectColor(sub) {
        const map = window[CFG.colorsVar] || {};
        return map[sub] || CFG.accentHex;
    }
    function getOrderedSubjects(cards) {
        const uniq = Array.from(new Set(cards.map(c => c.s)));
        if (Array.isArray(CFG.subjectOrder) && CFG.subjectOrder.length) {
            return uniq.sort((a, b) => {
                const ia = CFG.subjectOrder.indexOf(a), ib = CFG.subjectOrder.indexOf(b);
                return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
            });
        }
        return uniq;
    }

    // ================= 6. المسرح التحريري للمواد/الوحدات والمحاضرات =================
    function updateAnkiIndicatorPos() {
        const ind = document.getElementById('anki-editorial-indicator');
        const activeRow = document.querySelector('#anki-subject-rows .comp-editorial-row.is-active');
        if (!ind || !activeRow) return;
        const accent = activeRow.dataset.accent || CFG.accentHex;
        ind.style.transform = `translate3d(0, ${activeRow.offsetTop}px, 0)`;
        ind.style.height = `${activeRow.offsetHeight}px`;
        ind.style.backgroundColor = accent;
        ind.style.boxShadow = `0 0 22px ${accent}`;
    }
    function setAnkiLecSearchQuery(val) {
        selectedAnkiLecSearch = String(val || '');
        renderAnkiSubjectPreview(selectedAnkiSubject, false);
    }
    function toggleAnkiLectureAccordion(lecKey) {
        expandedAnkiLecKey = (expandedAnkiLecKey === lecKey) ? null : lecKey;
        document.querySelectorAll('#anki-lec-pathway .comp-lec-item').forEach(item => {
            item.classList.toggle('is-open', item.dataset.lecKey === expandedAnkiLecKey);
        });
    }
    function hoverAnkiSubjectRow(subName) {
        if (document.documentElement.classList.contains('is-ipad-or-touch')) return;
        if (window.matchMedia && window.matchMedia('(hover: none)').matches) return;
        if (selectedAnkiSubject === subName) return;
        clearTimeout(ankiHoverTimer);
        ankiHoverTimer = setTimeout(() => selectAnkiSubjectRow(subName), 75);
    }
    function selectAnkiSubjectRow(subName) {
        clearTimeout(ankiHoverTimer);
        const changed = selectedAnkiSubject !== subName;
        if (changed) { selectedAnkiLecSearch = ''; expandedAnkiLecKey = null; }
        selectedAnkiSubject = subName;
        document.querySelectorAll('#anki-subject-rows .comp-editorial-row').forEach(r => {
            r.classList.toggle('is-active', r.dataset.subName === subName);
        });
        updateAnkiIndicatorPos();
        renderAnkiSubjectPreview(subName, changed);
    }

    function renderAnkiSubjectPreview(subName, animatePanel = true) {
        const panel = document.getElementById('anki-preview-panel');
        const cards = getCardsArray();
        if (!panel || !cards.length) return;

        const filtered = mqApplyActiveFilters(cards);
        const subjects = getOrderedSubjects(cards).filter(s => filtered.some(c => c.s === s));
        const sub = subjects.includes(subName) ? subName : subjects[0];
        if (!sub) {
            panel.innerHTML = `<div class="m-auto text-center py-10 text-xs font-bold text-[var(--text-muted)]">لا توجد بطاقات مطابقة لهذا الفلتر حالياً.</div>`;
            return;
        }
        selectedAnkiSubject = sub;
        const subCards = filtered.filter(c => c.s === sub);
        const col = mqSubjectColor(sub);
        const masteredSet = new Set(mqMasteredIds);
        const now = Date.now();
        const subMastered = subCards.filter(c => masteredSet.has(c.id)).length;
        const subDue = subCards.filter(c => mqIsCardDue(c.id, now)).length;
        const subPct = Math.round((subMastered / Math.max(1, subCards.length)) * 100);
        const lectures = Array.from(new Set(subCards.map(c => c.l)));
        const safeSub = sub.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const searchLow = selectedAnkiLecSearch.trim().toLowerCase();
        const titleDir = CFG.defaultDir === 'ltr' ? 'ltr' : 'auto';
        const titleAlign = CFG.defaultDir === 'ltr' ? 'text-left' : 'text-right';

        const lecEntries = lectures.map((lec, idx) => {
            const lc = subCards.filter(c => c.l === lec);
            const done = lc.filter(c => masteredSet.has(c.id)).length;
            const due = lc.filter(c => mqIsCardDue(c.id, now)).length;
            const pct = Math.round((done / Math.max(1, lc.length)) * 100);
            const compCount = CFG.sourceMode === 'islamic2' ? lc.filter(c => mqCardTag(c) === 'comp').length : 0;
            return {
                idx, numStr: String(idx + 1).padStart(2, '0'), key: `${sub}::${lec}`, name: lec,
                total: lc.length, compCount, pracCount: lc.length - compCount, done, due, pct,
                isDone: lc.length > 0 && pct === 100
            };
        }).filter(en => !searchLow || en.name.toLowerCase().includes(searchLow));

        if (!expandedAnkiLecKey || !lecEntries.some(e => e.key === expandedAnkiLecKey)) {
            expandedAnkiLecKey = lecEntries.length ? lecEntries[0].key : null;
        }

        const pathwayHtml = lecEntries.length ? lecEntries.map((en, i) => {
            const safeLec = en.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const safeKey = en.key.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const isOpen = en.key === expandedAnkiLecKey;
            let extraItemCls = '', srcBadges = '';
            if (CFG.sourceMode === 'islamic2') {
                if (en.compCount) srcBadges += `<span class="mq-src-pill mq-src-comp !py-0 !px-2 !text-[9.5px]">🏆 تجميعات: ${en.compCount}</span>`;
                if (en.pracCount) srcBadges += `<span class="mq-src-pill mq-src-practice !py-0 !px-2 !text-[9.5px]">✏️ تدريبات: ${en.pracCount}</span>`;
            } else if (CFG.sourceMode === 'ai') {
                if (en.name.includes('تجميعات الاختبارات')) {
                    extraItemCls = 'is-compilation';
                    srcBadges = '<span class="mq-src-pill mq-src-final !py-0 !px-2 !text-[9.5px]">🔥 تجميعات رسمية</span>';
                } else if (en.name.includes('بنك الشابتر')) {
                    extraItemCls = 'is-bank';
                    srcBadges = '<span class="mq-src-pill mq-src-bank !py-0 !px-2 !text-[9.5px]">✏️ تدريبات • بنك الشابتر</span>';
                } else {
                    srcBadges = '<span class="mq-src-pill mq-src-practice !py-0 !px-2 !text-[9.5px]">✏️ تدريبات</span>';
                }
            }
            return `
                <div data-lec-key="${mqEscapeHtml(en.key)}" class="comp-lec-item ${isOpen ? 'is-open' : ''} ${en.isDone ? 'is-done' : ''} ${extraItemCls}" style="--lec-i:${Math.min(i, 12)}; --lec-accent:${col};">
                    <span class="comp-lec-node">${en.isDone ? '✓' : en.numStr}</span>
                    <button type="button" onclick="toggleAnkiLectureAccordion('${safeKey}')" class="comp-lec-head">
                        <div class="min-w-0 flex-1 space-y-1">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-xs sm:text-sm font-black text-[var(--text-main)] truncate ${titleAlign}" dir="${titleDir}">${mqEscapeHtml(en.name)}</span>
                                <span class="text-[10px] font-black shrink-0" style="color:${en.isDone ? '#34d399' : col}">${en.done}/${en.total} بطاقة</span>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[var(--text-muted)]">
                                ${srcBadges}
                                <span class="px-2 py-0.5 rounded-full bg-black/35 border border-${CFG.accentTw}-400/25 text-${CFG.accentTw}-200">🃏 ${en.total} بطاقة</span>
                                ${en.due ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200">⏰ مستحق: ${en.due}</span>` : ''}
                                ${en.isDone ? `<span class="text-emerald-400 font-extrabold">• ✓ متقنة</span>` : ''}
                            </div>
                            <div class="w-full h-1 bg-black/35 rounded-full overflow-hidden mt-1">
                                <div class="h-full transition-all duration-500" style="width:${en.pct}%; background:${en.isDone ? '#10b981' : col};"></div>
                            </div>
                        </div>
                        <span class="comp-lec-chevron">▾</span>
                    </button>
                    <div class="comp-lec-drawer">
                        <div class="comp-lec-drawer-inner">
                            <div class="px-3.5 pb-3 pt-1 border-t border-white/10 grid grid-cols-3 gap-2">
                                <button type="button" onclick="startMedQuestSession({subject:'${safeSub}', lecture:'${safeLec}'})" class="comp-lec-action-btn is-primary"><span>▶ ابدأ (${en.total})</span></button>
                                <button type="button" onclick="startMedQuestSession({subject:'${safeSub}', lecture:'${safeLec}', flashcard:true})" class="comp-lec-action-btn"><span>🃏 فلاش كارد</span></button>
                                <button type="button" onclick="startMedQuestSession({subject:'${safeSub}', lecture:'${safeLec}', shuffle:true})" class="comp-lec-action-btn"><span>🔀 عشوائي</span></button>
                            </div>
                        </div>
                    </div>
                </div>`;
        }).join('') : `<div class="text-xs text-[var(--text-muted)] font-bold py-8 text-center bg-black/25 rounded-2xl border border-dashed border-white/10">لا توجد عناصر مطابقة للبحث.</div>`;

        if (animatePanel) {
            panel.classList.remove('comp-panel-animate');
            void panel.offsetWidth;
            panel.classList.add('comp-panel-animate');
        }

        panel.innerHTML = `
            <div class="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                <div class="flex items-center gap-3 min-w-0">
                    <span class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style="background:${hexToRgbaGlow(col, 0.16)}; color:${col}; border:1px solid ${hexToRgbaGlow(col, 0.42)};">
                        ${getSubjectIconSvg(sub, 22)}
                    </span>
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-base sm:text-xl font-black text-white truncate" dir="${titleDir}">${mqEscapeHtml(sub)}</h3>
                            <span class="med26-luxury-badge !py-0.5 !px-2.5 !text-[10px]">${lectures.length} ${lectures.length === 1 ? CFG.lessonSingular : CFG.lessonPlural}</span>
                        </div>
                        <p class="text-[11px] text-[var(--text-muted)] font-semibold">${subCards.length} بطاقة • أتقنت ${subMastered}${subDue ? ` • ⏰ مستحق: ${subDue}` : ''}</p>
                    </div>
                </div>
                <span class="text-xs sm:text-sm font-black px-3 py-1 rounded-full bg-black/45 border border-${CFG.accentTw}-400/35" style="color:${col}">${subPct}%</span>
            </div>
            <div class="shrink-0 w-full h-1.5 bg-black/45 rounded-full overflow-hidden">
                <div class="h-full transition-all duration-500" style="width:${subPct}%; background:linear-gradient(90deg, ${col}, ${CFG.accentGradEnd});"></div>
            </div>
            <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold text-[var(--text-muted)]">📚 ${CFG.lessonListLabel} (${lecEntries.length}):</span>
                <input type="text" value="${mqEscapeHtml(selectedAnkiLecSearch)}" oninput="setAnkiLecSearchQuery(this.value)" placeholder="🔍 ابحث في ${mqEscapeHtml(sub)}..." class="w-full sm:w-56 bg-black/40 border border-white/12 rounded-full px-3 py-1 text-[11px] font-bold text-white placeholder:text-[var(--text-muted)] focus:outline-none focus:border-${CFG.accentTw}-400/70">
            </div>
            <div id="anki-lec-pathway" class="comp-lec-pathway space-y-2.5">
                <div class="comp-lec-rail"></div>
                ${pathwayHtml}
            </div>
            <div class="mt-auto shrink-0 pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button type="button" onclick="startMedQuestSession({subject:'${safeSub}'})" class="gold-btn py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black text-center">▶ كل ${CFG.unitLabel} (${subCards.length})</button>
                <button type="button" onclick="startMedQuestSession({subject:'${safeSub}', flashcard:true})" class="med26-slim-pill !rounded-xl py-2.5 px-3 text-xs sm:text-sm font-extrabold text-center">🃏 فلاش كارد ${CFG.unitLabel}</button>
                <button type="button" onclick="startMedQuestSession({subject:'${safeSub}', shuffle:true})" class="med26-slim-pill !rounded-xl py-2.5 px-3 text-xs sm:text-sm font-bold text-center">🔀 خلط عشوائي</button>
            </div>`;
    }

    function renderMedQuestSubjectsGrid() {
        const rowsWrap = document.getElementById('anki-subject-rows');
        const counterEl = document.getElementById('anki-subjects-counter');
        const stageEl = document.getElementById('anki-editorial-stage');
        const emptyBox = document.getElementById('anki-error-box');
        const cards = getCardsArray();
        if (!rowsWrap) return;
        if (!cards.length) {
            if (counterEl) counterEl.innerText = `0 ${CFG.unitPlural}`;
            if (stageEl) stageEl.classList.add('hidden');
            if (emptyBox) {
                emptyBox.classList.remove('hidden');
                emptyBox.innerHTML = `<div class="med26-obsidian-card rounded-3xl p-8 sm:p-12 text-center space-y-4">
                    <img data-logo src="${CFG.logoSrc}" onerror="this.onerror=null;this.src='logo.png';" alt="MED26" class="h-16 sm:h-20 mx-auto object-contain">
                    <div class="med26-luxury-badge mx-auto"><span>✦</span><span>${mqEscapeHtml(CFG.trackLabel)} • MED26</span></div>
                    <h3 class="text-xl sm:text-2xl font-black text-white">${mqEscapeHtml(CFG.emptyTitle)}</h3>
                    <p class="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl mx-auto font-bold leading-relaxed">${mqEscapeHtml(CFG.emptySub)}</p>
                </div>`;
            }
            return;
        }
        if (stageEl) stageEl.classList.remove('hidden');
        if (emptyBox) emptyBox.classList.add('hidden');

        const filtered = mqApplyActiveFilters(cards);
        const subjects = getOrderedSubjects(cards).filter(s => filtered.some(c => c.s === s));
        const masteredSet = new Set(mqMasteredIds);
        const now = Date.now();
        const titleDir = CFG.defaultDir === 'ltr' ? 'ltr' : 'auto';

        if (counterEl) counterEl.innerText = `${subjects.length} ${CFG.unitPlural}`;
        if (!selectedAnkiSubject || !subjects.includes(selectedAnkiSubject)) selectedAnkiSubject = subjects[0] || null;

        rowsWrap.innerHTML = subjects.map((sub, idx) => {
            const subAll = filtered.filter(c => c.s === sub);
            const col = mqSubjectColor(sub);
            const subMastered = subAll.filter(c => masteredSet.has(c.id)).length;
            const subDue = subAll.filter(c => mqIsCardDue(c.id, now)).length;
            const lectures = Array.from(new Set(subAll.map(c => c.l)));
            const isAct = sub === selectedAnkiSubject;
            const safeSub = sub.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const numStr = String(idx + 1).padStart(2, '0');
            return `
                <button type="button" data-sub-name="${mqEscapeHtml(sub)}" data-accent="${col}"
                    onmouseenter="hoverAnkiSubjectRow('${safeSub}')"
                    onclick="selectAnkiSubjectRow('${safeSub}')"
                    class="comp-editorial-row ${isAct ? 'is-active' : ''}"
                    style="--row-accent:${col}; --row-i:${idx};">
                    <div class="flex items-start gap-3.5 min-w-0 flex-1">
                        <span class="comp-row-num pt-1.5">${numStr}</span>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-2.5 flex-wrap">
                                <span class="comp-row-title" dir="${titleDir}">${mqEscapeHtml(sub)}</span>
                                <span class="comp-row-pill">${lectures.length} ${lectures.length === 1 ? CFG.lessonSingular : CFG.lessonPlural}</span>
                            </div>
                            <div class="text-[11.5px] text-[var(--text-muted)] font-bold mt-1 flex flex-wrap items-center gap-2">
                                <span>${subMastered}/${subAll.length} بطاقة</span>
                                ${subDue ? `<span class="opacity-40">•</span><span class="text-${CFG.accentTw}-300">⏰ مستحق ${subDue}</span>` : ''}
                            </div>
                        </div>
                    </div>
                    <span class="comp-row-arrow">⬅</span>
                </button>`;
        }).join('');

        requestAnimationFrame(updateAnkiIndicatorPos);
        renderAnkiSubjectPreview(selectedAnkiSubject, false);
    }

    // ================= 7. منشئ الجلسة المخصصة (Custom Deck Builder) =================
    function openCustomDeckBuilder() { renderCustomDeckLectures(); setViewMode('custom'); updateCustomDeckCount(); }
    function closeCustomDeckBuilder() { setViewMode('dashboard'); updateMedQuestStatsUI(); renderMedQuestSubjectsGrid(); }

    function renderCustomDeckLectures() {
        const con = document.getElementById('mq-custom-lectures-container');
        const cards = getCardsArray();
        if (!con || !cards.length) return;
        const subjects = getOrderedSubjects(cards);
        const now = Date.now();
        const itemDir = CFG.defaultDir === 'ltr' ? 'ltr' : 'auto';
        const itemAlign = CFG.defaultDir === 'ltr' ? 'text-left' : 'text-right';

        con.innerHTML = subjects.map((sub, sIdx) => {
            const subCards = cards.filter(c => c.s === sub);
            const col = mqSubjectColor(sub);
            const lectures = Array.from(new Set(subCards.map(c => c.l)));
            const lecItems = lectures.map((lec, lIdx) => {
                const lc = subCards.filter(c => c.l === lec);
                const due = lc.filter(c => mqIsCardDue(c.id, now)).length;
                const key = `${sub}|||${lec}`;
                return `<label class="med26-custom-lab-row text-[11px] text-[var(--text-main)]">
                    <span class="flex items-center gap-2 min-w-0">
                        <input type="checkbox" class="mq-cd-lec-cb w-3.5 h-3.5 shrink-0" data-sub-idx="${sIdx}" value="${mqEscapeHtml(key)}" onchange="syncSubCheckbox(${sIdx});updateCustomDeckCount();">
                        <span class="font-bold truncate ${itemAlign}" dir="${itemDir}">${String(lIdx + 1).padStart(2, '0')}. ${mqEscapeHtml(lec)}</span>
                    </span>
                    <span class="text-[10px] font-bold text-[var(--text-muted)] shrink-0">${lc.length}${due ? ` • ⏰${due}` : ''}</span>
                </label>`;
            }).join('');

            return `<div class="med26-custom-subcard flex flex-col gap-2" style="border-top: 2px solid ${col};">
                <label class="flex items-center justify-between gap-2 cursor-pointer pb-2 border-b border-white/10">
                    <span class="flex items-center gap-2 font-black text-xs sm:text-sm min-w-0" style="color:${col};" dir="${CFG.defaultDir === 'ltr' ? 'ltr' : 'rtl'}">
                        <input type="checkbox" class="mq-cd-sub-cb med26-cl-cb shrink-0" data-sub-idx="${sIdx}" onchange="toggleCustomSubject(${sIdx}, this.checked)">
                        <span class="w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0" style="background:${hexToRgbaGlow(col, 0.16)}; border:1px solid ${hexToRgbaGlow(col, 0.36)};">${getSubjectIconSvg(sub, 14)}</span>
                        <span class="truncate">${mqEscapeHtml(sub)}</span>
                    </span>
                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-black/40 border border-white/10 text-[var(--text-muted)] shrink-0">${subCards.length} بطاقة</span>
                </label>
                <div class="space-y-1">${lecItems}</div>
            </div>`;
        }).join('');
    }
    function toggleCustomSubject(sIdx, checked) {
        document.querySelectorAll(`.mq-cd-lec-cb[data-sub-idx="${sIdx}"]`).forEach(cb => { cb.checked = checked; });
        updateCustomDeckCount();
    }
    function syncSubCheckbox(sIdx) {
        const lecs = Array.from(document.querySelectorAll(`.mq-cd-lec-cb[data-sub-idx="${sIdx}"]`));
        const subCb = document.querySelector(`.mq-cd-sub-cb[data-sub-idx="${sIdx}"]`);
        if (subCb && lecs.length) subCb.checked = lecs.every(cb => cb.checked);
    }
    function mqCustomSelectAll(checked) {
        document.querySelectorAll('.mq-cd-sub-cb, .mq-cd-lec-cb').forEach(cb => { cb.checked = checked; });
        updateCustomDeckCount();
    }
    function getCustomDeckMatchingCards() {
        const allCards = getCardsArray();
        const selectedLecKeys = new Set(Array.from(document.querySelectorAll('.mq-cd-lec-cb:checked')).map(cb => cb.value));
        if (!selectedLecKeys.size) return { cards: [], lecCount: 0 };
        const selectedKinds = new Set(Array.from(document.querySelectorAll('#mq-custom-kinds input:checked')).map(cb => cb.value));
        const status = document.getElementById('mq-custom-status')?.value || 'all';
        const customSrc = document.getElementById('mq-custom-source')?.value || 'all';
        const mSet = new Set(mqMistakeIds), bSet = new Set(mqBookmarkIds), now = Date.now();
        const list = allCards.filter(c => {
            if (!selectedLecKeys.has(`${c.s}|||${c.l}`)) return false;
            if (selectedKinds.size && !selectedKinds.has(c.k)) return false;
            if (!mqMatchesSource(c, customSrc)) return false;
            if (status === 'due') return mqIsCardDue(c.id, now);
            if (status === 'new') return !mqSrsMap[c.id];
            if (status === 'mistakes') return mSet.has(c.id);
            if (status === 'bookmarks') return bSet.has(c.id);
            return true;
        });
        return { cards: list, lecCount: selectedLecKeys.size };
    }
    function updateCustomDeckCount() {
        const { cards, lecCount } = getCustomDeckMatchingCards();
        const limit = parseInt(document.getElementById('mq-custom-limit')?.value || '9999', 10);
        const cEl = document.getElementById('mq-custom-count'), lEl = document.getElementById('mq-custom-lec-count');
        if (lEl) lEl.innerText = lecCount;
        if (cEl) cEl.innerText = Math.min(cards.length, limit);
    }
    function launchMedQuestCustomDeck() {
        const { cards, lecCount } = getCustomDeckMatchingCards();
        if (!lecCount) { window.med26Toast('اختر درساً أو محاضرة واحدة على الأقل لتكوين جلستك المخصصة.'); return; }
        if (!cards.length) { window.med26Toast('لا توجد بطاقات مطابقة للفلاتر المختارة.'); return; }
        let list = [...cards];
        if (document.getElementById('mq-custom-shuffle')?.checked) list.sort(() => Math.random() - 0.5);
        list = list.slice(0, parseInt(document.getElementById('mq-custom-limit')?.value || '9999', 10));
        mqFlashcardMode = !!document.getElementById('mq-custom-flashcard')?.checked;
        mqCurrentList = list; mqCurrentIndex = 0; mqSessionResults = {};
        document.getElementById('mq-player-title').innerText = `🧩 جلسة مخصصة (${lecCount} ${CFG.lessonPlural} • ${list.length} بطاقة)`;
        updateMedQuestFlashcardBtnUI();
        document.getElementById('mq-session-summary').classList.add('hidden');
        document.getElementById('mq-card').classList.remove('hidden');
        playSoftChime([392.0, 523.25], 0.036, 0.11, 0.42);
        setViewMode('player');
        renderMedQuestCard();
    }

    // ================= 8. جلسات المراجعة والمتصدرين الموحّد =================
    function launchMedQuestSearch() {
        const q = (document.getElementById('mq-search-input')?.value || '').trim();
        if (!q) { window.med26Toast(`اكتب كلمة للبحث داخل ${CFG.trackLabel}.`); return; }
        startMedQuestSession({ search: q });
    }

    function startMedQuestSession(opts = {}) {
        const allCards = getCardsArray();
        if (!allCards.length) { window.med26Toast('لم يتم تحميل البطاقات بعد.'); return; }
        let list = [...allCards];
        const now = Date.now();

        if (opts.source === 'due') {
            list = list.filter(c => mqIsCardDue(c.id, now)).sort((a, b) => (mqSrsMap[a.id]?.dueDate || 0) - (mqSrsMap[b.id]?.dueDate || 0));
            if (!list.length) { window.med26Toast('🎉 لا توجد بطاقات مستحقة للمراجعة اليوم! ابدأ بأي درس ليبدأ جدول SM-2 في العمل.'); return; }
        } else if (opts.source === 'mistakes') {
            const mSet = new Set(mqMistakeIds);
            list = list.filter(c => mSet.has(c.id));
            if (!list.length) { window.med26Toast(`🎉 لا توجد أخطاء مسجلة في ${CFG.trackLabel} حالياً — أحسنت!`); return; }
        } else if (opts.source === 'bookmarks') {
            const bSet = new Set(mqBookmarkIds);
            list = list.filter(c => bSet.has(c.id));
            if (!list.length) { window.med26Toast(`⭐ قائمة مفضلة ${CFG.trackLabel} فارغة حالياً.`); return; }
        } else if (opts.source === 'comp' || opts.source === 'exams' || opts.source === 'comp_all') {
            list = list.filter(c => mqMatchesSource(c, opts.source));
            if (!list.length) { window.med26Toast('لا توجد تجميعات حالياً.'); return; }
        } else {
            if (mqSourceFilter !== 'all' && !opts.ignoreSourceFilter) list = list.filter(c => mqMatchesSource(c, mqSourceFilter));
            if (mqKindFilter !== 'all' && !opts.ignoreKindFilter) list = list.filter(c => c.k === mqKindFilter);
            if (opts.subject) list = list.filter(c => c.s === opts.subject);
            if (opts.lecture) list = list.filter(c => c.l === opts.lecture);
            if (opts.search) {
                const kw = opts.search.toLowerCase();
                list = list.filter(c =>
                    (c.q || '').toLowerCase().includes(kw) || (c.w || '').toLowerCase().includes(kw) ||
                    (c.l || '').toLowerCase().includes(kw) || (c.o || []).some(o => o.toLowerCase().includes(kw)) ||
                    (c.p || []).some(pr => pr[0].toLowerCase().includes(kw) || pr[1].toLowerCase().includes(kw)) ||
                    (c.wb || []).some(t => t.toLowerCase().includes(kw)) ||
                    (c.st || []).some(st => st.toLowerCase().includes(kw))
                );
            }
        }
        if (!list.length) { window.med26Toast('لا توجد بطاقات مطابقة لاختيارك حالياً.'); return; }
        if (opts.shuffle || document.getElementById('mq-opt-shuffle')?.checked) list = [...list].sort(() => Math.random() - 0.5);
        mqFlashcardMode = !!(opts.flashcard || document.getElementById('mq-opt-flashcard')?.checked);
        mqCurrentList = list; mqCurrentIndex = 0; mqSessionResults = {};

        const titleEl = document.getElementById('mq-player-title');
        if (titleEl) {
            titleEl.innerText = opts.title || (
                (opts.source === 'comp' || opts.source === 'exams' || opts.source === 'comp_all') ? `🔥 تجميعات ${CFG.trackLabel} (${list.length} سؤال)`
                : opts.source === 'due' ? `⏰ مستحق للمراجعة اليوم (${list.length})`
                : opts.lecture ? `${opts.subject} • ${opts.lecture}`
                : opts.subject ? `🃏 ${opts.subject} (${list.length} بطاقة)`
                : opts.source === 'mistakes' ? `🎯 مراجعة أخطاء ${CFG.trackLabel} (${list.length})`
                : opts.source === 'bookmarks' ? `⭐ مفضلة ${CFG.trackLabel} (${list.length})`
                : opts.search ? `🔍 نتائج بحث: ${opts.search} (${list.length})`
                : `🃏 جميع بطاقات ${CFG.trackLabel} (${list.length})`
            );
        }
        updateMedQuestFlashcardBtnUI();
        document.getElementById('mq-session-summary').classList.add('hidden');
        document.getElementById('mq-card').classList.remove('hidden');
        playSoftChime([392.0, 523.25], 0.036, 0.11, 0.42);
        setViewMode('player');
        renderMedQuestCard();
    }

    function exitMedQuestPlayer() {
        if (mqPendingSbSyncCount > 0) syncAnkiProgressToScoreboard(true);
        setViewMode('dashboard');
        updateMedQuestStatsUI();
        renderMedQuestSubjectsGrid();
    }
    function updateMedQuestFlashcardBtnUI() {
        const btn = document.getElementById('mq-flashcard-toggle-btn'), lbl = document.getElementById('mq-fc-btn-label');
        if (btn) btn.classList.toggle('active', mqFlashcardMode);
        if (lbl) lbl.innerText = mqFlashcardMode ? 'فلاش كارد ✓' : 'فلاش كارد';
    }
    function toggleMedQuestFlashcardMode() {
        lockScrollDuringAnswerUpdate(() => { mqFlashcardMode = !mqFlashcardMode; updateMedQuestFlashcardBtnUI(); renderMedQuestCard(); });
    }
    function mqUpdateNavMap() {
        const bar = document.getElementById('mq-nav-bar');
        if (!bar) return;
        bar.innerHTML = mqCurrentList.map((c, idx) => {
            const r = mqSessionResults[c.id];
            return `<button type="button" onclick="mqJumpTo(${idx})" class="st-nav-box ${r ? (r.correct ? 'nav-correct' : 'nav-wrong') : ''} ${idx === mqCurrentIndex ? 'nav-current' : ''}">${idx + 1}</button>`;
        }).join('');
        const currBtn = bar.querySelector('.nav-current');
        if (currBtn) bar.scrollLeft = Math.max(0, currBtn.offsetLeft - (bar.clientWidth / 2) + (currBtn.offsetWidth / 2));
        const prog = document.getElementById('trainer-top-progress-bar');
        if (prog && mqCurrentList.length) prog.style.width = `${Math.min(100, Math.round(((mqCurrentIndex + 1) / mqCurrentList.length) * 100))}%`;
    }
    function mqUpdateBookmarkUI(id, animate = false) {
        const fav = mqBookmarkIds.includes(id);
        const ic1 = document.getElementById('mq-bookmark-icon'), b1 = document.getElementById('mq-bookmark-btn');
        const ic2 = document.getElementById('mq-sticky-fav-icon'), b2 = document.getElementById('mq-sticky-fav-btn');
        if (ic1) ic1.innerText = fav ? '⭐' : '☆';
        if (b1) {
            b1.classList.toggle('active', fav);
            b1.classList.toggle('is-bookmarked', fav);
            const lbl = b1.querySelector('span:last-child');
            if (lbl && lbl !== ic1) lbl.innerText = fav ? 'في المفضلة' : 'المفضلة';
            if (animate) { b1.classList.remove('fav-pop'); void b1.offsetWidth; b1.classList.add('fav-pop'); }
        }
        if (ic2) ic2.innerText = fav ? '⭐' : '☆';
        if (b2) {
            b2.classList.toggle('active', fav);
            b2.classList.toggle('is-bookmarked', fav);
            if (animate) { b2.classList.remove('fav-pop'); void b2.offsetWidth; b2.classList.add('fav-pop'); }
        }
    }
    function mqToggleBookmarkCurrent() {
        const c = mqCurrentList[mqCurrentIndex]; if (!c) return;
        const willBeFav = !mqBookmarkIds.includes(c.id);
        mqBookmarkIds = willBeFav ? [...mqBookmarkIds, c.id] : mqBookmarkIds.filter(x => x !== c.id);
        mqSaveProgress();
        mqUpdateBookmarkUI(c.id, true);
        if (typeof playSoftChime === 'function') {
            playSoftChime(willBeFav ? [587.33, 880] : [440, 349.23], 0.032, 0.06, 0.22);
        }
        if (typeof window.med26Toast === 'function') {
            window.med26Toast(willBeFav ? '⭐ تم حفظ البطاقة في المفضلة' : 'تمت إزالة البطاقة من المفضلة', willBeFav ? 'success' : 'info', 1800);
        }
    }
    function mqReportCurrentCard() {
        const c = mqCurrentList[mqCurrentIndex];
        if (!c || typeof window.openMed26SmartReportModal !== 'function') return;
        window.openMed26SmartReportModal({
            track: CFG.track,
            trackLabel: CFG.trackLabel,
            subject: c.s || '',
            lab: c.l || '',
            qId: c.id,
            qSnippet: c.q || ''
        });
    }

    // Scoreboard unified sync
    let mqCurrentStreak = parseInt(localStorage.getItem('med26_live_streak') || '0', 10) || 0, mqPendingSbSyncCount = 0;
    function isLeaderboardHidden() { return localStorage.getItem('med26_lb_hidden') === '1'; }
    let pageSbPlayers = [], pageSbFetching = false, pageSbLastFetch = 0;
    function getPageSolvedCount() {
        const saved = parseInt(localStorage.getItem('med26_total_solved_count') || '0', 10);
        const lenOf = (k) => { try { const a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a.length : 0; } catch (e) { return 0; } };
        const totalAll = lenOf('med26_f2_mastered') + lenOf('med26_mq_mastered') + lenOf('med26_isl2_mastered') + lenOf('med26_ai_mastered');
        const actual = Math.max(saved, totalAll);
        if (actual !== saved) localStorage.setItem('med26_total_solved_count', String(actual));
        return actual;
    }
    function getPageBestStreak() {
        return Math.max(
            parseInt(localStorage.getItem('med26_best_streak') || '0', 10),
            parseInt(localStorage.getItem('med26_theory_best_streak') || '0', 10),
            parseInt(localStorage.getItem('med26_mq_best_streak') || '0', 10),
            parseInt(localStorage.getItem('med26_isl2_best_streak') || '0', 10),
            parseInt(localStorage.getItem('med26_ai_best_streak') || '0', 10),
            mqCurrentStreak
        );
    }
    function updateUnifiedLocalScoreboardCache(mySolved, myBestStreak) {
        const rawUser = (localStorage.getItem('med26_username') || '').trim();
        if (!rawUser || rawUser === 'طالب MED26') return;
        const lowName = rawUser.toLowerCase();
        const fbKey = (localStorage.getItem(PAGE_SB_CFG.fbKeyStore) || '').trim();
        let list = [];
        try {
            const c = JSON.parse(localStorage.getItem(PAGE_SB_CFG.cacheKey) || '[]');
            if (Array.isArray(c)) list = c;
        } catch (e) {}
        const idx = list.findIndex(p => p && ((fbKey && p._key === fbKey) || String(p.name || '').trim().toLowerCase() === lowName));
        if (idx !== -1) {
            list[idx].solved = Math.max(Number(list[idx].solved) || 0, mySolved);
            list[idx].bestStreak = Math.max(Number(list[idx].bestStreak) || 0, myBestStreak);
            list[idx].name = rawUser;
            list[idx].updatedAt = Date.now();
        } else if (mySolved > 0 || myBestStreak > 0) {
            list.push({ _key: fbKey || lowName, name: rawUser, solved: mySolved, bestStreak: myBestStreak, updatedAt: Date.now() });
        }
        pageSbPlayers = list;
        localStorage.setItem(PAGE_SB_CFG.cacheKey, JSON.stringify(list));
        localStorage.setItem('med26_sb_dirty', '1');
    }
    let _mqSbDebounceTimer = null;
    function scheduleUnifiedScoreboardSync() {
        clearTimeout(_mqSbDebounceTimer);
        _mqSbDebounceTimer = setTimeout(() => { syncAnkiProgressToScoreboard(true); }, 1200);
    }
    function buildSafeAnkiSbKey(userName) {
        let tok = localStorage.getItem('med26_device_token');
        if (!tok) { tok = String(Math.floor(1000 + Math.random() * 9000)); localStorage.setItem('med26_device_token', tok); }
        let safeName = String(userName || 'student').replace(/[.#$\[\]\/\s]+/g, '_').replace(/^_+/, '').slice(0, 32);
        if (!safeName) safeName = 'student';
        return `${safeName}_${tok}`;
    }
    function flushUnifiedScoreboardOnLeave() {
        if (isLeaderboardHidden() || (mqPendingSbSyncCount <= 0 && localStorage.getItem('med26_sb_dirty') !== '1')) return;
        const rawUser = (localStorage.getItem('med26_username') || '').trim().slice(0, 60);
        const fbKey = (localStorage.getItem(PAGE_SB_CFG.fbKeyStore) || '').trim();
        if (!rawUser || rawUser === 'طالب MED26' || !fbKey || fbKey.startsWith('_')) return;
        const mySolved = Math.max(0, Math.min(50000, Math.floor(getPageSolvedCount() || 0)));
        const myBestStreak = Math.max(0, Math.min(5000, Math.floor(getPageBestStreak() || 0)));
        if (mySolved <= 0 && myBestStreak <= 0) return;
        const payload = { name: rawUser, solved: mySolved, bestStreak: myBestStreak, hidden: false, updatedAt: Date.now() };
        try {
            fetch(`${FB_URL}/${PAGE_SB_CFG.fbNode}/${encodeURIComponent(fbKey)}.json`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                keepalive: true
            });
            localStorage.removeItem('med26_sb_dirty');
            mqPendingSbSyncCount = 0;
        } catch (e) {}
    }
    window.addEventListener('pagehide', flushUnifiedScoreboardOnLeave);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushUnifiedScoreboardOnLeave();
    });
    async function fetchPageScoreboardPlayers(forceFetch = false) {
        const CACHE_TTL_MS = 45000;
        if (!pageSbPlayers.length) {
            try { const cached = JSON.parse(localStorage.getItem(PAGE_SB_CFG.cacheKey) || 'null'); if (Array.isArray(cached) && cached.length) pageSbPlayers = cached; } catch (e) {}
        }
        const lastTs = Math.max(pageSbLastFetch, parseInt(localStorage.getItem(PAGE_SB_CFG.cacheTsKey) || '0', 10));
        if (!forceFetch && pageSbPlayers.length && (Date.now() - lastTs < CACHE_TTL_MS)) return pageSbPlayers;
        if (pageSbFetching) return pageSbPlayers;
        pageSbFetching = true;
        try {
            const res = await fetch(`${FB_URL}/${PAGE_SB_CFG.fbNode}.json?t=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) {
                pageSbLastFetch = Date.now();
                const allObj = (await res.json()) || {};
                pageSbPlayers = Object.entries(allObj)
                    .filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object' && v.name)
                    .map(([k, v]) => ({ _key: k, name: String(v.name), solved: Number(v.solved) || 0, bestStreak: Number(v.bestStreak) || 0, hidden: !!v.hidden }));
                localStorage.setItem(PAGE_SB_CFG.cacheKey, JSON.stringify(pageSbPlayers));
                localStorage.setItem(PAGE_SB_CFG.cacheTsKey, String(Date.now()));
            }
        } catch (e) {}
        finally { pageSbFetching = false; }
        return pageSbPlayers;
    }
    async function syncAnkiProgressToScoreboard(forcePush = false) {
        if (isLeaderboardHidden()) return;
        if (!forcePush && mqPendingSbSyncCount < 5) return;
        const rawUser = (localStorage.getItem('med26_username') || '').trim().slice(0, 60);
        if (!rawUser || rawUser === 'طالب MED26') return;
        mqPendingSbSyncCount = 0;
        try {
            let mySolved = getPageSolvedCount(), myBestStreak = getPageBestStreak();
            if (mySolved <= 0 && myBestStreak <= 0) return;
            let fbKey = (localStorage.getItem(PAGE_SB_CFG.fbKeyStore) || '').trim();
            if (fbKey.startsWith('_')) fbKey = '';
            let existingRec = null;
            const lowName = rawUser.toLowerCase();
            if (!fbKey) {
                const res = await fetch(`${FB_URL}/${PAGE_SB_CFG.fbNode}.json?t=${Date.now()}`, { cache: 'no-store' });
                if (res.ok) {
                    const allObj = (await res.json()) || {};
                    const match = Object.entries(allObj).find(([k, v]) => !k.startsWith('_') && v && String(v.name || '').trim().toLowerCase() === lowName);
                    if (match) {
                        fbKey = match[0];
                        existingRec = match[1];
                        mySolved = Math.max(mySolved, Number(existingRec.solved) || 0);
                        myBestStreak = Math.max(myBestStreak, Number(existingRec.bestStreak) || 0);
                    }
                }
                if (!fbKey || fbKey.startsWith('_')) fbKey = buildSafeAnkiSbKey(rawUser);
                localStorage.setItem(PAGE_SB_CFG.fbKeyStore, fbKey);
            } else {
                try {
                    const rMe = await fetch(`${FB_URL}/${PAGE_SB_CFG.fbNode}/${encodeURIComponent(fbKey)}.json?t=${Date.now()}`, { cache: 'no-store' });
                    if (rMe.ok) {
                        const cur = await rMe.json();
                        if (cur && typeof cur === 'object') {
                            existingRec = cur;
                            mySolved = Math.max(mySolved, Number(cur.solved) || 0);
                            myBestStreak = Math.max(myBestStreak, Number(cur.bestStreak) || 0);
                        }
                    }
                } catch (e) {}
            }
            mySolved = Math.max(0, Math.min(50000, Math.floor(mySolved || 0)));
            myBestStreak = Math.max(0, Math.min(5000, Math.floor(myBestStreak || 0)));
            localStorage.setItem(PAGE_SB_CFG.solvedKey, String(mySolved));
            localStorage.setItem(PAGE_SB_CFG.streakKey, String(myBestStreak));
            let tok = localStorage.getItem('med26_device_token');
            if (!tok) { tok = String(Math.floor(1000 + Math.random() * 9000)); localStorage.setItem('med26_device_token', tok); }
            const payload = { name: rawUser, solved: mySolved, bestStreak: myBestStreak, hidden: false, updatedAt: Date.now() };
            if (!existingRec || !existingRec.token) payload.token = tok;
            let putRes = await fetch(`${FB_URL}/${PAGE_SB_CFG.fbNode}/${encodeURIComponent(fbKey)}.json`, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            if (!putRes || !putRes.ok) {
                const fallbackKey = buildSafeAnkiSbKey(rawUser);
                if (fallbackKey !== fbKey) {
                    fbKey = fallbackKey;
                    localStorage.setItem(PAGE_SB_CFG.fbKeyStore, fbKey);
                    payload.token = tok;
                    putRes = await fetch(`${FB_URL}/${PAGE_SB_CFG.fbNode}/${encodeURIComponent(fbKey)}.json`, {
                        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
                    });
                }
            }
            if (putRes && putRes.ok) localStorage.removeItem('med26_sb_dirty');
            if (!pageSbPlayers.length) {
                try { const cached = JSON.parse(localStorage.getItem(PAGE_SB_CFG.cacheKey) || 'null'); if (Array.isArray(cached) && cached.length) pageSbPlayers = cached; } catch (e) {}
            }
            const idx = pageSbPlayers.findIndex(p => p && (p._key === fbKey || String(p.name || '').trim().toLowerCase() === lowName));
            const localItem = { _key: fbKey, name: rawUser, solved: mySolved, bestStreak: myBestStreak, hidden: false, updatedAt: payload.updatedAt };
            if (idx !== -1) pageSbPlayers[idx] = localItem;
            else pageSbPlayers.push(localItem);
            localStorage.setItem(PAGE_SB_CFG.cacheKey, JSON.stringify(pageSbPlayers));
        } catch (e) {}
    }
    function updateAnkiPrivacyBtnUI() {
        const hidden = isLeaderboardHidden();
        const btn = document.getElementById('anki-sb-privacy-toggle-btn');
        if (btn) {
            btn.innerText = hidden ? '🙈 ظهوري: مخفي' : '👁️ ظهوري: مفعّل';
            btn.style.borderColor = hidden ? 'rgba(244, 63, 94, 0.55)' : 'rgba(16, 185, 129, 0.50)';
            btn.style.color = hidden ? '#fda4af' : '#6ee7b7';
        }
    }
    async function toggleAnkiLeaderboardPrivacy() {
        const nextHidden = !isLeaderboardHidden();
        if (nextHidden) localStorage.setItem('med26_lb_hidden', '1');
        else localStorage.removeItem('med26_lb_hidden');
        updateAnkiPrivacyBtnUI();
        const rawUser = (localStorage.getItem('med26_username') || '').trim();
        const lowName = rawUser.toLowerCase();
        const fbKey = (localStorage.getItem(PAGE_SB_CFG.fbKeyStore) || '').trim();
        const idx = pageSbPlayers.findIndex(p => p && ((fbKey && p._key === fbKey) || (lowName && String(p.name || '').trim().toLowerCase() === lowName)));
        if (idx !== -1) {
            pageSbPlayers[idx].hidden = nextHidden;
            localStorage.setItem(PAGE_SB_CFG.cacheKey, JSON.stringify(pageSbPlayers));
        }
        if (rawUser && rawUser !== 'طالب MED26') {
            const keyToUse = (fbKey && !fbKey.startsWith('_')) ? fbKey : buildSafeAnkiSbKey(rawUser);
            localStorage.setItem(PAGE_SB_CFG.fbKeyStore, keyToUse);
            try {
                await fetch(`${FB_URL}/${PAGE_SB_CFG.fbNode}/${encodeURIComponent(keyToUse)}.json`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: rawUser.slice(0, 60), hidden: nextHidden, updatedAt: Date.now() })
                });
            } catch (e) {}
            if (!nextHidden) await syncAnkiProgressToScoreboard(true);
        }
        buildAnkiScoreboardHTML();
    }
    function buildAnkiScoreboardHTML() {
        updateAnkiPrivacyBtnUI();
        const amHidden = isLeaderboardHidden();
        const user = (localStorage.getItem('med26_username') || '').trim() || 'طالب MED26';
        const uLow = user.toLowerCase();
        const uEl = document.getElementById('anki-sb-current-user'), con = document.getElementById('anki-scoreboard-lists'), stripEl = document.getElementById('anki-sb-my-summary');
        if (uEl) uEl.innerText = user;
        if (!con) return;
        const mySolved = getPageSolvedCount(), myBestS = getPageBestStreak();
        const dedupMap = new Map();
        (Array.isArray(pageSbPlayers) ? pageSbPlayers : []).forEach(p => {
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
        const buildUnifiedBoard = (field, myVal) => {
            const out = allPlayers
                .map(p => {
                    const isMe = !amHidden && p.name.toLowerCase() === uLow;
                    const val = isMe ? Math.max(Number(p[field]) || 0, myVal) : (Number(p[field]) || 0);
                    return { name: p.name, val, me: isMe };
                })
                .filter(i => i.val > 0);
            if (!amHidden && myVal > 0 && !out.some(i => i.me)) out.push({ name: user, val: myVal, me: true });
            out.sort((a, z) => z.val - a.val);
            return out;
        };
        const rankList = buildUnifiedBoard('solved', mySolved);
        const myRankIdx = rankList.findIndex(i => i.me);
        const displayMySolved = myRankIdx !== -1 ? Math.max(mySolved, rankList[myRankIdx].val) : mySolved;
        const streakRankList = buildUnifiedBoard('bestStreak', myBestS);
        const myStreakItem = streakRankList.find(i => i.me);
        const displayMyBestS = myStreakItem ? Math.max(myBestS, myStreakItem.val) : myBestS;
        if (stripEl) {
            stripEl.innerHTML = amHidden
                ? `<div class="col-span-full rounded-2xl bg-rose-500/10 border border-rose-400/35 px-4 py-3 text-xs sm:text-sm font-bold text-rose-200 flex flex-wrap items-center justify-between gap-2"><span>🙈 اسمك وتقدمك مخفيّان حالياً عن قائمة المتصدرين (لن تُحتسب أسئلة جديدة أو ستريك جديد حتى تعيد التفعيل).</span><button type="button" onclick="toggleAnkiLeaderboardPrivacy()" class="med26-slim-pill px-3 py-1 text-xs font-black text-emerald-300 border-emerald-400/40">👁️ إعادة التفعيل الآن</button></div>`
                : `<div class="med26-sb-my-tile"><div class="text-lg sm:text-2xl font-black text-[var(--gold-bright)]" dir="ltr">${myRankIdx !== -1 ? `#${myRankIdx + 1}` : '—'}</div><div class="text-[10.5px] text-[var(--text-muted)] font-extrabold mt-0.5">🏆 ترتيبك الموحّد</div></div>
                   <div class="med26-sb-my-tile"><div class="text-lg sm:text-2xl font-black text-white" dir="ltr">${displayMySolved}</div><div class="text-[10.5px] text-[var(--text-muted)] font-extrabold mt-0.5">✅ مجموع أسئلتك</div></div>
                   <div class="med26-sb-my-tile"><div class="text-lg sm:text-2xl font-black text-[var(--gold-bright)]" dir="ltr">🔥 ${displayMyBestS}</div><div class="text-[10.5px] text-[var(--text-muted)] font-extrabold mt-0.5">⚡ أعلى سلسلة</div></div>`;
        }
        const boards = [
            { title: PAGE_SB_CFG.solvedTitle, unit: 'سؤال', f: 'solved', my: displayMySolved },
            { title: '🔥 أعلى 15 في الـ Streak', unit: 'متتالية', f: 'bestStreak', my: displayMyBestS }
        ];
        con.innerHTML = boards.map(b => {
            const list = buildUnifiedBoard(b.f, b.my).slice(0, 15);
            if (!list.length) return `<div class="med26-sb-board-col"><h3 class="text-sm sm:text-base font-black text-[var(--gold-bright)] border-b border-white/10 pb-2.5">${b.title}</h3><div class="text-center py-6 text-xs text-[var(--text-muted)] font-bold">لا توجد نتائج مسجلة بعد — كن أول المتصدرين! 🚀</div></div>`;
            const top3 = list.slice(0, 3), podOrder = top3.length === 3 ? [1, 0, 2] : top3.map((_, i) => i), medals = ['👑 🥇', '⚡ 🥈', '🔥 🥉'];
            const podiumHtml = `<div class="med26-sb-podium-grid">${podOrder.map(rIdx => {
                const it = top3[rIdx]; if (!it) return '';
                return `<div class="med26-sb-podium-card is-rank-${rIdx + 1}"><span class="text-sm sm:text-base font-black">${medals[rIdx]}</span><span class="text-[11px] sm:text-xs font-black text-white truncate max-w-full">${mqEscapeHtml(it.name)}${it.me ? ' ⭐' : ''}</span><span class="med26-sb-val-badge">${it.val} ${b.unit}</span></div>`;
            }).join('')}</div>`;
            const restRows = list.slice(3).map((it, i) => `<div class="med26-sb-row ${it.me ? 'is-me' : ''}"><div class="flex items-center gap-2 min-w-0"><span class="min-w-[30px] text-center font-black text-xs text-[var(--text-muted)]">#${i + 4}</span><span class="truncate">${mqEscapeHtml(it.name)} ${it.me ? '<span class="text-[var(--gold-bright)]">(أنت ⭐)</span>' : ''}</span></div><span class="med26-sb-val-badge">${it.val} ${b.unit}</span></div>`).join('');
            return `<div class="med26-sb-board-col"><h3 class="text-sm sm:text-base font-black text-[var(--gold-bright)] border-b border-white/10 pb-2.5">${b.title}</h3>${podiumHtml}${restRows ? `<div class="space-y-1.5">${restRows}</div>` : ''}</div>`;
        }).join('');
    }
    async function renderAnkiScoreboard(forceRefresh = false) {
        const con = document.getElementById('anki-scoreboard-lists');
        try {
            const cached = JSON.parse(localStorage.getItem(PAGE_SB_CFG.cacheKey) || 'null');
            if (Array.isArray(cached) && cached.length) pageSbPlayers = cached;
        } catch (e) {}
        if (con && (forceRefresh || !pageSbPlayers.length)) {
            con.innerHTML = Array.from({ length: 2 }).map(() => `<div class="bg-black/25 border border-[var(--border-color)] rounded-2xl p-4 space-y-3"><div class="med26-skel h-5 w-48"></div><div class="space-y-2">${Array.from({ length: 5 }).map(() => `<div class="med26-skel h-10 w-full"></div>`).join('')}</div></div>`).join('');
        } else buildAnkiScoreboardHTML();
        const isDirty = localStorage.getItem('med26_sb_dirty') === '1';
        await syncAnkiProgressToScoreboard(true);
        await fetchPageScoreboardPlayers(forceRefresh || isDirty || !pageSbPlayers.length);
        buildAnkiScoreboardHTML();
    }
    window.addEventListener('storage', (ev) => {
        if (!ev || !ev.key) return;
        if (ev.key === PAGE_SB_CFG.solvedKey || ev.key === PAGE_SB_CFG.streakKey || ev.key === PAGE_SB_CFG.cacheKey || ev.key === 'med26_username') {
            try {
                const cached = JSON.parse(localStorage.getItem(PAGE_SB_CFG.cacheKey) || 'null');
                if (Array.isArray(cached) && cached.length) pageSbPlayers = cached;
            } catch (e) {}
            const sbSec = document.getElementById('view-anki-scoreboard');
            if (sbSec && !sbSec.classList.contains('hidden')) buildAnkiScoreboardHTML();
        }
    });
    function openAnkiScoreboard() { setViewMode('scoreboard'); renderAnkiScoreboard(false); }
    async function changeAnkiUsername() {
        const cur = (localStorage.getItem('med26_username') || '').trim();
        const next = prompt('اكتب اسمك أو لقبك للظهور في لوحة المتصدرين:', cur === 'طالب MED26' ? '' : cur);
        if (!next || !next.trim()) return;
        const clean = next.trim().slice(0, 32);
        localStorage.setItem('med26_username', clean);
        localStorage.setItem('med26_sb_dirty', '1');
        window.med26Toast(`✅ تم تحديث اسمك إلى: ${clean}`, 'success');
        await renderAnkiScoreboard(true);
    }

    // ================= 9. عرض البطاقة + MCQ + Match + Word Bank + Order =================
    const _preloadedSlides = new Set();
    function preloadNextAnkiSlides(fromIdx) {
        [fromIdx + 1, fromIdx + 2].forEach(i => {
            const nc = mqCurrentList[i];
            if (!nc) return;
            const imgs = Array.isArray(nc.sls) && nc.sls.length
                ? nc.sls.map(s => s && s.img).filter(Boolean)
                : (nc.sl ? [nc.sl] : []);
            imgs.forEach(img => {
                const src = `${CFG.slidesDir}/${img}`;
                if (_preloadedSlides.has(src)) return;
                _preloadedSlides.add(src);
                const im = new Image(); im.decoding = 'async'; im.src = src;
            });
        });
    }
    function mqRecordResult(card, isCorrect) {
        const prevRec = mqSessionResults[card.id];
        const newlySolved = isCorrect && (!prevRec || !prevRec.correct);
        mqSessionResults[card.id] = { correct: isCorrect, card };
        if (isCorrect) {
            if (!mqMasteredIds.includes(card.id)) mqMasteredIds.push(card.id);
            mqMistakeIds = mqMistakeIds.filter(x => x !== card.id);
            if (newlySolved) {
                mqCurrentStreak++;
                localStorage.setItem('med26_live_streak', String(mqCurrentStreak));
                if (!isLeaderboardHidden()) {
                    const nextSolved = getPageSolvedCount() + 1;
                    localStorage.setItem(PAGE_SB_CFG.solvedKey, String(nextSolved));
                    const nextBestS = Math.max(getPageBestStreak(), mqCurrentStreak);
                    localStorage.setItem(PAGE_SB_CFG.streakKey, String(nextBestS));
                    updateUnifiedLocalScoreboardCache(nextSolved, nextBestS);
                    mqPendingSbSyncCount++;
                    scheduleUnifiedScoreboardSync();
                }
            }
            playSoftChime([493.88, 659.25], 0.032, 0.08, 0.30);
        } else {
            mqCurrentStreak = 0;
            localStorage.setItem('med26_live_streak', '0');
            if (!mqMistakeIds.includes(card.id)) mqMistakeIds.push(card.id);
            playSoftChime([293.66, 261.63], 0.028, 0.09, 0.28);
        }
        mqSaveProgress();
        mqUpdateNavMap();
        preloadNextAnkiSlides(mqCurrentIndex);
    }
    function mqUpdateSm2ButtonLabels(card) {
        const st = mqSrsMap[card.id] || null;
        [1, 2, 3, 4].forEach(r => {
            const el = document.getElementById(`mq-srs-lbl-${r}`);
            if (el) el.innerText = mqComputeSm2(st, r).label;
        });
    }
    function mqRateSm2(rating, autoAdvance = true) {
        const c = mqCurrentList[mqCurrentIndex]; if (!c) return;
        const next = mqComputeSm2(mqSrsMap[c.id] || null, rating);
        mqSrsMap[c.id] = { reps: next.reps, interval: next.interval, ease: next.ease, lapses: next.lapses, dueDate: next.dueDate, lastReviewed: next.lastReviewed };
        mqCurrentCardRated = true;
        mqRecordResult(c, rating >= 2);
        if (rating === 1) {
            if (mqCurrentList.length < 250) { mqCurrentList.splice(Math.min(mqCurrentIndex + 3, mqCurrentList.length), 0, c); mqUpdateNavMap(); }
            mqShowToast('🔁 Again: ستظهر هذه البطاقة مجدداً بعد 3 بطاقات وأُضيفت للمستحق اليوم');
        } else if (autoAdvance) mqShowToast(`📅 مجدولة للمراجعة القادمة بعد: ${next.label}`);
        if (autoAdvance) mqNextCard(true);
    }

    function renderMedQuestCard() {
        const c = mqCurrentList[mqCurrentIndex];
        if (!c) return;
        mqCurrentCardRated = false;
        document.getElementById('mq-session-summary').classList.add('hidden');
        document.getElementById('mq-card').classList.remove('hidden');

        const bodyWrap = document.getElementById('mq-body-wrap');
        if (bodyWrap) { bodyWrap.classList.remove('station-swap-anim'); void bodyWrap.offsetWidth; bodyWrap.classList.add('station-swap-anim'); }

        document.getElementById('mq-counter').innerText = `${mqCurrentIndex + 1} / ${mqCurrentList.length}`;
        const col = mqSubjectColor(c.s);
        const subEl = document.getElementById('mq-badge-subject');
        subEl.innerHTML = `${getSubjectIconSvg(c.s, 13)}<span>${mqEscapeHtml(c.s)}</span>`;
        subEl.style.background = hexToRgbaGlow(col, 0.14);
        subEl.style.color = col;
        subEl.style.border = `1px solid ${hexToRgbaGlow(col, 0.35)}`;

        document.getElementById('mq-badge-lecture').innerText = c.l || '';
        const rec = mqSrsMap[c.id];
        const srsBadge = document.getElementById('mq-badge-srs');
        if (srsBadge) srsBadge.innerText = !rec ? '✨ جديدة' : mqIsCardDue(c.id) ? `⏰ مستحقة (تكرار ${rec.reps})` : `📅 بعد ${mqFormatIntervalArabic(rec.interval)}`;

        const srcEl = document.getElementById('mq-badge-source');
        if (srcEl && CFG.sourceMode !== 'none') {
            const srcMeta = mqGetTagMeta(mqCardTag(c));
            srcEl.className = `mq-src-pill ${srcMeta.cls}`;
            srcEl.innerText = srcMeta.label;
        }

        const kindMap = {
            mcq: [CFG.track === 'islamic2' ? '📝 اختيار من متعدد' : '📝 MCQ', 'bg-black/35 text-[var(--text-main)] border border-[var(--border-color)]'],
            tf: [CFG.track === 'islamic2' ? '✅ صح وخطأ' : '✅ True / False', 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35'],
            case: [CFG.track === 'anki' ? '🩺 Clinical Case' : '🤖 Application / Case', 'bg-rose-500/15 text-rose-300 border border-rose-400/35'],
            match: ['🔗 توصيل تفاعلي', 'bg-purple-500/15 text-purple-300 border border-purple-400/35'],
            wb: ['📚 Term & Definition • Word Bank', 'bg-pink-500/15 text-pink-200 border border-pink-400/40'],
            order: ['🔢 ترتيب خطوات', 'bg-amber-500/15 text-amber-300 border border-amber-400/35']
        };
        const [kLabel, kCls] = kindMap[c.k] || kindMap.mcq;
        const kindEl = document.getElementById('mq-badge-kind');
        kindEl.className = `px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-extrabold ${kCls}`;
        kindEl.innerText = kLabel;

        const isArCard = CFG.defaultDir === 'rtl' ? true : (CFG.defaultDir === 'ltr' ? false : /[\u0600-\u06FF]/.test(String(c.q || '')));
        const cardDir = isArCard ? 'rtl' : 'ltr';
        const qEl = document.getElementById('mq-q-text');
        qEl.innerText = c.q || '';
        qEl.dir = cardDir;
        qEl.classList.toggle('text-right', isArCard);
        qEl.classList.toggle('text-left', !isArCard);
        ['mq-mcq-box', 'mq-match-box', 'mq-wb-box', 'mq-order-box'].forEach(id => {
            const bx = document.getElementById(id);
            if (bx) bx.dir = cardDir;
        });
        mqUpdateBookmarkUI(c.id);

        const mcqBox = document.getElementById('mq-mcq-box'), fcBox = document.getElementById('mq-flashcard-box'),
              matchBox = document.getElementById('mq-match-box'), wbBox = document.getElementById('mq-wb-box'),
              orderBox = document.getElementById('mq-order-box'), ansBox = document.getElementById('mq-answer-box');
        [mcqBox, fcBox, matchBox, wbBox, orderBox, ansBox].forEach(el => el && el.classList.add('hidden'));
        mqMatchState = null; mqWbState = null; mqOrderState = null;

        if (c.k === 'mcq' || c.k === 'tf' || c.k === 'case') {
            if (mqFlashcardMode) { fcBox.classList.remove('hidden'); document.getElementById('mq-fc-reveal-btn').classList.remove('hidden'); }
            else {
                mcqBox.classList.remove('hidden'); mcqBox.innerHTML = '';
                const letters = c.k === 'tf' ? ['✓', '✗'] : (isArCard ? ['أ', 'ب', 'ج', 'د', 'هـ', 'و'] : ['A', 'B', 'C', 'D', 'E', 'F']);
                (c.o || []).forEach((opt, i) => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'mcq-option-btn p-3 sm:p-3.5 rounded-xl pill-btn font-bold text-sm sm:text-base md:text-lg';
                    const badge = document.createElement('span'); badge.className = 'mcq-letter-badge'; badge.textContent = letters[i] || String(i + 1);
                    const txt = document.createElement('span'); txt.className = 'mcq-opt-text'; txt.textContent = opt;
                    const strikeBtn = document.createElement('span');
                    strikeBtn.className = 'mcq-strike-btn';
                    strikeBtn.setAttribute('role', 'button');
                    strikeBtn.setAttribute('aria-label', 'استبعاد الخيار');
                    strikeBtn.title = 'استبعاد / شطب الخيار (أو كليك يمين)';
                    strikeBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" y1="12" x2="20" y2="12"/></svg>';
                    strikeBtn.onclick = (ev) => { ev.stopPropagation(); ev.preventDefault(); if (!b.disabled) b.classList.toggle('mcq-opt-struck'); };
                    const ic = document.createElement('span'); ic.className = 'mcq-status-icon';
                    b.appendChild(badge); b.appendChild(txt); b.appendChild(strikeBtn); b.appendChild(ic);
                    b.oncontextmenu = (ev) => { if (b.disabled) return; ev.preventDefault(); b.classList.toggle('mcq-opt-struck'); };
                    b.onclick = () => mqCheckMcq(i);
                    mcqBox.appendChild(b);
                });
            }
        } else if (c.k === 'match') {
            if (mqFlashcardMode) { fcBox.classList.remove('hidden'); document.getElementById('mq-fc-reveal-btn').classList.remove('hidden'); }
            else mqInitInteractiveMatch(c);
        } else if (c.k === 'wb') {
            if (mqFlashcardMode) { fcBox.classList.remove('hidden'); document.getElementById('mq-fc-reveal-btn').classList.remove('hidden'); }
            else mqInitInteractiveWordBank(c);
        } else if (c.k === 'order') {
            if (mqFlashcardMode) { fcBox.classList.remove('hidden'); document.getElementById('mq-fc-reveal-btn').classList.remove('hidden'); }
            else mqInitInteractiveOrder(c);
        }
        mqUpdateNavMap();
    }

    function mqShowAnswerBox(card) {
        const ansBox = document.getElementById('mq-answer-box'), ansCont = document.getElementById('mq-ans-content'),
              whyCont = document.getElementById('mq-why-content'), slBtn = document.getElementById('mq-slide-ref-btn'),
              slLbl = document.getElementById('mq-slide-ref-label');
        const isArAns = CFG.defaultDir === 'rtl' ? true : (CFG.defaultDir === 'ltr' ? false : /[\u0600-\u06FF]/.test(String(card.q || '')));

        if (card.k === 'tf') {
            ansCont.innerHTML = `<div><span class="kw-highlight">${mqEscapeHtml((card.o || [])[card.c] || '')}</span></div>`;
        } else if (card.k === 'mcq' || card.k === 'case') {
            const letters = isArAns ? ['أ', 'ب', 'ج', 'د', 'هـ', 'و'] : ['A', 'B', 'C', 'D', 'E', 'F'];
            ansCont.innerHTML = `<div><span class="kw-highlight">${letters[card.c] || ''}. ${mqEscapeHtml((card.o || [])[card.c] || '')}</span></div>`;
        } else if (card.k === 'match') {
            const rows = (card.p || []).map(([l, r]) => `<tr><td class="p-2.5 border border-emerald-500/30 font-extrabold text-[var(--gold-bright)]">${mqEscapeHtml(l)}</td><td class="p-2.5 border border-emerald-500/30 font-bold">${mqEscapeHtml(r)}</td></tr>`).join('');
            ansCont.innerHTML = `<table class="w-full border-collapse text-xs sm:text-sm rounded-xl overflow-hidden ${isArAns ? 'text-right' : 'text-left'}" dir="${isArAns ? 'rtl' : 'ltr'}">${rows}</table>`;
        } else if (card.k === 'wb') {
            const rows = (card.p || []).map(([defTxt, termTxt], idx) => `<tr><td class="p-2.5 border border-emerald-500/30 font-semibold"><strong class="text-[var(--gold-bright)]">${idx + 1}.</strong> ${mqEscapeHtml(defTxt)}</td><td class="p-2.5 border border-emerald-500/30 font-black text-emerald-300 whitespace-nowrap">${mqEscapeHtml(termTxt)}</td></tr>`).join('');
            const distHtml = (card.d && card.d.length) ? `<div class="mt-2.5 px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs font-bold text-rose-200 ${isArAns ? 'text-right' : 'text-left'}" dir="${isArAns ? 'rtl' : 'ltr'}"><span class="font-black text-rose-300">Unused Distractors: </span>${mqEscapeHtml(card.d.join(' • '))}</div>` : '';
            ansCont.innerHTML = `<table class="w-full border-collapse text-xs sm:text-sm rounded-xl overflow-hidden ${isArAns ? 'text-right' : 'text-left'}" dir="${isArAns ? 'rtl' : 'ltr'}">${rows}</table>${distHtml}`;
        } else if (card.k === 'order') {
            const items = (card.st || []).map((s, idx) => `<div class="flex items-center gap-2"><span class="w-6 h-6 rounded-lg bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 text-xs font-black inline-flex items-center justify-center shrink-0">${idx + 1}</span><span>${mqEscapeHtml(s)}</span></div>`).join('');
            ansCont.innerHTML = `<div class="space-y-1.5">${items}</div>`;
        }

        if (card.w) {
            const whyLbl = CFG.track === 'anki' ? '💡 Why: ' : '💡 الشرح والتوضيح: ';
            whyCont.innerHTML = `<span class="text-emerald-400 font-black">${whyLbl}</span>${mqEscapeHtml(card.w)}`;
            whyCont.classList.remove('hidden');
        } else whyCont.classList.add('hidden');

        const slWrap = document.getElementById('mq-slide-ref-wrap');
        const slidesList = Array.isArray(card.sls) && card.sls.length
            ? card.sls
            : (card.sl ? [{ img: card.sl, lbl: card.sll || 'الصفحة المرجعية' }] : []);
        if (slWrap && slidesList.length) {
            if (slBtn) slBtn.classList.add('hidden');
            slWrap.innerHTML = slidesList.map(s => {
                const safeImg = String(s.img || '').replace(/'/g, "\\'");
                const isSum = /sum_p/i.test(safeImg) || String(s.lbl || '').includes('ملخص');
                const ico = isSum ? '📘' : '📄';
                return `<button type="button" onclick="mqOpenSlideByFile('${safeImg}')" class="med26-slim-pill px-3 py-1.5 text-xs flex items-center gap-1.5"><span>${ico}</span><span>${mqEscapeHtml(s.lbl || 'عرض المرجع')}</span></button>`;
            }).join('');
        } else if (!slWrap && card.sl && slBtn) {
            if (slLbl) slLbl.innerText = `عرض السلايد المرجعي (${card.sll || 'Slide'})`;
            slBtn.classList.remove('hidden');
        } else {
            if (slWrap) slWrap.innerHTML = '';
            if (slBtn) slBtn.classList.add('hidden');
        }

        mqUpdateSm2ButtonLabels(card);
        ansBox.classList.remove('hidden', 'answer-reveal-anim');
        void ansBox.offsetWidth;
        ansBox.classList.add('answer-reveal-anim');
    }

    function mqCheckMcq(selectedIdx) {
        const c = mqCurrentList[mqCurrentIndex]; if (!c) return;
        lockScrollDuringAnswerUpdate(() => {
            const btns = document.getElementById('mq-mcq-box').children;
            for (let i = 0; i < btns.length; i++) {
                const btn = btns[i]; btn.disabled = true;
                const iconEl = btn.querySelector('.mcq-status-icon');
                if (i === c.c) { btn.classList.remove('mcq-opt-struck'); btn.classList.add('mcq-opt-correct'); if (iconEl) iconEl.textContent = '✓'; }
                else if (i === selectedIdx) { btn.classList.remove('mcq-opt-struck'); btn.classList.add('mcq-opt-wrong'); if (iconEl) iconEl.textContent = '✕'; }
            }
            mqRecordResult(c, selectedIdx === c.c);
            mqShowAnswerBox(c);
        });
    }
    function mqRevealFlashcardAnswer() {
        const c = mqCurrentList[mqCurrentIndex]; if (!c) return;
        lockScrollDuringAnswerUpdate(() => { document.getElementById('mq-fc-reveal-btn').classList.add('hidden'); mqShowAnswerBox(c); });
    }

    function mqInitInteractiveMatch(card) {
        const box = document.getElementById('mq-match-box'), pairs = card.p || [];
        const isAr = /[\u0600-\u06FF]/.test(String(card.q || ''));
        mqMatchState = {
            card, isAr,
            left: pairs.map((pr, idx) => ({ idx, text: pr[0], expectedRight: pr[1] })),
            right: pairs.map((pr, idx) => ({ idx, text: pr[1] })).sort(() => Math.random() - 0.5),
            selectedLeft: null, selectedRight: null, matchedL: {}, matchedR: {}, matchedCount: 0, hadMistake: false, finished: false
        };
        box.classList.remove('hidden');
        mqRenderMatchUI();
    }
    function mqRenderMatchUI() {
        const st = mqMatchState, box = document.getElementById('mq-match-box');
        if (!st || !box) return;
        const alignCls = st.isAr ? 'text-right' : 'text-left', itemDir = st.isAr ? 'rtl' : 'ltr';
        const leftHtml = st.left.map(it => {
            const num = st.matchedL[it.idx], cls = num ? 'mq-match-matched' : st.selectedLeft === it.idx ? 'mq-match-selected' : '';
            return `<button type="button" ${num || st.finished ? 'disabled' : ''} onclick="mqPickMatch('L', ${it.idx})" data-mq-ml="${it.idx}" dir="${itemDir}" class="mq-match-item pill-btn w-full p-3 rounded-xl ${alignCls} text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${cls}"><span class="leading-snug">${mqEscapeHtml(it.text)}</span>${num ? `<span class="px-2 py-0.5 rounded-lg bg-white/25 text-white text-[10px] font-black shrink-0">✓ ${num}</span>` : ''}</button>`;
        }).join('');
        const rightHtml = st.right.map(it => {
            const num = st.matchedR[it.idx], cls = num ? 'mq-match-matched' : st.selectedRight === it.idx ? 'mq-match-selected' : '';
            return `<button type="button" ${num || st.finished ? 'disabled' : ''} onclick="mqPickMatch('R', ${it.idx})" data-mq-mr="${it.idx}" dir="${itemDir}" class="mq-match-item pill-btn w-full p-3 rounded-xl ${alignCls} text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${cls}"><span class="leading-snug">${mqEscapeHtml(it.text)}</span>${num ? `<span class="px-2 py-0.5 rounded-lg bg-white/25 text-white text-[10px] font-black shrink-0">✓ ${num}</span>` : ''}</button>`;
        }).join('');
        box.innerHTML = `<div class="flex flex-wrap justify-between items-center gap-2 text-xs font-bold text-[var(--text-muted)]" dir="rtl"><span>🔗 اضغط على عنصر من العمود الأول ثم ما يطابقه من العمود الثاني (${st.matchedCount} / ${st.left.length})</span>${!st.finished ? `<button type="button" onclick="mqRevealMatchSolution()" class="med26-slim-pill px-3 py-1 text-[11px]">👁️ إظهار جدول الحل</button>` : ''}</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3" dir="${itemDir}"><div class="space-y-2">${leftHtml}</div><div class="space-y-2">${rightHtml}</div></div>`;
    }
    function mqPickMatch(side, idx) {
        const st = mqMatchState;
        if (!st || st.finished || (side === 'L' && st.matchedL[idx]) || (side === 'R' && st.matchedR[idx])) return;
        lockScrollDuringAnswerUpdate(() => {
            if (side === 'L') st.selectedLeft = (st.selectedLeft === idx) ? null : idx;
            else st.selectedRight = (st.selectedRight === idx) ? null : idx;
            if (st.selectedLeft !== null && st.selectedRight !== null) {
                const lIdx = st.selectedLeft, rIdx = st.selectedRight;
                const lItem = st.left.find(x => x.idx === lIdx), rItem = st.right.find(x => x.idx === rIdx);
                if ((lIdx === rIdx) || (lItem && rItem && lItem.expectedRight === rItem.text)) {
                    st.matchedCount++; st.matchedL[lIdx] = st.matchedCount; st.matchedR[rIdx] = st.matchedCount;
                    st.selectedLeft = null; st.selectedRight = null;
                    if (st.matchedCount === st.left.length) { st.finished = true; mqRecordResult(st.card, !st.hadMistake); mqShowAnswerBox(st.card); }
                    else playSoftChime([523.25], 0.025, 0.05, 0.22);
                    mqRenderMatchUI();
                } else {
                    st.hadMistake = true; playSoftChime([280], 0.024, 0.05, 0.22); mqRenderMatchUI();
                    [document.querySelector(`[data-mq-ml="${lIdx}"]`), document.querySelector(`[data-mq-mr="${rIdx}"]`)].forEach(b => b?.classList.add('mq-match-wrong'));
                    setTimeout(() => { st.selectedLeft = null; st.selectedRight = null; mqRenderMatchUI(); }, 420);
                }
            } else mqRenderMatchUI();
        });
    }
    function mqRevealMatchSolution() {
        const st = mqMatchState; if (!st) return;
        lockScrollDuringAnswerUpdate(() => {
            st.finished = true;
            let n = st.matchedCount;
            st.left.forEach(lItem => {
                if (!st.matchedL[lItem.idx]) {
                    n++; st.matchedL[lItem.idx] = n;
                    const matchR = st.right.find(r => !st.matchedR[r.idx] && r.text === lItem.expectedRight);
                    if (matchR) st.matchedR[matchR.idx] = n;
                }
            });
            st.matchedCount = st.left.length;
            mqRecordResult(st.card, false); mqRenderMatchUI(); mqShowAnswerBox(st.card);
        });
    }

    function mqInitInteractiveWordBank(card) {
        const box = document.getElementById('mq-wb-box'); if (!box) return;
        const pairs = card.p || [], bank = [...(card.wb || pairs.map(pr => pr[1]))].sort(() => Math.random() - 0.5);
        mqWbState = {
            card, isAr: /[\u0600-\u06FF]/.test(String(card.q || '')), bank,
            defs: pairs.map((pr, idx) => ({ idx, def: pr[0], ans: pr[1] })),
            assignments: new Array(pairs.length).fill(null), selectedTerm: null, activeSlot: 0, checked: false
        };
        box.classList.remove('hidden');
        mqRenderWbUI();
    }
    function mqRenderWbUI() {
        const st = mqWbState, box = document.getElementById('mq-wb-box'); if (!st || !box) return;
        const usedSet = new Set(st.assignments.filter(Boolean)), filledCount = usedSet.size;
        const dirAttr = st.isAr ? 'rtl' : 'ltr', alignCls = st.isAr ? 'text-right' : 'text-left';
        const pillsHtml = st.bank.map((term, tIdx) => {
            const isUsed = usedSet.has(term), isSel = !st.checked && st.selectedTerm === term;
            return `<button type="button" ${st.checked || isUsed ? 'disabled' : ''} onclick="mqPickWbTerm(${tIdx})" class="mq-wb-pill pill-btn px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold ${isSel ? 'is-selected' : ''} ${isUsed ? 'is-used' : ''}" dir="${dirAttr}">${mqEscapeHtml(term)}</button>`;
        }).join('');
        const slotsHtml = st.defs.map((d, pos) => {
            const chosen = st.assignments[pos];
            let slotCls = '', badgeHtml = '';
            if (st.checked) {
                const ok = chosen === d.ans;
                slotCls = ok ? 'is-correct' : 'is-wrong';
                badgeHtml = ok
                    ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-xs font-black shrink-0">✓ ${mqEscapeHtml(chosen)}</span>`
                    : `<div class="flex flex-wrap items-center gap-1.5 shrink-0"><span class="px-2 py-0.5 rounded-lg bg-rose-500/25 border border-rose-400/50 text-rose-200 text-xs font-black line-through">✕ ${mqEscapeHtml(chosen || '—')}</span><span class="px-2 py-0.5 rounded-lg bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-xs font-black">✓ ${mqEscapeHtml(d.ans)}</span></div>`;
            } else {
                if (st.activeSlot === pos && !chosen) slotCls = 'is-focused';
                badgeHtml = chosen
                    ? `<span class="px-2.5 py-1 rounded-lg bg-pink-500/22 border border-pink-400/50 text-pink-100 text-xs font-black inline-flex items-center gap-1.5 shrink-0"><span>${mqEscapeHtml(chosen)}</span><span class="opacity-70 text-[10px]">↩</span></span>`
                    : `<span class="px-2.5 py-1 rounded-lg bg-black/40 border border-dashed border-pink-400/40 text-[var(--text-muted)] text-[11px] font-bold shrink-0">${st.activeSlot === pos ? '← اختر مصطلحاً من الأعلى' : 'اضغط لتحديد الخانة'}</span>`;
            }
            return `<button type="button" ${st.checked ? 'disabled' : ''} onclick="mqClickWbSlot(${pos})" dir="${dirAttr}" class="mq-wb-slot w-full p-3 sm:p-3.5 rounded-2xl bg-black/30 border border-white/12 ${alignCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${slotCls}"><div class="flex items-start gap-2.5 min-w-0 flex-1"><span class="w-6 h-6 rounded-lg bg-pink-500/20 border border-pink-400/40 text-[var(--gold-bright)] text-xs font-black inline-flex items-center justify-center shrink-0 mt-0.5">${pos + 1}</span><span class="text-xs sm:text-sm font-bold leading-relaxed text-[var(--text-main)]">${mqEscapeHtml(d.def)}</span></div>${badgeHtml}</button>`;
        }).join('');
        box.innerHTML = `<div class="bg-black/30 border border-pink-400/25 rounded-2xl p-3.5 sm:p-4 space-y-2.5"><div class="flex flex-wrap justify-between items-center gap-2 text-xs font-extrabold text-[var(--gold-bright)]" dir="rtl"><span>📚 بنك المصطلحات — Word Bank (${st.bank.length} مصطلحات لـ ${st.defs.length} تعريفات • ${filledCount}/${st.defs.length}):</span>${!st.checked && filledCount > 0 ? `<button type="button" onclick="mqResetWb()" class="text-[11px] text-rose-300 font-bold hover:underline">🔄 مسح الاختيارات</button>` : ''}</div><div class="flex flex-wrap gap-2" dir="${dirAttr}">${pillsHtml}</div></div><div class="space-y-2">${slotsHtml}</div>${!st.checked ? `<div class="flex flex-wrap gap-2 pt-1" dir="rtl"><button type="button" onclick="mqCheckWbAnswer()" ${filledCount < st.defs.length ? 'disabled' : ''} class="flex-1 gold-btn py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black disabled:opacity-45">✔️ تحقق من الإجابات (${filledCount}/${st.defs.length})</button><button type="button" onclick="mqRevealWbSolution()" class="med26-slim-pill !rounded-xl py-2.5 px-4 text-xs font-extrabold">👁️ إظهار الحل النموذجي</button></div>` : ''}`;
    }
    function mqPickWbTerm(termIdx) {
        const st = mqWbState; if (!st || st.checked) return;
        const term = st.bank[termIdx]; if (!term || st.assignments.includes(term)) return;
        lockScrollDuringAnswerUpdate(() => {
            let target = st.activeSlot;
            if (target === null || target < 0 || target >= st.defs.length || st.assignments[target]) target = st.assignments.findIndex(x => !x);
            if (target !== -1) {
                st.assignments[target] = term; st.selectedTerm = null;
                const nextEmpty = st.assignments.findIndex(x => !x);
                st.activeSlot = nextEmpty === -1 ? null : nextEmpty;
                playSoftChime([523.25], 0.022, 0.04, 0.18);
            } else st.selectedTerm = (st.selectedTerm === term) ? null : term;
            mqRenderWbUI();
        });
    }
    function mqClickWbSlot(pos) {
        const st = mqWbState; if (!st || st.checked) return;
        lockScrollDuringAnswerUpdate(() => {
            if (st.assignments[pos]) { st.assignments[pos] = null; st.activeSlot = pos; }
            else if (st.selectedTerm && !st.assignments.includes(st.selectedTerm)) {
                st.assignments[pos] = st.selectedTerm; st.selectedTerm = null;
                const nextEmpty = st.assignments.findIndex(x => !x);
                st.activeSlot = nextEmpty === -1 ? null : nextEmpty;
            } else st.activeSlot = pos;
            mqRenderWbUI();
        });
    }
    function mqResetWb() { const st = mqWbState; if (!st || st.checked) return; lockScrollDuringAnswerUpdate(() => { st.assignments = new Array(st.defs.length).fill(null); st.selectedTerm = null; st.activeSlot = 0; mqRenderWbUI(); }); }
    function mqCheckWbAnswer() { const st = mqWbState; if (!st || st.checked || st.assignments.some(x => !x)) return; lockScrollDuringAnswerUpdate(() => { st.checked = true; mqRecordResult(st.card, st.defs.every((d, pos) => st.assignments[pos] === d.ans)); mqRenderWbUI(); mqShowAnswerBox(st.card); }); }
    function mqRevealWbSolution() { const st = mqWbState; if (!st) return; lockScrollDuringAnswerUpdate(() => { st.checked = true; st.defs.forEach((d, pos) => { if (!st.assignments[pos]) st.assignments[pos] = d.ans; }); mqRecordResult(st.card, false); mqRenderWbUI(); mqShowAnswerBox(st.card); }); }

    function mqInitInteractiveOrder(card) {
        const box = document.getElementById('mq-order-box'), steps = card.st || [];
        mqOrderState = { card, correctLen: steps.length, pool: steps.map((text, idx) => ({ idx, text })).sort(() => Math.random() - 0.5), picked: [], checked: false };
        box.classList.remove('hidden'); mqRenderOrderUI();
    }
    function mqRenderOrderUI() {
        const st = mqOrderState, box = document.getElementById('mq-order-box'); if (!st || !box) return;
        const pickedSet = new Set(st.picked.map(x => x.idx)), align = CFG.defaultDir === 'ltr' ? 'text-left' : 'text-right';
        const slotsHtml = st.picked.length ? st.picked.map((it, pos) => {
            let cls = '', mark = '';
            if (st.checked) { const ok = (it.idx === pos); cls = ok ? 'mq-order-correct' : 'mq-order-wrong'; mark = ok ? '✓' : '✕'; }
            return `<button type="button" ${st.checked ? 'disabled' : ''} onclick="mqRemoveOrderStep(${pos})" class="mq-order-slot pill-btn w-full p-2.5 sm:p-3 rounded-xl ${align} text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${cls}"><div class="flex items-center gap-2.5 min-w-0"><span class="w-6 h-6 rounded-lg bg-black/40 border border-[var(--border-color)] text-[var(--gold-bright)] text-xs font-black inline-flex items-center justify-center shrink-0">${pos + 1}</span><span class="leading-snug">${mqEscapeHtml(it.text)}</span></div><span class="text-xs font-black shrink-0">${st.checked ? mark : '↩'}</span></button>`;
        }).join('') : `<div class="text-center py-3 text-xs text-[var(--text-muted)] font-bold" dir="rtl">اضغط على الخطوات بالأسفل بالترتيب الصحيح من 1 إلى ${st.correctLen}...</div>`;
        const poolHtml = st.pool.filter(it => !pickedSet.has(it.idx)).map(it => `<button type="button" ${st.checked ? 'disabled' : ''} onclick="mqPickOrderStep(${it.idx})" class="mq-order-chip pill-btn px-3.5 py-2.5 rounded-xl ${align} text-xs sm:text-sm font-bold" dir="auto">+ ${mqEscapeHtml(it.text)}</button>`).join('');
        box.innerHTML = `<div class="bg-black/30 border border-white/12 rounded-2xl p-3 sm:p-4 space-y-2"><div class="flex justify-between items-center text-xs font-extrabold text-[var(--gold-bright)]" dir="rtl"><span>🔢 ترتيبك المختار (${st.picked.length} / ${st.correctLen}):</span>${!st.checked && st.picked.length ? `<button type="button" onclick="mqResetOrderSteps()" class="text-[11px] text-rose-300 font-bold hover:underline">🔄 مسح الترتيب</button>` : ''}</div><div class="space-y-1.5">${slotsHtml}</div></div>${poolHtml ? `<div class="flex flex-wrap gap-2">${poolHtml}</div>` : ''}${!st.checked ? `<div class="flex flex-wrap gap-2 pt-1" dir="rtl"><button type="button" onclick="mqCheckOrderAnswer()" ${st.picked.length < st.correctLen ? 'disabled' : ''} class="flex-1 gold-btn py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black disabled:opacity-45">✔️ تحقق من الترتيب</button><button type="button" onclick="mqRevealOrderSolution()" class="med26-slim-pill !rounded-xl py-2.5 px-4 text-xs font-extrabold">👁️ إظهار الترتيب الصحيح</button></div>` : ''}`;
    }
    function mqPickOrderStep(origIdx) { const st = mqOrderState; if (!st || st.checked) return; lockScrollDuringAnswerUpdate(() => { const item = st.pool.find(x => x.idx === origIdx); if (item && !st.picked.some(x => x.idx === origIdx)) { st.picked.push(item); mqRenderOrderUI(); } }); }
    function mqRemoveOrderStep(pos) { const st = mqOrderState; if (!st || st.checked) return; lockScrollDuringAnswerUpdate(() => { st.picked.splice(pos, 1); mqRenderOrderUI(); }); }
    function mqResetOrderSteps() { const st = mqOrderState; if (!st || st.checked) return; lockScrollDuringAnswerUpdate(() => { st.picked = []; mqRenderOrderUI(); }); }
    function mqCheckOrderAnswer() { const st = mqOrderState; if (!st || st.checked || st.picked.length < st.correctLen) return; lockScrollDuringAnswerUpdate(() => { st.checked = true; mqRecordResult(st.card, st.picked.every((it, pos) => it.idx === pos)); mqRenderOrderUI(); mqShowAnswerBox(st.card); }); }
    function mqRevealOrderSolution() { const st = mqOrderState; if (!st) return; lockScrollDuringAnswerUpdate(() => { st.checked = true; mqRecordResult(st.card, false); mqRenderOrderUI(); mqShowAnswerBox(st.card); }); }

    function mqOpenSlideByFile(filename) {
        if (!filename) return;
        const zImg = document.getElementById('zoom-img');
        zImg.onerror = function () {
            this.onerror = null; closeZoomModal();
            window.med26Toast(`📄 صور السلايدات المرجعية لم تُرفع بعد في مجلد ${CFG.slidesDir} على GitHub.`);
        };
        openZoomModal(`${CFG.slidesDir}/${filename}`);
    }
    function mqOpenCurrentSlide() { const c = mqCurrentList[mqCurrentIndex]; if (c && c.sl) mqOpenSlideByFile(c.sl); }
    function mqSpeakCurrent() {
        const c = mqCurrentList[mqCurrentIndex]; if (!c) return;
        let txt = c.q || '';
        if (c.k === 'mcq' || c.k === 'tf' || c.k === 'case') txt = (c.o || [])[c.c] || txt;
        else if (c.k === 'match' || c.k === 'wb') txt = (c.p || []).map(p => `${p[0]}: ${p[1]}`).join('. ');
        else if (c.k === 'order') txt = (c.st || []).join('. ');
        speakMedicalText(txt);
    }

    function mqEnsureAutoSm2OnLeave() {
        const c = mqCurrentList[mqCurrentIndex];
        if (!c || mqCurrentCardRated) return;
        const res = mqSessionResults[c.id];
        if (res) mqRateSm2(res.correct ? 3 : 1, false);
    }
    function mqJumpTo(idx) { if (idx >= 0 && idx < mqCurrentList.length) { mqEnsureAutoSm2OnLeave(); mqCurrentIndex = idx; renderMedQuestCard(); } }
    function mqNextCard(fromRating = false) { if (!fromRating) mqEnsureAutoSm2OnLeave(); if (mqCurrentIndex < mqCurrentList.length - 1) { mqCurrentIndex++; renderMedQuestCard(); } else mqFinishSession(); }
    function mqPrevCard() { mqEnsureAutoSm2OnLeave(); if (mqCurrentIndex > 0) { mqCurrentIndex--; renderMedQuestCard(); } }

    function mqFinishSession() {
        mqEnsureAutoSm2OnLeave();
        syncAnkiProgressToScoreboard(true);
        playSoftChime([392.0, 493.88, 587.33], 0.042, 0.12, 0.62);
        const entries = Object.values(mqSessionResults), total = mqCurrentList.length, answered = entries.length;
        const ok = entries.filter(e => e.correct).length, wrongCards = entries.filter(e => !e.correct).map(e => e.card);
        const pct = answered ? Math.round((ok / answered) * 100) : 0;
        document.getElementById('mq-card').classList.add('hidden');
        const sumEl = document.getElementById('mq-session-summary');
        sumEl.innerHTML = `
            <div class="text-4xl">🃏</div>
            <span class="med26-luxury-badge mx-auto"><span>✦</span><span>SESSION COMPLETE • ملخص الجلسة</span></span>
            <h3 class="text-xl sm:text-2xl font-black text-white">انتهت جلسة ${mqEscapeHtml(CFG.trackLabel)}!</h3>
            <p class="text-xs sm:text-sm text-[var(--text-muted)] font-bold">تم تحديث جدول المراجعة المتباعدة (SM-2) تلقائياً — المستحق حالياً: ${mqGetDueCount()} بطاقة</p>
            <div class="grid grid-cols-3 gap-3 max-w-md mx-auto">
                <div class="bg-black/35 border border-white/12 rounded-2xl p-3"><div class="text-lg sm:text-2xl font-black text-emerald-400" dir="ltr">${ok} / ${answered || total}</div><div class="text-[11px] text-[var(--text-muted)] font-bold">إجابات صحيحة</div></div>
                <div class="bg-black/35 border border-white/12 rounded-2xl p-3"><div class="text-lg sm:text-2xl font-black text-[var(--gold-bright)]" dir="ltr">${pct}%</div><div class="text-[11px] text-[var(--text-muted)] font-bold">نسبة الإتقان</div></div>
                <div class="bg-black/35 border border-white/12 rounded-2xl p-3"><div class="text-lg sm:text-2xl font-black text-rose-400">${wrongCards.length}</div><div class="text-[11px] text-[var(--text-muted)] font-bold">للمراجعة</div></div>
            </div>
            <div class="flex flex-wrap justify-center gap-2.5 pt-2">
                ${wrongCards.length ? `<button type="button" onclick="mqRetrySessionMistakes()" class="gold-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black">🔄 راجع أخطاء هذه الجلسة (${wrongCards.length})</button>` : ''}
                <button type="button" onclick="exitMedQuestPlayer()" class="med26-slim-pill !rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold">🃏 العودة لـ ${mqEscapeHtml(CFG.trackLabel)}</button>
                <button type="button" onclick="goBackToMainSite()" class="med26-slim-pill !rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold">🏛️ العودة للبوابة</button>
            </div>`;
        sumEl.classList.remove('hidden');
    }
    function mqRetrySessionMistakes() {
        const wrongCards = Object.values(mqSessionResults).filter(e => !e.correct).map(e => e.card);
        if (!wrongCards.length) return;
        mqCurrentList = wrongCards; mqCurrentIndex = 0; mqSessionResults = {};
        document.getElementById('mq-player-title').innerText = `🔄 مراجعة أخطاء الجلسة (${wrongCards.length})`;
        renderMedQuestCard();
    }

    // ================= 10. محرك الانسيابية الفائقة للكمبيوتر (معطّل تلقائياً على الجوال والآيباد) =================
    (function initAnkiButterMotion() {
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
                    if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, sy / docH))})`;
                    if (!document.body.classList.contains('no-bg-motion') && window.innerWidth > 1024) {
                        const wm = document.querySelector('#bg-Stage .med26-site-watermark');
                        if (wm) wm.style.transform = `translate(-50%, calc(-50% + ${(sy * 0.08).toFixed(1)}px))`;
                        const silk = document.querySelector('#bg-Stage .med26-silk-bg');
                        if (silk) silk.style.transform = `translate3d(0, ${(-sy * 0.06).toFixed(1)}px, 0)`;
                    }
                });
            }, { passive: true });
        }

        const glow = document.getElementById('med26-site-cursor-glow');
        const isFine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        if (isFine) {
            let raf = false, gx = -999, gy = -999;
            window.addEventListener('mousemove', (e) => {
                if (document.body.classList.contains('no-bg-motion') || document.body.classList.contains('in-anki-player-view')) { if (glow) glow.style.opacity = '0'; return; }
                if (glow) {
                    gx = e.clientX - 270; gy = e.clientY - 270; glow.style.opacity = '1';
                    if (!raf) { raf = true; requestAnimationFrame(() => { raf = false; glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`; }); }
                }
                const card = e.target && e.target.closest ? e.target.closest('.med26-obsidian-card, .comp-preview-frame') : null;
                if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`); card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`); }
            }, { passive: true });
            document.addEventListener('mouseleave', () => { if (glow) glow.style.opacity = '0'; });

            let targetY = window.scrollY, currentY = window.scrollY, running = false;
            const isScrollableChild = (node, deltaY) => {
                let el = node;
                while (el && el !== document.body && el !== document.documentElement) {
                    const oy = window.getComputedStyle(el).overflowY;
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
                if (Math.abs(diff) < 0.45) { window.scrollTo(0, targetY); currentY = targetY; running = false; return; }
                currentY += diff * 0.092; window.scrollTo(0, currentY); requestAnimationFrame(step);
            };
            window.addEventListener('wheel', (e) => {
                if (e.ctrlKey || document.body.classList.contains('no-bg-motion')) return;
                if (!document.getElementById('zoom-modal')?.classList.contains('hidden')) return;
                if (document.getElementById('med26-backup-modal')?.classList.contains('open') || document.getElementById('med26-smart-report-modal')?.classList.contains('open')) return;
                if (isScrollableChild(e.target, e.deltaY)) return;
                e.preventDefault();
                const maxS = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
                if (!running) { currentY = window.scrollY; targetY = currentY; }
                const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
                targetY = Math.max(0, Math.min(maxS, targetY + delta * 1.05));
                if (!running) { running = true; requestAnimationFrame(step); }
            }, { passive: false });
            window.addEventListener('scroll', () => { if (!running) { currentY = window.scrollY; targetY = window.scrollY; } }, { passive: true });
        }

        const _isTouchMobile = document.documentElement.classList.contains('is-ipad-or-touch') || window.innerWidth <= 1024;
        if (_isTouchMobile) {
            document.querySelectorAll('.med26-reveal, footer .med26-footer-ribbon, #view-anki-custom .med26-obsidian-card').forEach(el => el.classList.add('is-visible'));
        } else if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver((entries) => {
                entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); } });
            }, { threshold: _isTouchMobile ? 0.03 : 0.06, rootMargin: _isTouchMobile ? '0px 0px -8px 0px' : '0px 0px -20px 0px' });
            const REV_SEL = '.med26-reveal:not([data-med26-reveal-bound]), footer .med26-footer-ribbon:not([data-med26-reveal-bound]), #view-anki-custom .med26-obsidian-card:not([data-med26-reveal-bound])';
            const attachReveals = () => {
                const els = document.querySelectorAll(REV_SEL);
                if (!els.length) return;
                els.forEach((el, idx) => {
                    el.dataset.med26RevealBound = '1'; el.classList.add('med26-reveal');
                    if (!el.style.getPropertyValue('--reveal-delay')) {
                        const stepMs = _isTouchMobile ? 35 : 55;
                        el.style.setProperty('--reveal-delay', `${Math.min((idx % 3) * stepMs, stepMs * 3)}ms`);
                    }
                    const r = el.getBoundingClientRect();
                    if (r.top < window.innerHeight * 0.95 && r.bottom > 0) el.classList.add('is-visible');
                    else io.observe(el);
                });
            };
            attachReveals();
            if (typeof MutationObserver !== 'undefined') {
                let t = null;
                new MutationObserver(() => { if (t) return; t = setTimeout(() => { t = null; attachReveals(); }, 220); }).observe(document.body, { childList: true, subtree: true });
            }
        } else {
            document.querySelectorAll('.med26-reveal, footer .med26-footer-ribbon, #view-anki-custom .med26-obsidian-card').forEach(el => el.classList.add('is-visible'));
        }
    })();

    // تصدير الدوال المطلوبة لأزرار HTML
    Object.assign(window, {
        dismissAnkiCurtain, toggleSoundMute, changeReaderFontScale, resetReaderFontScale,
        toggleTheme, toggleBgMotion, goBackToMainSite, rotateFooterRibbonVerse,
        adjustZoomScale, resetZoomTransform, openZoomModal, closeZoomModal,
        resetMedQuestProgress, startMedQuestSmartPrimary, setViewMode,
        setMedQuestSourceFilter, startMedQuestCompilationsDirect, setMedQuestKindFilter,
        setAnkiLecSearchQuery, toggleAnkiLectureAccordion, hoverAnkiSubjectRow, selectAnkiSubjectRow,
        openCustomDeckBuilder, closeCustomDeckBuilder, toggleCustomSubject, syncSubCheckbox,
        mqCustomSelectAll, updateCustomDeckCount, launchMedQuestCustomDeck,
        launchMedQuestSearch, startMedQuestSession, exitMedQuestPlayer, toggleMedQuestFlashcardMode,
        mqToggleBookmarkCurrent, mqReportCurrentCard, renderAnkiScoreboard, openAnkiScoreboard, toggleAnkiLeaderboardPrivacy, changeAnkiUsername,
        mqRateSm2, mqRevealFlashcardAnswer, mqPickMatch, mqRevealMatchSolution,
        mqPickWbTerm, mqClickWbSlot, mqResetWb, mqCheckWbAnswer, mqRevealWbSolution,
        mqPickOrderStep, mqRemoveOrderStep, mqResetOrderSteps, mqCheckOrderAnswer, mqRevealOrderSolution,
        mqOpenSlideByFile, mqOpenCurrentSlide, mqSpeakCurrent, mqJumpTo, mqNextCard, mqPrevCard,
        mqFinishSession, mqRetrySessionMistakes
    });

    window.addEventListener('resize', updateAnkiIndicatorPos, { passive: true });
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const zm = document.getElementById('zoom-modal');
            if (zm && !zm.classList.contains('hidden')) { closeZoomModal(); return; }
            document.getElementById('med26-backup-modal')?.classList.remove('open');
            document.getElementById('med26-smart-report-modal')?.classList.remove('open');
        }
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
        if (!document.getElementById('view-anki-player')?.classList.contains('hidden')) {
            const ansHidden = document.getElementById('mq-answer-box')?.classList.contains('hidden');
            if (e.code === 'ArrowLeft') { e.preventDefault(); mqNextCard(); }
            else if (e.code === 'ArrowRight') { e.preventDefault(); mqPrevCard(); }
            else if (e.code === 'Space' && ansHidden && !document.getElementById('mq-flashcard-box')?.classList.contains('hidden')) {
                e.preventDefault(); mqRevealFlashcardAnswer();
            } else if (!ansHidden && ['1', '2', '3', '4'].includes(e.key)) {
                e.preventDefault(); mqRateSm2(parseInt(e.key, 10));
            }
        }
    });

    window.addEventListener('DOMContentLoaded', () => {
        const errBox = document.getElementById('anki-error-box'), stageEl = document.getElementById('anki-editorial-stage');
        ensureDataReady().then(() => {
            updateMedQuestStatsUI();
            const params = new URLSearchParams(window.location.search);
            const kind = params.get('kind');
            if (kind && ['all', 'mcq', 'tf', 'case', 'match', 'wb', 'order'].includes(kind)) setMedQuestKindFilter(kind);
            else renderMedQuestSubjectsGrid();
            if (params.get('custom') === '1') { openCustomDeckBuilder(); return; }
            const src = params.get('source');
            if (src === 'due' || src === 'bookmarks' || src === 'mistakes') startMedQuestSession({ source: src });
        }).catch(err => {
            if (stageEl) stageEl.classList.add('hidden');
            if (errBox) {
                errBox.classList.remove('hidden');
                errBox.innerHTML = `<div class="med26-obsidian-card rounded-3xl p-8 text-center space-y-3 border border-rose-500/45"><div class="text-3xl">⚠️</div><h3 class="text-base sm:text-lg font-black text-rose-300">${mqEscapeHtml(err.message)}</h3><button type="button" onclick="location.reload()" class="gold-btn px-6 py-2.5 rounded-xl text-xs font-black">🔄 إعادة المحاولة</button></div>`;
            }
        });
    });
})();
