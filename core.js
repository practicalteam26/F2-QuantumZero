/* ================= MED26 Unified Core Styles (Clean, Fast & Interactive) ================= */
:root {
    --bg-main: #141210;
    --bg-secondary: #1e1b17;
    --bg-card: #24201b;
    --text-main: #f7f4ef;
    --text-muted: #c4baa8;
    --gold-bright: #ebd2a4;
    --gold-primary: #cfa96b;
    --border-color: rgba(207, 169, 107, 0.38);
    --watermark-opacity: 0.05;
}

/* الوضع الفاتح المحسّن بتباين عالٍ للقاعات والآيباد */
body.light-mode {
    --bg-main: #f5f1e8;
    --bg-secondary: #e9e2d3;
    --bg-card: #ffffff;
    --text-main: #1b1815;
    --text-muted: #52493d;
    --gold-bright: #7d571d;
    --gold-primary: #9c702c;
    --border-color: rgba(140, 101, 40, 0.36);
    --watermark-opacity: 0.04;
}

/* الوضع الأسود العميق للّيل (AMOLED Dark Mode — أسود وأبيض متناسق بالكامل) */
html body.amoled-mode {
    --bg-main: #000000;
    --bg-secondary: #0a0a0c;
    --bg-card: #0d0d10;
    --text-main: #ffffff;
    --text-muted: #a1a1aa;
    --gold-bright: #ffffff;
    --gold-primary: #e4e4e7;
    --border-color: rgba(255, 255, 255, 0.16);
    --watermark-opacity: 0.04;
    background-color: #000000 !important;
    background-image: none !important;
    background-attachment: fixed !important;
}

html, body {
    max-width: 100vw;
    width: 100%;
    overflow-x: hidden;
    position: relative;
    -webkit-text-size-adjust: 100%;
}

body {
    font-family: 'Cairo', sans-serif;
    background-color: var(--bg-main);
    color: var(--text-main);
    transition: background-color 0.18s ease, color 0.18s ease;
}

header, main, footer, section, .app-card {
    max-width: 100%;
    min-width: 0;
}

body.modal-open {
    overflow: hidden !important;
    height: 100dvh !important;
    touch-action: none;
}

html.session-agreed #disclaimer-modal {
    display: none !important;
    opacity: 0 !important;
    pointer-events: none !important;
}
html.session-agreed body.modal-open {
    overflow: auto !important;
    height: auto !important;
    touch-action: auto !important;
}

/* تحسين تباين النصوص والشارات في الوضع الفاتح */
body.light-mode .text-amber-300,
body.light-mode .text-amber-200,
body.light-mode .text-amber-400 { color: #92400e !important; }
body.light-mode .text-emerald-300,
body.light-mode .text-emerald-400 { color: #065f46 !important; }
body.light-mode .text-rose-300,
body.light-mode .text-rose-200 { color: #9f1239 !important; }
body.light-mode .text-red-300,
body.light-mode .text-red-400 { color: #b91c1c !important; }
body.light-mode .text-orange-300 { color: #9a3412 !important; }
body.light-mode .text-sky-300 { color: #0369a1 !important; }
body.light-mode .gamemode-card h4,
body.light-mode #sb-current-user,
body.light-mode #cd-hours,
body.light-mode #cd-mins { color: #1b1815 !important; }
body.light-mode #answer-box { background-color: rgba(16, 185, 129, 0.1) !important; }
body.light-mode #team-note-box { background-color: rgba(217, 119, 6, 0.12) !important; color: #78350f !important; }
/* إبقاء النصوص البيضاء واضحة داخل البطاقات والنوافذ الداكنة الثابتة */
body.light-mode #luxury-score-card .text-amber-400 { color: #fbbf24 !important; }
body.light-mode #luxury-score-card .text-emerald-400 { color: #34d399 !important; }
body.light-mode #luxury-score-card .text-sky-300 { color: #7dd3fc !important; }
body.light-mode #f2-checklist-modal .text-amber-400,
body.light-mode #f2-checklist-modal .text-amber-300,
body.light-mode #med26-pomo-widget .text-amber-300,
body.light-mode #med26-pomo-widget .text-amber-400 { color: #fcd34d !important; }
body.light-mode #med26-pomo-widget .text-emerald-300 { color: #6ee7b7 !important; }
body.light-mode #med26-pomo-widget .text-rose-300,
body.light-mode #med26-pomo-widget .text-rose-200 { color: #fda4af !important; }
body.light-mode .footer-marquee-wrap .text-white { color: #1b1815 !important; }

/* الشاشة التحذيرية والخلفية والضباب الثابت */
#disclaimer-modal {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100dvh;
    z-index: 9999;
    background-color: #141210;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
}

#bg-Stage, #cinematic-fog-stage {
    position: fixed;
    inset: 0;
    width: 100vw;
    max-width: 100vw;
    height: 100vh;
    pointer-events: none;
    overflow: hidden;
}
#bg-Stage { z-index: 0; }
#cinematic-fog-stage { z-index: 1; }
body.light-mode #cinematic-fog-stage { opacity: 0.24; }

/* انسياب الخطوط المائلة في الخلفية (#bg-Stage) بتسريع GPU وبحركة واضحة وناعمة */
#bg-Stage > svg {
    position: absolute !important;
    top: -180px !important;
    left: -180px !important;
    width: calc(100% + 360px) !important;
    height: calc(100% + 360px) !important;
    max-width: none !important;
    opacity: 0.34 !important;
    will-change: transform;
    animation: bgStreaksGlide 10s linear infinite !important;
}
body.light-mode #bg-Stage > svg { opacity: 0.18 !important; }
html body.amoled-mode #bg-Stage,
html body[data-track="theory"].amoled-mode #bg-Stage { display: block !important; }
html body.amoled-mode #bg-Stage > svg,
html body[data-track="theory"].amoled-mode #bg-Stage > svg { opacity: 0.26 !important; }
html body.amoled-mode #bg-Stage > svg line:nth-child(1),
html body[data-track="theory"].amoled-mode #bg-Stage > svg line:nth-child(1) { stroke: #ffffff !important; opacity: 0.42 !important; }
html body.amoled-mode #bg-Stage > svg line:nth-child(2),
html body[data-track="theory"].amoled-mode #bg-Stage > svg line:nth-child(2) { stroke: #f4f4f5 !important; opacity: 0.28 !important; }
html body.amoled-mode #bg-Stage > svg line:nth-child(3),
html body[data-track="theory"].amoled-mode #bg-Stage > svg line:nth-child(3) { stroke: #e4e4e7 !important; opacity: 0.48 !important; }

@keyframes bgStreaksGlide {
    0%   { transform: translate3d(0px, 0px, 0); }
    100% { transform: translate3d(-84.5049px, 158.9306px, 0); }
}

/* التوهّج المتنفّس (Ambient Aurora Glow) بحركة واضحة وناعمة بتسريع GPU */
.fog-layer {
    position: absolute;
    border-radius: 50%;
    pointer-events: none;
    will-change: transform, opacity;
}
.fog-top-spotlight {
    top: -180px; left: 50%; width: 1200px; height: 680px; transform: translate3d(-50%, 0, 0);
    background: radial-gradient(ellipse at 50% 0%, rgba(235, 210, 164, 0.34) 0%, rgba(207, 169, 107, 0.16) 45%, transparent 74%);
    filter: blur(48px);
    animation: auroraTopBreath 12s ease-in-out infinite alternate !important;
}
.fog-cloud-right {
    top: 4%; right: -14%; width: 78vw; height: 70vh;
    background: radial-gradient(ellipse at center, rgba(207, 169, 107, 0.28) 0%, transparent 70%);
    filter: blur(68px);
    animation: auroraRightDrift 14s ease-in-out infinite alternate !important;
}
.fog-cloud-left {
    top: 28%; left: -14%; width: 78vw; height: 74vh;
    background: radial-gradient(ellipse at center, rgba(184, 143, 77, 0.25) 0%, transparent 72%);
    filter: blur(72px);
    animation: auroraLeftDrift 16s ease-in-out infinite alternate !important;
}
.fog-bottom-glow {
    bottom: -200px; left: 50%; width: 115vw; height: 520px; transform: translate3d(-50%, 0, 0);
    background: radial-gradient(ellipse at 50% 100%, rgba(207, 169, 107, 0.30) 0%, transparent 74%);
    filter: blur(55px);
    animation: auroraBottomBreath 13s ease-in-out infinite alternate !important;
}

@keyframes auroraTopBreath {
    0%   { transform: translate3d(-58%, -10px, 0) scale(0.92); opacity: 0.55; }
    50%  { transform: translate3d(-44%, 55px, 0) scale(1.16); opacity: 1; }
    100% { transform: translate3d(-52%, 20px, 0) scale(1.02); opacity: 0.70; }
}
@keyframes auroraRightDrift {
    0%   { transform: translate3d(2vw, -3vh, 0) scale(0.90); opacity: 0.50; }
    50%  { transform: translate3d(-14vw, 10vh, 0) scale(1.18); opacity: 1; }
    100% { transform: translate3d(-6vw, -6vh, 0) scale(0.98); opacity: 0.65; }
}
@keyframes auroraLeftDrift {
    0%   { transform: translate3d(-2vw, 4vh, 0) scale(0.92); opacity: 0.50; }
    50%  { transform: translate3d(14vw, -10vh, 0) scale(1.16); opacity: 1; }
    100% { transform: translate3d(6vw, 6vh, 0) scale(0.98); opacity: 0.65; }
}
@keyframes auroraBottomBreath {
    0%   { transform: translate3d(-44%, 10px, 0) scale(0.92); opacity: 0.55; }
    50%  { transform: translate3d(-56%, -55px, 0) scale(1.15); opacity: 1; }
    100% { transform: translate3d(-48%, -15px, 0) scale(1.00); opacity: 0.68; }
}

/* توهّج أبيض/فضي ناعم فوق الأسود النقي في وضع AMOLED */
html body.amoled-mode #cinematic-fog-stage,
html body[data-track="theory"].amoled-mode #cinematic-fog-stage {
    display: block !important;
    opacity: 0.88 !important;
}
html body.amoled-mode .fog-top-spotlight,
html body[data-track="theory"].amoled-mode .fog-top-spotlight {
    background: radial-gradient(ellipse at 50% 0%, rgba(255, 255, 255, 0.12) 0%, rgba(212, 212, 216, 0.05) 48%, transparent 74%) !important;
}
html body.amoled-mode .fog-cloud-right,
html body[data-track="theory"].amoled-mode .fog-cloud-right {
    background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.09) 0%, rgba(161, 161, 170, 0.04) 46%, transparent 72%) !important;
}
html body.amoled-mode .fog-cloud-left,
html body[data-track="theory"].amoled-mode .fog-cloud-left {
    background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.08) 0%, rgba(161, 161, 170, 0.04) 48%, transparent 74%) !important;
}
html body.amoled-mode .fog-bottom-glow,
html body[data-track="theory"].amoled-mode .fog-bottom-glow {
    background: radial-gradient(ellipse at 50% 100%, rgba(255, 255, 255, 0.10) 0%, rgba(161, 161, 170, 0.04) 50%, transparent 76%) !important;
}

/* إيقاف حركة الخلفية بالكامل فقط عند ضغط الطالب على زر إيقاف الحركة في قائمة أدواتي */
html body.no-bg-motion .fog-layer,
html body.no-bg-motion #bg-Stage > svg {
    animation: none !important;
    will-change: auto !important;
}
@media (max-width: 767px) {
    .fog-layer { filter: blur(36px); opacity: 0.65; }
}

/* الهيدر والبطاقات */
#main-header { transition: transform 0.22s ease, opacity 0.18s ease; }
#main-header.header-hidden { transform: translateY(-110%); opacity: 0; pointer-events: none; }

.app-card {
    background-color: var(--bg-card);
    border: 1.5px solid var(--border-color);
    box-shadow: 0 10px 28px -8px rgba(0, 0, 0, 0.28);
    transition: background-color 0.15s ease, border-color 0.15s ease;
    position: relative;
    overflow: hidden;
}
body.amoled-mode .app-card { box-shadow: none; }

.card-watermark {
    position: absolute;
    left: 50%; top: 50%;
    transform: translate(-50%, -50%);
    width: 280px;
    opacity: var(--watermark-opacity);
    pointer-events: none;
    z-index: 0;
}

/* الأزرار والتظليل */
.gold-btn {
    background: linear-gradient(135deg, #e5c68e 0%, #b88f4d 100%);
    color: #181512;
    font-weight: 800;
    transition: background 0.15s ease, transform 0.12s ease;
    cursor: pointer;
}
.gold-btn:hover, .gold-btn:active {
    background: linear-gradient(135deg, #f0d7a8 0%, #c9a05c 100%);
}

.pill-btn {
    background-color: var(--bg-secondary);
    border: 1.5px solid var(--border-color);
    color: var(--text-main);
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    cursor: pointer;
}
.pill-btn:hover, .pill-btn.active {
    background: linear-gradient(135deg, #e5c68e 0%, #b88f4d 100%);
    color: #181512 !important;
    border-color: transparent;
    font-weight: 800;
}

.kw-highlight {
    background: rgba(207, 169, 107, 0.2);
    color: var(--gold-bright);
    padding: 1px 6px;
    border-radius: 5px;
    font-weight: 800;
    border: 1px solid rgba(207, 169, 107, 0.42);
    display: inline-block;
    line-height: 1.4;
    margin: 1px;
}

.warn-highlight {
    background: rgba(239, 68, 68, 0.16);
    color: #fca5a5;
    padding: 1px 6px;
    border-radius: 5px;
    font-weight: 800;
    border: 1px solid rgba(239, 68, 68, 0.38);
    display: inline-block;
    line-height: 1.4;
    margin: 1px;
}
body.light-mode .warn-highlight { color: #b91c1c; }

/* بطاقات الأطوار والمواد + التوهّج الناعم عند التمرير (Hover Glow & Depth) */
.gamemode-card {
    background: linear-gradient(145deg, rgba(44, 40, 35, 0.96) 0%, rgba(26, 23, 20, 0.98) 100%);
    border: 1.5px solid rgba(207, 169, 107, 0.36);
    position: relative;
    overflow: hidden;
    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}
body.light-mode .gamemode-card {
    background: linear-gradient(145deg, #ffffff 0%, #f3ede2 100%);
}
body.amoled-mode .gamemode-card {
    background: linear-gradient(145deg, #111114 0%, #070709 100%);
}

@media (hover: hover) and (pointer: fine) {
    .gamemode-card:hover {
        transform: translateY(-3px);
        border-color: var(--gold-bright);
        box-shadow: 0 12px 26px -10px rgba(207, 169, 107, 0.34), 0 0 0 1px rgba(235, 210, 164, 0.22);
    }
    #view-home > .grid.grid-cols-1.md\:grid-cols-2 > div {
        transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
    }
    #view-home > .grid.grid-cols-1.md\:grid-cols-2 > div:hover {
        transform: translateY(-3px);
        box-shadow: 0 14px 30px -10px var(--card-glow, rgba(207, 169, 107, 0.36));
    }
}

.sub-micro { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.45); }
.sub-patho { background: rgba(244, 63, 94, 0.18); color: #fda4af; border: 1px solid rgba(244, 63, 94, 0.45); }
.sub-histo { background: rgba(168, 85, 247, 0.18); color: #d8b4fe; border: 1px solid rgba(168, 85, 247, 0.45); }
.sub-surg  { background: rgba(14, 165, 233, 0.18); color: #7dd3fc; border: 1px solid rgba(14, 165, 233, 0.45); }
body.light-mode .sub-micro { color: #065f46; }
body.light-mode .sub-patho { color: #9f1239; }
body.light-mode .sub-histo { color: #6b21a8; }
body.light-mode .sub-surg  { color: #075985; }

/* شريط التقدّم النحيف المثبّت أعلى شاشة الأسئلة (3px) */
#trainer-top-progress-wrap {
    position: fixed;
    top: 0; left: 0; right: 0;
    height: 3px;
    background: rgba(255, 255, 255, 0.08);
    z-index: 130;
    pointer-events: none;
}
body.light-mode #trainer-top-progress-wrap { background: rgba(0, 0, 0, 0.08); }
#trainer-top-progress-bar {
    height: 100%;
    width: 0%;
    background: linear-gradient(90deg, #b88f4d 0%, #ebd2a4 100%);
    transition: width 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}
body[data-track="theory"] #trainer-top-progress-bar {
    background: linear-gradient(90deg, #be123c 0%, #fb7185 100%);
}

/* أزرار خيارات MCQ بحروف مميّزة (A / B / C / D Badges) + نبضة الصح */
.mcq-option-btn {
    display: flex !important;
    align-items: center;
    gap: 12px;
    width: 100%;
    text-align: left;
    transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}
.mcq-letter-badge {
    width: 32px; height: 32px; min-width: 32px;
    border-radius: 10px;
    display: inline-flex; align-items: center; justify-content: center;
    font-weight: 900; font-size: 13px;
    background: rgba(207, 169, 107, 0.14);
    border: 1.5px solid var(--border-color);
    color: var(--gold-bright);
    transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.mcq-option-btn:not(:disabled):hover .mcq-letter-badge {
    background: rgba(24, 21, 18, 0.18);
    border-color: rgba(24, 21, 18, 0.35);
    color: #181512;
}
.mcq-opt-text {
    flex: 1;
    min-width: 0;
    line-height: 1.45;
}
.mcq-status-icon {
    font-size: 15px;
    font-weight: 900;
    opacity: 0;
    transform: scale(0.6);
    transition: opacity 0.18s ease, transform 0.18s ease;
    flex-shrink: 0;
}
#mcq-container .mcq-option-btn.mcq-opt-correct,
#mcq-container .mcq-option-btn.mcq-opt-correct:hover,
#mcq-container .mcq-option-btn.mcq-opt-correct:active,
#mcq-container .mcq-option-btn.mcq-opt-correct:focus,
.mcq-opt-correct {
    background: linear-gradient(135deg, #059669 0%, #10b981 100%) !important;
    background-color: #059669 !important;
    border-color: #6ee7b7 !important;
    color: #ffffff !important;
    animation: mcqCorrectPulse 0.4s ease-out;
}
#mcq-container .mcq-option-btn.mcq-opt-correct *,
#mcq-container .mcq-option-btn.mcq-opt-correct:hover *,
#mcq-container .mcq-option-btn.mcq-opt-correct:active * {
    color: #ffffff !important;
}
#mcq-container .mcq-option-btn.mcq-opt-correct .mcq-letter-badge,
#mcq-container .mcq-option-btn.mcq-opt-correct:hover .mcq-letter-badge,
.mcq-opt-correct .mcq-letter-badge {
    background: rgba(255, 255, 255, 0.24) !important;
    border-color: rgba(255, 255, 255, 0.55) !important;
    color: #ffffff !important;
}
#mcq-container .mcq-option-btn.mcq-opt-wrong,
#mcq-container .mcq-option-btn.mcq-opt-wrong:hover,
#mcq-container .mcq-option-btn.mcq-opt-wrong:active,
#mcq-container .mcq-option-btn.mcq-opt-wrong:focus,
.mcq-opt-wrong {
    background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%) !important;
    background-color: #dc2626 !important;
    border-color: #fca5a5 !important;
    color: #ffffff !important;
}
#mcq-container .mcq-option-btn.mcq-opt-wrong *,
#mcq-container .mcq-option-btn.mcq-opt-wrong:hover *,
#mcq-container .mcq-option-btn.mcq-opt-wrong:active * {
    color: #ffffff !important;
}
#mcq-container .mcq-option-btn.mcq-opt-wrong .mcq-letter-badge,
#mcq-container .mcq-option-btn.mcq-opt-wrong:hover .mcq-letter-badge,
.mcq-opt-wrong .mcq-letter-badge {
    background: rgba(255, 255, 255, 0.22) !important;
    border-color: rgba(255, 255, 255, 0.5) !important;
    color: #ffffff !important;
}
/* منع بقاء تأثير اللمس/التمرير عالقاً على الخيارات المعطلة أو على الجوال والآيباد */
#mcq-container .mcq-option-btn:disabled:not(.mcq-opt-correct):not(.mcq-opt-wrong):hover,
#mcq-container .mcq-option-btn:disabled:not(.mcq-opt-correct):not(.mcq-opt-wrong):active {
    background: var(--bg-secondary) !important;
    border-color: var(--border-color) !important;
    color: var(--text-main) !important;
}
#mcq-container .mcq-option-btn:disabled:not(.mcq-opt-correct):not(.mcq-opt-wrong):hover .mcq-letter-badge {
    background: rgba(207, 169, 107, 0.14) !important;
    border-color: var(--border-color) !important;
    color: var(--gold-bright) !important;
}
.mcq-opt-correct .mcq-status-icon,
.mcq-opt-wrong .mcq-status-icon {
    opacity: 1;
    transform: scale(1);
}
@keyframes mcqCorrectPulse {
    0% { transform: scale(1); }
    45% { transform: scale(1.012); }
    100% { transform: scale(1); }
}

/* انتقال ناعم بين الأسئلة (150ms) وكشف سلس لصندوق الإجابة */
.station-swap-anim { animation: stationSwapIn 0.15s ease-out; }
@keyframes stationSwapIn {
    from { opacity: 0.25; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
}
.answer-reveal-anim { animation: answerSmoothExpand 0.18s ease-out; }
@keyframes answerSmoothExpand {
    from { opacity: 0; transform: translateY(-5px); }
    to { opacity: 1; transform: translateY(0); }
}

/* هياكل تحميل نابضة خفيفة (Skeleton Loaders) */
.med26-skel {
    background: rgba(148, 163, 184, 0.16);
    border-radius: 10px;
    animation: skelPulse 1.1s ease-in-out infinite;
}
body.light-mode .med26-skel { background: rgba(100, 116, 139, 0.2); }
@keyframes skelPulse {
    0%, 100% { opacity: 0.45; }
    50% { opacity: 0.9; }
}

/* أدوات العينة والعدسة وتكبير العينات (Pinch-to-Zoom) */
#magnifier-lens {
    position: absolute; width: 150px; height: 150px; border-radius: 50%;
    border: 3px solid #ebd2a4;
    box-shadow: 0 0 25px rgba(0,0,0,0.85), inset 0 0 12px rgba(207,169,107,0.4);
    pointer-events: none; display: none; z-index: 30;
    background-repeat: no-repeat; background-color: #141210;
}
.enhanced-slide-lvl1 { filter: contrast(1.28) brightness(1.08) saturate(1.22); }
.enhanced-slide-lvl2 { filter: contrast(1.5) brightness(1.14) saturate(1.35); }

#zoom-stage {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    touch-action: none;
}
#zoom-img {
    transform-origin: center center;
    transition: transform 0.12s ease-out;
    user-select: none;
    -webkit-user-drag: none;
    touch-action: none;
    cursor: grab;
}
#zoom-img.zoom-dragging {
    transition: none !important;
    cursor: grabbing;
}

/* خريطة المحطات ووضع التركيز Zen Mode */
#station-navigator-bar { scrollbar-width: thin; scrollbar-color: var(--gold-primary) transparent; }
#station-navigator-bar::-webkit-scrollbar { height: 5px; }
#station-navigator-bar::-webkit-scrollbar-thumb { background: var(--gold-primary); border-radius: 999px; }

.st-nav-box {
    min-width: 32px; height: 32px; border-radius: 9px; font-size: 12px; font-weight: 900;
    display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    user-select: none; border: 1.5px solid var(--border-color);
    background: var(--bg-secondary); color: var(--text-muted);
}
.st-nav-box.nav-current {
    border-color: var(--gold-bright) !important;
    box-shadow: 0 0 0 2px rgba(235, 210, 164, 0.45);
    color: var(--gold-bright);
}
.st-nav-box.nav-correct {
    background: linear-gradient(135deg, #059669 0%, #10b981 100%) !important;
    border-color: #6ee7b7 !important; color: #ffffff !important;
}
.st-nav-box.nav-wrong {
    background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%) !important;
    border-color: #fca5a5 !important; color: #ffffff !important;
}

body.med26-zen-mode { background-color: #070605 !important; }
body.med26-zen-mode #main-header,
body.med26-zen-mode footer,
body.med26-zen-mode #cinematic-fog-stage,
body.med26-zen-mode #bg-Stage,
body.med26-zen-mode #ai-floating-btn,
body.med26-zen-mode #med26-pomo-widget,
body.med26-zen-mode #dhikr-banner-trainer,
body.med26-zen-mode #live-cohort-toast { display: none !important; }
body.med26-zen-mode main { max-width: 100% !important; padding-top: 1.25rem !important; }

/* إشعارات عائمة صغيرة ثابتة لا تحرّك صفحة الأسئلة إطلاقاً */
#smart-mistake-toast,
#srs-toast,
#timeout-toast {
    position: fixed !important;
    left: 50% !important;
    transform: translateX(-50%) !important;
    z-index: 140 !important;
    width: auto !important;
    max-width: min(92vw, 480px) !important;
    margin: 0 !important;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55) !important;
}
#smart-mistake-toast { bottom: 22px !important; }
#srs-toast, #timeout-toast { top: 18px !important; }
@media (max-width: 767px) {
    #smart-mistake-toast { bottom: 72px !important; }
}

/* المناضل AI ولوحة المتصدرين ونبض الدفعة */
#ai-tutor-drawer { transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1); }
#ai-tutor-drawer.drawer-closed { transform: translateX(-105%); }
.ai-msg-bubble { background: rgba(207, 169, 107, 0.14); border: 1px solid rgba(207, 169, 107, 0.4); border-radius: 18px 18px 4px 18px; }
.user-msg-bubble { background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 18px 18px 18px 4px; }
#mic-btn { display: none !important; }

.rank-1-fx { background: linear-gradient(135deg, rgba(107, 33, 168, 0.55) 0%, rgba(168, 85, 247, 0.25) 100%) !important; color: #f3e8ff !important; border-color: #c084fc !important; }
.rank-2-fx { background: linear-gradient(135deg, rgba(180, 83, 9, 0.4) 0%, rgba(245, 158, 11, 0.18) 100%) !important; border-color: #fbbf24 !important; color: #fef3c7 !important; }
.rank-3-fx { background: linear-gradient(135deg, rgba(3, 105, 161, 0.4) 0%, rgba(56, 189, 248, 0.18) 100%) !important; border-color: #38bdf8 !important; color: #e0f2fe !important; }

#live-cohort-toast {
    position: fixed; top: 78px; left: 16px; z-index: 95; max-width: 340px;
    transform: translateX(-130%); opacity: 0;
    transition: transform 0.3s ease, opacity 0.25s ease;
}
#live-cohort-toast.toast-visible { transform: translateX(0); opacity: 1; }

/* الشريط المتحرك السفلي */
.footer-marquee-wrap {
    width: 100%; max-width: 100vw; overflow: hidden; contain: layout paint;
    background: linear-gradient(90deg, rgba(20, 18, 16, 0.96) 0%, rgba(44, 38, 30, 0.88) 50%, rgba(20, 18, 16, 0.96) 100%);
    border-top: 1.5px solid rgba(207, 169, 107, 0.4);
    border-bottom: 1.5px solid rgba(207, 169, 107, 0.4);
    padding: 10px 0; direction: ltr;
}
body.light-mode .footer-marquee-wrap {
    background: linear-gradient(90deg, #ebe5d8 0%, #dfd5c3 50%, #ebe5d8 100%);
}
body.amoled-mode .footer-marquee-wrap {
    background: #050507;
}
.footer-marquee-track { display: flex; width: max-content; animation: scrollRightToLeft 62s linear infinite; }
.footer-marquee-wrap:hover .footer-marquee-track { animation-play-state: paused; }
@keyframes scrollRightToLeft { 0% { transform: translateX(-50%); } 100% { transform: translateX(0%); } }
.footer-marquee-track > div > span:not([dir="ltr"]) {
    direction: rtl;
    unicode-bidi: isolate;
    display: inline-flex;
    align-items: center;
    gap: 5px;
}

/* تحسين الأداء والطباعة */
#atlas-grid > div { content-visibility: auto; contain-intrinsic-size: 340px; }
.page-route-enter { animation: routePageFadeIn 0.2s ease forwards; }
@keyframes routePageFadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
@keyframes popStreak { 0% { transform: scale(0.88); } 50% { transform: scale(1.06); } 100% { transform: scale(1); } }
.streak-anim { animation: popStreak 0.28s ease-out; }

#print-pdf-container { display: none; }
@media print {
    body * { visibility: hidden; }
    #print-pdf-container, #print-pdf-container * { visibility: visible; }
    #print-pdf-container { display: block !important; position: absolute; left: 0; top: 0; width: 100%; background: #fff !important; color: #000 !important; padding: 15px; }
    .print-station-box { page-break-inside: avoid; border: 2px solid #b88f4d !important; border-radius: 14px; padding: 14px; margin-bottom: 16px; background: #fdfbf7 !important; color: #111 !important; }
}

/* شريط التنقّل السفلي الثابت داخل شاشة الأسئلة للجوال والآيباد + منع تحرك الصفحة للأسفل عند الضغط على الإجابة */
html, body, #view-trainer, #view-trainer * {
    overflow-anchor: none !important;
}

/* تثبيت شارة السلسلة (Streak) كشريط عائم علوي حتى لا تدفع بطاقة السؤال للأسفل عند ظهورها أو اختفائها */
#streak-badge {
    position: fixed !important;
    top: 10px !important;
    left: 50% !important;
    transform: translateX(-50%) !important;
    z-index: 75 !important;
    pointer-events: none !important;
    white-space: nowrap !important;
    backdrop-filter: blur(10px) !important;
    -webkit-backdrop-filter: blur(10px) !important;
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45) !important;
}

#mobile-trainer-sticky-bar {
    display: none;
    padding-bottom: max(10px, env(safe-area-inset-bottom));
}

@media (max-width: 1279px) {
    body.in-trainer-view #mobile-trainer-sticky-bar:not(.hidden) {
        display: flex !important;
    }
    body.in-trainer-view {
        padding-bottom: 92px !important;
    }
    body.in-trainer-view #ai-floating-btn,
    body.in-trainer-view #med26-pomo-widget {
        bottom: 76px !important;
    }
    body.in-trainer-view #smart-mistake-toast {
        bottom: 78px !important;
    }
    #station-card-nav-btns {
        display: none !important;
    }
}

html.is-ipad-or-touch body.in-trainer-view #mobile-trainer-sticky-bar:not(.hidden) {
    display: flex !important;
}
html.is-ipad-or-touch body.in-trainer-view {
    padding-bottom: 92px !important;
}
html.is-ipad-or-touch body.in-trainer-view #ai-floating-btn,
html.is-ipad-or-touch body.in-trainer-view #med26-pomo-widget {
    bottom: 76px !important;
}
html.is-ipad-or-touch body.in-trainer-view #smart-mistake-toast {
    bottom: 78px !important;
}
html.is-ipad-or-touch #station-card-nav-btns {
    display: none !important;
}

/* استجابة الجوال والآيباد + تصغير الأزرار العائمة لتحرير مساحة القراءة */
@media (max-width: 1023px) { #top-dhikr-pill { display: none !important; } }
@media (max-width: 767px) {
    body { padding-bottom: 66px !important; }
    body.in-trainer-view { padding-bottom: 84px !important; }
    #top-user-badge { padding: 4px 8px !important; font-size: 11px !important; }
    #top-user-badge span:last-child { display: none !important; }
    #mobile-top-nav-row {
        order: 99 !important;
        flex-basis: 100% !important;
        width: 100% !important;
    }
    #mobile-top-nav { scrollbar-width: none; }
    #mobile-top-nav::-webkit-scrollbar { display: none; }

    /* تحويل الزرين العائمين لأيقونتين دائريتين مصغّرتين على الجوال */
    #ai-floating-btn {
        width: 44px !important;
        height: 44px !important;
        padding: 0 !important;
        border-radius: 9999px !important;
        justify-content: center !important;
        bottom: 14px !important;
        left: 10px !important;
        z-index: 45 !important;
    }
    #ai-floating-btn .ai-btn-label { display: none !important; }

    #med26-pomo-widget {
        bottom: 14px !important;
        right: 10px !important;
        z-index: 45 !important;
    }
    #pomo-collapsed {
        width: 44px !important;
        height: 44px !important;
        padding: 0 !important;
        justify-content: center !important;
        gap: 0 !important;
        flex-direction: column !important;
    }
    #pomo-collapsed .pomo-mob-hide,
    #pomo-quick-dismiss-btn { display: none !important; }
    #pomo-mini-time {
        font-size: 9px !important;
        line-height: 1 !important;
        margin-top: 1px;
    }

    /* رفع الأيقونتين تلقائياً فوق شريط التنقل السفلي أثناء حل الأسئلة */
    body.in-trainer-view #ai-floating-btn,
    body.in-trainer-view #med26-pomo-widget {
        bottom: 70px !important;
    }

    #custom-subjects { grid-template-columns: 1fr !important; }
    #f2-checklist-modal table { min-width: 680px !important; }
}

/* ================= تنظيم وتوسيط الشريط الأساسي في صفّين ================= */
#main-header > div {
    max-width: 1380px !important;
    width: 96% !important;
    margin-left: auto !important;
    margin-right: auto !important;
    padding-left: 12px !important;
    padding-right: 12px !important;
}

@media (min-width: 768px) {
    #main-header > div {
        justify-content: center !important;
        align-items: center !important;
        column-gap: 14px !important;
        row-gap: 9px !important;
    }
    #desktop-nav-row {
        order: 99 !important;
        flex-basis: 100% !important;
        width: 100% !important;
        display: flex !important;
        justify-content: center !important;
    }
}

/* ================= ملء الشاشة للمحتوى الرئيسي والأسئلة والفوتر ================= */
main,
footer > div:last-child {
    max-width: 100% !important;
    width: 100% !important;
    padding-left: 14px !important;
    padding-right: 14px !important;
}

@media (min-width: 1024px) {
    main,
    footer > div:last-child {
        padding-left: 24px !important;
        padding-right: 24px !important;
    }
}

/* تمديد بانر الرئيسية وتقرير النتيجة والـ Checklist لملء العرض */
#bento-hero-upgraded > .max-w-2xl {
    max-width: none !important;
    flex: 1 1 0%;
}
#view-report > .app-card { max-width: 100% !important; }
#f2-checklist-modal > div { max-width: 98vw !important; }

/* عرض 4 بطاقات في الصف للأطلس على الشاشات العريضة */
@media (min-width: 1536px) {
    #atlas-grid { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
}
/* ================= تثبيت شريط الأذكار ومنع اهتزاز الهيدر والصفحة ================= */
.live-dhikr-text {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
}
#top-dhikr-pill {
    width: 265px !important;
    min-width: 265px !important;
    max-width: 265px !important;
    height: 36px !important;
    flex: 0 0 265px !important;
    overflow: hidden !important;
}
@media (min-width: 1380px) {
    #top-dhikr-pill {
        width: 310px !important;
        min-width: 310px !important;
        max-width: 310px !important;
        flex: 0 0 310px !important;
    }
}
@media (max-width: 1219px) {
    #top-dhikr-pill { display: none !important; }
}

/* حماية زر "موافق" في شاشة التحذير أثناء الوضع الفاتح */
#disclaimer-modal button,
body.light-mode #disclaimer-modal button,
body.light-mode #disclaimer-modal .text-white {
    color: #ffffff !important;
}

/* ================= وضع AMOLED الموحّد: هوية أسود وأبيض متناسقة بالكامل ================= */
html body[data-track="theory"].amoled-mode {
    --bg-main: #000000 !important;
    --bg-secondary: #0a0a0c !important;
    --bg-card: #0d0d10 !important;
    --text-main: #ffffff !important;
    --text-muted: #a1a1aa !important;
    --gold-bright: #ffffff !important;
    --gold-primary: #e4e4e7 !important;
    --border-color: rgba(255, 255, 255, 0.16) !important;
    --watermark-opacity: 0.04 !important;
    background-color: #000000 !important;
    background-image: none !important;
    background-attachment: fixed !important;
}

html body.amoled-mode #main-header,
html body[data-track="theory"].amoled-mode #main-header {
    background-color: rgba(4, 4, 6, 0.80) !important;
    border-bottom-color: rgba(255, 255, 255, 0.16) !important;
}

html body.amoled-mode .app-card,
html body[data-track="theory"].amoled-mode .app-card {
    background-color: rgba(11, 11, 14, 0.90) !important;
    border-color: rgba(255, 255, 255, 0.15) !important;
    box-shadow: 0 12px 30px -12px rgba(0, 0, 0, 0.90) !important;
}

html body.amoled-mode .gamemode-card,
html body[data-track="theory"].amoled-mode .gamemode-card {
    background: linear-gradient(145deg, #131317 0%, #070709 100%) !important;
    border-color: rgba(255, 255, 255, 0.18) !important;
}

/* شريط التنقل والقوائم بالأسود الفحمي وحدود بيضاء نظيفة */
html body.amoled-mode #desktop-main-nav,
html body.amoled-mode #mobile-top-nav,
html body[data-track="theory"].amoled-mode #desktop-main-nav,
html body[data-track="theory"].amoled-mode #mobile-top-nav {
    background: rgba(12, 12, 15, 0.88) !important;
    border-color: rgba(255, 255, 255, 0.22) !important;
    box-shadow: 0 6px 20px -8px rgba(0, 0, 0, 0.85) !important;
}

html body.amoled-mode #my-tools-menu,
html body.amoled-mode #mob-tools-menu,
html body[data-track="theory"].amoled-mode #my-tools-menu,
html body[data-track="theory"].amoled-mode #mob-tools-menu {
    background: rgba(10, 10, 13, 0.92) !important;
    border-color: rgba(255, 255, 255, 0.28) !important;
}

html body.amoled-mode #ai-tutor-drawer,
html body[data-track="theory"].amoled-mode #ai-tutor-drawer {
    background: #09090b !important;
    border-color: rgba(255, 255, 255, 0.24) !important;
}

html body.amoled-mode #my-tools-menu button:hover,
html body.amoled-mode #mob-tools-menu button:hover,
html body.amoled-mode #my-tools-menu a:hover,
html body.amoled-mode #mob-tools-menu a:hover,
html body[data-track="theory"].amoled-mode #my-tools-menu button:hover,
html body[data-track="theory"].amoled-mode #mob-tools-menu button:hover,
html body[data-track="theory"].amoled-mode #my-tools-menu a:hover,
html body[data-track="theory"].amoled-mode #mob-tools-menu a:hover {
    background-color: rgba(255, 255, 255, 0.10) !important;
}

/* الأزرار الثانوية والأزرار النشطة بتباين أبيض على أسود فخم */
html body.amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong),
html body[data-track="theory"].amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong) {
    background-color: #111114 !important;
    border-color: rgba(255, 255, 255, 0.18) !important;
    color: #f4f4f5 !important;
}

html body.amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong):hover,
html body.amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong).active,
html body[data-track="theory"].amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong):hover,
html body[data-track="theory"].amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong).active {
    background: linear-gradient(135deg, #ffffff 0%, #e4e4e7 100%) !important;
    border-color: #ffffff !important;
    color: #09090b !important;
    box-shadow: 0 4px 16px rgba(255, 255, 255, 0.16) !important;
}

html body.amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong):hover *,
html body.amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong).active *,
html body[data-track="theory"].amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong):hover *,
html body[data-track="theory"].amoled-mode .pill-btn:not(.mcq-opt-correct):not(.mcq-opt-wrong).active * {
    color: #09090b !important;
}

html body.amoled-mode .gold-btn,
html body[data-track="theory"].amoled-mode .gold-btn {
    background: linear-gradient(135deg, #ffffff 0%, #e4e4e7 100%) !important;
    color: #09090b !important;
    box-shadow: 0 6px 20px rgba(255, 255, 255, 0.18) !important;
}

html body.amoled-mode .gold-btn *,
html body[data-track="theory"].amoled-mode .gold-btn * {
    color: #09090b !important;
}

html body.amoled-mode .gold-btn:hover,
html body.amoled-mode .gold-btn:active,
html body[data-track="theory"].amoled-mode .gold-btn:hover,
html body[data-track="theory"].amoled-mode .gold-btn:active {
    background: linear-gradient(135deg, #ffffff 0%, #f4f4f5 100%) !important;
    color: #000000 !important;
    box-shadow: 0 8px 24px rgba(255, 255, 255, 0.26) !important;
}

/* توحيد شارات الأذكار والهايلايت وشريط التقدّم وبطاقة النتيجة مع الأسود والأبيض */
html body.amoled-mode #top-dhikr-pill,
html body[data-track="theory"].amoled-mode #top-dhikr-pill {
    background-color: rgba(255, 255, 255, 0.06) !important;
    border-color: rgba(255, 255, 255, 0.22) !important;
    color: #ffffff !important;
}

html body.amoled-mode #home-adhkar-oasis,
html body[data-track="theory"].amoled-mode #home-adhkar-oasis {
    border-color: rgba(255, 255, 255, 0.20) !important;
}

html body.amoled-mode .kw-highlight,
html body[data-track="theory"].amoled-mode .kw-highlight {
    background: rgba(255, 255, 255, 0.12) !important;
    color: #ffffff !important;
    border-color: rgba(255, 255, 255, 0.30) !important;
}

html body.amoled-mode .ai-msg-bubble,
html body[data-track="theory"].amoled-mode .ai-msg-bubble {
    background: rgba(255, 255, 255, 0.07) !important;
    border-color: rgba(255, 255, 255, 0.22) !important;
}

html body.amoled-mode #trainer-top-progress-bar,
html body[data-track="theory"].amoled-mode #trainer-top-progress-bar {
    background: linear-gradient(90deg, #a1a1aa 0%, #ffffff 100%) !important;
}

html body.amoled-mode .st-nav-box.nav-current,
html body[data-track="theory"].amoled-mode .st-nav-box.nav-current {
    border-color: #ffffff !important;
    color: #ffffff !important;
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.35) !important;
}

html body.amoled-mode #mcq-container .mcq-option-btn:not(:disabled):hover .mcq-letter-badge,
html body[data-track="theory"].amoled-mode #mcq-container .mcq-option-btn:not(:disabled):hover .mcq-letter-badge {
    background: rgba(9, 9, 11, 0.14) !important;
    border-color: rgba(9, 9, 11, 0.32) !important;
    color: #09090b !important;
}

html body.amoled-mode footer,
html body[data-track="theory"].amoled-mode footer {
    background-color: #040406 !important;
    border-top-color: rgba(255, 255, 255, 0.16) !important;
}

html body.amoled-mode .footer-marquee-wrap,
html body[data-track="theory"].amoled-mode .footer-marquee-wrap {
    background: linear-gradient(90deg, #000000 0%, #0f0f12 50%, #000000 100%) !important;
    border-color: rgba(255, 255, 255, 0.16) !important;
}

html body.amoled-mode #mobile-trainer-sticky-bar,
html body[data-track="theory"].amoled-mode #mobile-trainer-sticky-bar {
    background-color: rgba(5, 5, 7, 0.84) !important;
    border-top-color: rgba(255, 255, 255, 0.18) !important;
}

html body.amoled-mode #luxury-score-card,
html body[data-track="theory"].amoled-mode #luxury-score-card {
    background: linear-gradient(145deg, #141418 0%, #050507 55%, #111115 100%) !important;
    border-color: rgba(255, 255, 255, 0.45) !important;
}


/* ================= تأثير الزجاج المصقول (Glassmorphism) للهيدر وقائمة أدواتي والشريط السفلي ================= */
#main-header,
#my-tools-menu,
#mob-tools-menu,
#mobile-trainer-sticky-bar {
    backdrop-filter: blur(12px) saturate(135%) !important;
    -webkit-backdrop-filter: blur(12px) saturate(135%) !important;
}

html body:not(.light-mode):not(.amoled-mode):not([data-track="theory"]) #main-header,
html body:not(.light-mode):not(.amoled-mode):not([data-track="theory"]) #mobile-trainer-sticky-bar {
    background-color: rgba(30, 27, 23, 0.78) !important;
}
html body:not(.light-mode):not(.amoled-mode):not([data-track="theory"]) #my-tools-menu,
html body:not(.light-mode):not(.amoled-mode):not([data-track="theory"]) #mob-tools-menu {
    background-color: rgba(36, 32, 27, 0.84) !important;
}

html body[data-track="theory"]:not(.light-mode):not(.amoled-mode) #main-header,
html body[data-track="theory"]:not(.light-mode):not(.amoled-mode) #mobile-trainer-sticky-bar {
    background-color: rgba(36, 11, 16, 0.76) !important;
}
html body[data-track="theory"]:not(.light-mode):not(.amoled-mode) #my-tools-menu,
html body[data-track="theory"]:not(.light-mode):not(.amoled-mode) #mob-tools-menu {
    background-color: rgba(44, 14, 20, 0.84) !important;
}



html body.light-mode #main-header,
html body.light-mode #mobile-trainer-sticky-bar {
    background-color: rgba(245, 241, 232, 0.80) !important;
}
html body.light-mode #my-tools-menu,
html body.light-mode #mob-tools-menu {
    background-color: rgba(255, 255, 255, 0.86) !important;
}
html body[data-track="theory"].light-mode #main-header,
html body[data-track="theory"].light-mode #mobile-trainer-sticky-bar {
    background-color: rgba(253, 232, 235, 0.80) !important;
}

/* ================= تفاعل إطار بطاقة السؤال (#station-card) مع سلسلة الإجابات (Streak 5 / 10 / 15) ================= */
#station-card {
    transition: background-color 0.2s ease, border-color 0.35s ease, box-shadow 0.45s ease !important;
}
html body #station-card.streak-glow-1 {
    border-color: rgba(16, 185, 129, 0.78) !important;
    box-shadow: 0 0 0 1px rgba(52, 211, 153, 0.35), 0 0 28px -4px rgba(16, 185, 129, 0.42), 0 14px 32px -10px rgba(0, 0, 0, 0.5) !important;
}
html body #station-card.streak-glow-2 {
    border-color: rgba(245, 158, 11, 0.88) !important;
    box-shadow: 0 0 0 1.5px rgba(251, 191, 36, 0.45), 0 0 36px -2px rgba(245, 158, 11, 0.50), 0 14px 34px -10px rgba(0, 0, 0, 0.55) !important;
    animation: streakGoldPulse 2.8s ease-in-out infinite alternate;
}
html body #station-card.streak-glow-3 {
    border-color: rgba(168, 85, 247, 0.92) !important;
    box-shadow: 0 0 0 2px rgba(192, 132, 252, 0.52), 0 0 42px 0px rgba(168, 85, 247, 0.56), 0 0 70px -12px rgba(232, 121, 249, 0.38) !important;
    animation: streakVioletPulse 2.4s ease-in-out infinite alternate;
}
@keyframes streakGoldPulse {
    0%   { box-shadow: 0 0 0 1.5px rgba(251, 191, 36, 0.38), 0 0 28px -4px rgba(245, 158, 11, 0.42), 0 14px 34px -10px rgba(0, 0, 0, 0.55); }
    100% { box-shadow: 0 0 0 2px rgba(252, 211, 77, 0.60), 0 0 42px 0px rgba(245, 158, 11, 0.62), 0 14px 34px -10px rgba(0, 0, 0, 0.55); }
}
@keyframes streakVioletPulse {
    0%   { box-shadow: 0 0 0 2px rgba(192, 132, 252, 0.44), 0 0 34px -2px rgba(168, 85, 247, 0.48), 0 0 60px -14px rgba(232, 121, 249, 0.30); }
    100% { box-shadow: 0 0 0 2.5px rgba(216, 180, 254, 0.72), 0 0 50px 2px rgba(168, 85, 247, 0.70), 0 0 80px -10px rgba(232, 121, 249, 0.48); }
}
body.no-bg-motion #station-card.streak-glow-2,
body.no-bg-motion #station-card.streak-glow-3 {
    animation: none !important;
}

/* ================= أيقونات المواد الموحّدة (SVG Subject Icons) ================= */
.subject-svg-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    vertical-align: middle;
}
.subject-svg-icon svg {
    display: block;
}


/* ================= زينة الفيروس ثلاثي الأبعاد أسفل يسار موقع العملي (تتغيّر تلقائياً مع المظهر) ================= */
html body:not([data-track="theory"]) #bg-Stage::after {
    content: "";
    position: fixed;
    left: -72px;
    bottom: -72px;
    width: clamp(250px, 31vw, 430px);
    height: clamp(250px, 31vw, 430px);
    background-image: url('data:image/webp;base64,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');
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center;
    pointer-events: none;
    z-index: 2;
    opacity: 0.58;
    filter: drop-shadow(0 0 38px rgba(207, 169, 107, 0.30));
    will-change: transform;
    transition: filter 0.35s ease, opacity 0.35s ease;
    animation: virusAmbientFloat 24s ease-in-out infinite alternate;
}

/* وضع AMOLED في العملي: يتحوّل الفيروس تلقائياً للأبيض/الفضي المتناسق مع الأسود والأبيض */
html body:not([data-track="theory"]).amoled-mode #bg-Stage::after {
    opacity: 0.50;
    filter: grayscale(1) brightness(1.18) contrast(1.14) drop-shadow(0 0 34px rgba(255, 255, 255, 0.16));
}

/* الوضع الفاتح في العملي: يتحوّل الفيروس تلقائياً لدرجة برونزية ناعمة متناسقة مع الخلفية الكريمية */
html body:not([data-track="theory"]).light-mode #bg-Stage::after {
    opacity: 0.36;
    filter: brightness(0.76) contrast(1.12) saturate(1.08) drop-shadow(0 0 24px rgba(156, 112, 44, 0.18));
}

/* شفافية خفيفة جداً للبطاقات في الوضع الداكن للعملي لإبراز حركة الخلفية والفيروس بنعومة */
html body:not([data-track="theory"]):not(.light-mode):not(.amoled-mode) .app-card {
    background-color: rgba(36, 32, 27, 0.91);
}

/* إيقاف حركة الفيروس عند تفعيل خيار «إيقاف حركة الخلفية» */
html body.no-bg-motion #bg-Stage::after {
    animation: none !important;
    will-change: auto !important;
}

@keyframes virusAmbientFloat {
    0%   { transform: translate3d(0px, 0px, 0) rotate(0deg) scale(1); }
    50%  { transform: translate3d(10px, -12px, 0) rotate(7deg) scale(1.04); }
    100% { transform: translate3d(-4px, -6px, 0) rotate(-5deg) scale(0.98); }
}

@media (max-width: 767px) {
    html body:not([data-track="theory"]) #bg-Stage::after {
        left: -62px;
        bottom: -62px;
        width: 235px;
        height: 235px;
        opacity: 0.44;
    }
    html body:not([data-track="theory"]).light-mode #bg-Stage::after {
        opacity: 0.28;
    }
}
