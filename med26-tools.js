/* ================= MED26 Unified Pro Tools & Royal Icon System (med26-tools.js) =================
   1. نظام التنبيهات ونوافذ التأكيد الموحّد (med26Toast / med26Confirm)
   2. نظام الأيقونات الملكي الفاخر (Bespoke Metallic Gradient Duotone SVG Pack — يتكيّف مع هوية كل مسار)
   3. نظام النسخ الاحتياطي ونقل التقدّم بين الأجهزة (Sync Code مضغوط + JSON + QR Code + دمج ذكي)
   4. نظام «بلّغ عن خطأ في هذا السؤال» الذكي (إرسال مباشر لقسم المراجعة في لوحة الإدارة + نسخ جاهز لـ @Med26JU_bot)
   =============================================================================================== */
(function () {
    if (window._med26ToolsLoaded) return;
    window._med26ToolsLoaded = true;

    const FB_BASE = 'https://med26-f2-ospe-default-rtdb.firebaseio.com';
    const BOT_HANDLE = '@Med26JU_bot';
    const BOT_URL = 'https://t.me/Med26JU_bot';

    const TRACK_LABELS = {
        practical: 'العملي OSPE',
        theory: 'النظري Theory',
        anki: 'بطاقات النظري (MedQuest)',
        islamic2: 'ثقافة إسلامية 2',
        ai: 'Artificial Intelligence (CSIT-101)'
    };

    function escHtml(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // ================= 1. التنبيهات ونوافذ التأكيد =================
    if (typeof window.med26Toast !== 'function') {
        window.med26Toast = function (message, tone = 'info', duration = 3800) {
            let stack = document.getElementById('med26-toast-stack');
            if (!stack) {
                stack = document.createElement('div');
                stack.id = 'med26-toast-stack';
                stack.dir = 'rtl';
                document.body.appendChild(stack);
            }
            const icons = { success: '✅', warn: '⚠️', error: '❌', info: '✦' };
            const autoTone = tone !== 'info' ? tone
                : (/✅|🎉|📋|تم|بنجاح|أحسنت|بطل/.test(message) ? 'success'
                : (/⚠️|يرجى|اختر|اكتب|فارغة|لا توجد|لم يتم|لم تُرفع/.test(message) ? 'warn'
                : (/❌|تعذر|خطأ/.test(message) ? 'error' : 'info')));
            const item = document.createElement('div');
            item.className = `med26-toast-item tone-${autoTone}`;
            const ic = document.createElement('span');
            ic.className = 'text-base shrink-0 leading-none';
            ic.textContent = icons[autoTone] || '✦';
            const tx = document.createElement('span');
            tx.className = 'flex-1 min-w-0 whitespace-pre-line';
            tx.textContent = String(message || '');
            const cl = document.createElement('button');
            cl.type = 'button';
            cl.className = 'w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-black shrink-0 inline-flex items-center justify-center transition';
            cl.textContent = '✕';
            const dismiss = () => {
                if (item._d) return;
                item._d = true;
                item.classList.add('is-leaving');
                setTimeout(() => item.remove(), 240);
            };
            cl.onclick = dismiss;
            item.appendChild(ic);
            item.appendChild(tx);
            item.appendChild(cl);
            stack.appendChild(item);
            while (stack.children.length > 3) stack.firstElementChild?.remove();
            if (window.upgradeMed26Icons) window.upgradeMed26Icons(item);
            setTimeout(dismiss, duration);
        };
    }

    if (typeof window.med26Confirm !== 'function') {
        window.med26Confirm = function (message, opts = {}) {
            return new Promise((resolve) => {
                let modal = document.getElementById('med26-confirm-modal');
                if (!modal) {
                    modal = document.createElement('div');
                    modal.id = 'med26-confirm-modal';
                    modal.dir = 'rtl';
                    document.body.appendChild(modal);
                }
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
                        <span class="w-9 h-9 rounded-xl ${opts.danger ? 'bg-rose-500/20 border border-rose-400/40 text-rose-300' : 'bg-white/5 border border-[var(--border-color)] text-[var(--gold-bright)]'} flex items-center justify-center text-base shrink-0">${opts.danger ? '🗑️' : '✦'}</span>
                        <h3 class="text-sm sm:text-base font-black text-white">${escHtml(opts.title || 'تأكيد الإجراء')}</h3>
                    </div>
                    <p class="text-xs sm:text-sm font-bold text-[var(--text-muted)] leading-relaxed"></p>
                    <div class="flex items-center justify-end gap-2 pt-2">
                        <button type="button" id="med26-cfm-cancel" class="med26-slim-pill !rounded-xl px-4 py-2 text-xs font-extrabold">${escHtml(opts.cancelText || 'إلغاء')}</button>
                        <button type="button" id="med26-cfm-ok" class="${opts.danger ? 'bg-rose-600 hover:bg-rose-500 text-white' : 'gold-btn'} rounded-xl px-5 py-2 text-xs font-black transition cursor-pointer">${escHtml(opts.confirmText || 'تأكيد')}</button>
                    </div>
                </div>`;
                modal.querySelector('p').textContent = String(message || '');
                modal.querySelector('#med26-cfm-cancel').onclick = () => finish(false);
                modal.querySelector('#med26-cfm-ok').onclick = () => finish(true);
                modal.classList.add('open');
                if (window.upgradeMed26Icons) window.upgradeMed26Icons(modal);
            });
        };
    }

    // ================= 2. أنماط الأيقونات الملكية ونوافذ الأدوات =================
    (function injectToolsStyles() {
        if (document.getElementById('med26-tools-style')) return;
        const st = document.createElement('style');
        st.id = 'med26-tools-style';
        st.textContent = `
            /* تدرّجات الأيقونات المعدنية الملكية لكل مسار */
            :root {
                --ico-g1: #fff6dc;
                --ico-g2: #e8c783;
                --ico-g3: #a67b32;
                --ico-glow: rgba(235, 210, 164, 0.34);
            }
            body[data-track="theory"]:not(.light-mode):not(.amoled-mode) {
                --ico-g1: #ffe4e6; --ico-g2: #fb7185; --ico-g3: #be123c;
                --ico-glow: rgba(251, 113, 133, 0.38);
            }
            body[data-track="anki"]:not(.light-mode):not(.amoled-mode) {
                --ico-g1: #e0f2fe; --ico-g2: #38bdf8; --ico-g3: #0284c7;
                --ico-glow: rgba(56, 189, 248, 0.38);
            }
            body[data-track="islamic2"]:not(.light-mode):not(.amoled-mode) {
                --ico-g1: #d1fae5; --ico-g2: #34d399; --ico-g3: #059669;
                --ico-glow: rgba(52, 211, 153, 0.36);
            }
            body[data-track="ai"]:not(.light-mode):not(.amoled-mode) {
                --ico-g1: #fce7f3; --ico-g2: #f472b6; --ico-g3: #db2777;
                --ico-glow: rgba(244, 114, 182, 0.38);
            }
            /* ألوان الأيقونات في الوضع الفاتح (تباين عالٍ وجواهري) */
            body.light-mode { --ico-g1: #b8842e; --ico-g2: #8c5e18; --ico-g3: #5c3b0b; --ico-glow: rgba(146, 102, 34, 0.16); }
            body[data-track="theory"].light-mode { --ico-g1: #f43f5e; --ico-g2: #be123c; --ico-g3: #881337; --ico-glow: rgba(190, 18, 60, 0.16); }
            body[data-track="anki"].light-mode { --ico-g1: #0ea5e9; --ico-g2: #0284c7; --ico-g3: #075985; --ico-glow: rgba(2, 132, 199, 0.16); }
            body[data-track="islamic2"].light-mode { --ico-g1: #10b981; --ico-g2: #059669; --ico-g3: #065f46; --ico-glow: rgba(5, 150, 105, 0.16); }
            body[data-track="ai"].light-mode { --ico-g1: #ec4899; --ico-g2: #db2777; --ico-g3: #9d174d; --ico-glow: rgba(219, 39, 119, 0.16); }
            /* ألوان الأيقونات في وضع AMOLED */
            body.amoled-mode { --ico-g1: #e4e8f0; --ico-g2: #b8bfc9; --ico-g3: #7c8492; --ico-glow: rgba(206, 212, 224, 0.18); }
            body[data-track="theory"].amoled-mode { --ico-g1: #f5c2cd; --ico-g2: #e07b91; --ico-g3: #a61c3d; --ico-glow: rgba(244, 63, 94, 0.22); }
            body[data-track="anki"].amoled-mode { --ico-g1: #cce9f9; --ico-g2: #6cb8e2; --ico-g3: #0b6ea6; --ico-glow: rgba(56, 189, 248, 0.22); }
            body[data-track="islamic2"].amoled-mode { --ico-g1: #c6f2df; --ico-g2: #5fc79c; --ico-g3: #077a53; --ico-glow: rgba(52, 211, 153, 0.22); }
            body[data-track="ai"].amoled-mode { --ico-g1: #fbd3e8; --ico-g2: #e782b7; --ico-g3: #b01f66; --ico-glow: rgba(244, 114, 182, 0.22); }

            .med26-ico {
                display: inline-flex; align-items: center; justify-content: center;
                width: 1.18em; height: 1.18em; vertical-align: -0.20em; flex-shrink: 0;
                color: var(--icon-accent, #ebd2a4);
                transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), filter 0.22s ease;
            }
            .med26-ico svg {
                width: 100%; height: 100%; display: block;
                stroke: url(#med26-ico-grad);
                filter: drop-shadow(0 0 4.5px var(--ico-glow));
            }
            .med26-ico.ico-tone-gold svg { stroke: url(#med26-ico-gold); }
            .med26-ico.ico-tone-rose svg { stroke: url(#med26-ico-rose); }
            .med26-ico.ico-tone-emerald svg { stroke: url(#med26-ico-emerald); }
            .med26-ico.ico-tone-amber svg { stroke: url(#med26-ico-amber); }
            .med26-ico.ico-tone-raw svg { stroke: currentColor; filter: none; }

            /* ضمان تباين حاد 100% فوق الأزرار الملوّنة */
            .gold-btn .med26-ico svg,
            .mq-comp-cta-btn .med26-ico svg,
            .med26-pledge-btn .med26-ico svg,
            .med26-preview-cta .med26-ico svg,
            .comp-filter-tab.is-active .med26-ico svg,
            .comp-lec-action-btn.is-primary .med26-ico svg,
            .pill-btn.active .med26-ico svg,
            .pill-btn:hover .med26-ico svg,
            .med26-editorial-row.is-active .med26-editorial-arrow .med26-ico svg,
            .comp-editorial-row.is-active .comp-row-arrow .med26-ico svg,
            .med26-tool-tab.is-active .med26-ico svg,
            .bg-emerald-600 .med26-ico svg,
            .bg-amber-600 .med26-ico svg,
            .bg-red-600 .med26-ico svg,
            .bg-rose-600 .med26-ico svg,
            .mq-srs-btn .med26-ico svg {
                stroke: currentColor !important;
                filter: none !important;
            }
            @media (max-width: 1024px), (hover: none) and (pointer: coarse) {
                .med26-ico svg { filter: none !important; }
            }

            /* نوافذ الأدوات (النسخ الاحتياطي + البلاغ الذكي) */
            #med26-backup-modal, #med26-smart-report-modal {
                position: fixed; inset: 0; z-index: 200020;
                background: rgba(5, 5, 6, 0.80);
                display: none; align-items: center; justify-content: center;
                padding: 14px; overflow-y: auto;
            }
            #med26-backup-modal.open, #med26-smart-report-modal.open { display: flex; }
            .med26-tool-panel {
                width: 100%; max-width: 540px; max-height: 92dvh; overflow-y: auto;
                border-radius: 24px; padding: 20px;
                background: linear-gradient(155deg, rgba(22, 18, 15, 0.97) 0%, rgba(10, 9, 8, 0.99) 100%);
                border: 1.5px solid var(--border-color, rgba(235, 210, 164, 0.34));
                box-shadow: 0 28px 64px -18px rgba(0, 0, 0, 0.92), inset 0 1px 0 rgba(255, 245, 220, 0.18);
                color: var(--text-main, #f7f4ef);
            }
            body[data-track="theory"]:not(.light-mode):not(.amoled-mode) .med26-tool-panel { background: linear-gradient(155deg, rgba(32, 10, 16, 0.97) 0%, rgba(14, 5, 8, 0.99) 100%); }
            body[data-track="anki"]:not(.light-mode):not(.amoled-mode) .med26-tool-panel { background: linear-gradient(155deg, rgba(11, 25, 46, 0.97) 0%, rgba(5, 12, 24, 0.99) 100%); }
            body[data-track="islamic2"]:not(.light-mode):not(.amoled-mode) .med26-tool-panel { background: linear-gradient(155deg, rgba(11, 29, 22, 0.97) 0%, rgba(5, 14, 10, 0.99) 100%); }
            body[data-track="ai"]:not(.light-mode):not(.amoled-mode) .med26-tool-panel { background: linear-gradient(155deg, rgba(31, 13, 23, 0.97) 0%, rgba(15, 6, 11, 0.99) 100%); }
            body.amoled-mode .med26-tool-panel { background: #08080b !important; }
            body.light-mode .med26-tool-panel { background: #ffffff !important; color: var(--text-main) !important; box-shadow: 0 24px 56px -18px rgba(15, 23, 42, 0.25); }
            .med26-tool-tab {
                flex: 1; padding: 8px 10px; border-radius: 12px; font-size: 12px; font-weight: 800;
                border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.04);
                color: var(--text-muted, #b5ab9a); cursor: pointer; transition: all 0.18s ease;
            }
            .med26-tool-tab.is-active {
                background: linear-gradient(135deg, var(--gold-primary, #cfa96b), var(--gold-bright, #ebd2a4));
                color: #141210 !important; border-color: transparent; font-weight: 900;
            }
            body[data-track="theory"] .med26-tool-tab.is-active,
            body[data-track="anki"] .med26-tool-tab.is-active,
            body[data-track="islamic2"] .med26-tool-tab.is-active,
            body[data-track="ai"] .med26-tool-tab.is-active { color: #ffffff !important; }
            body.light-mode .med26-tool-tab:not(.is-active) { background: rgba(15,23,42,0.05); border-color: rgba(15,23,42,0.12); color: var(--text-muted); }
            .med26-rep-chip {
                padding: 8px 11px; border-radius: 12px; font-size: 11.5px; font-weight: 800;
                border: 1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.28);
                color: var(--text-main, #f7f4ef); cursor: pointer; text-align: right;
                display: flex; align-items: center; gap: 7px; transition: all 0.16s ease;
            }
            .med26-rep-chip:hover { border-color: var(--gold-primary, #cfa96b); }
            .med26-rep-chip.is-selected {
                border-color: var(--gold-primary, #cfa96b);
                background: rgba(244, 63, 94, 0.16);
                box-shadow: 0 0 0 1px var(--gold-primary, #cfa96b) inset;
            }
            body.light-mode .med26-rep-chip { background: rgba(15,23,42,0.04); border-color: rgba(15,23,42,0.14); color: var(--text-main); }
            .med26-tool-textarea {
                width: 100%; border-radius: 14px; padding: 10px 12px; font-size: 12px; font-weight: 700;
                background: rgba(0,0,0,0.36); border: 1px solid rgba(255,255,255,0.14);
                color: var(--text-main, #f7f4ef); outline: none; resize: vertical;
            }
            .med26-tool-textarea:focus { border-color: var(--gold-primary, #cfa96b); }
            body.light-mode .med26-tool-textarea { background: #f8fafc; border-color: rgba(15,23,42,0.18); color: #0f172a; }
            .med26-report-trigger-btn {
                display: inline-flex; align-items: center; gap: 5px;
                border: 1px solid rgba(244, 63, 94, 0.42) !important;
                color: #fda4af !important;
            }
            .med26-report-trigger-btn:hover {
                background: rgba(244, 63, 94, 0.16) !important;
                border-color: rgba(251, 113, 133, 0.72) !important;
            }
            body.light-mode .med26-report-trigger-btn {
                color: #be123c !important;
                border-color: rgba(190, 18, 60, 0.34) !important;
                background: rgba(244, 63, 94, 0.07) !important;
            }
            #med26-toast-stack {
                position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
                z-index: 200050; display: flex; flex-direction: column; align-items: center;
                gap: 8px; width: min(92vw, 440px); pointer-events: none;
            }
            .med26-toast-item {
                pointer-events: auto; width: 100%; border-radius: 16px; padding: 11px 14px;
                display: flex; align-items: center; gap: 10px; font-size: 12.5px; font-weight: 800;
                color: var(--text-main, #f7f4ef);
                background: linear-gradient(145deg, rgba(22, 18, 14, 0.96) 0%, rgba(10, 9, 8, 0.98) 100%);
                border: 1px solid var(--border-color, rgba(235, 210, 164, 0.34));
                box-shadow: 0 18px 42px -12px rgba(0, 0, 0, 0.78);
            }
        `;
        document.head.appendChild(st);
    })();

    // ================= 3. حزمة الأيقونات الملكية الفاخرة (Royal Metallic Gem SVG Pack) =================
    (function initMed26LuxuryIconSystem() {
        if (window._med26IconsReady) return;
        window._med26IconsReady = true;

        function ensureSvgDefsSprite() {
            if (document.getElementById('med26-ico-sprite') || !document.body) return;
            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.id = 'med26-ico-sprite';
            svg.setAttribute('aria-hidden', 'true');
            svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
            svg.innerHTML = `<defs>
                <linearGradient id="med26-ico-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style="stop-color:var(--ico-g1, #fff6dc)"/>
                    <stop offset="52%" style="stop-color:var(--ico-g2, #e8c783)"/>
                    <stop offset="100%" style="stop-color:var(--ico-g3, #a67b32)"/>
                </linearGradient>
                <linearGradient id="med26-ico-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fff8dc"/>
                    <stop offset="48%" stop-color="#f5cf7b"/>
                    <stop offset="100%" stop-color="#b57c1f"/>
                </linearGradient>
                <linearGradient id="med26-ico-rose" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#ffe4e6"/>
                    <stop offset="50%" stop-color="#fb7185"/>
                    <stop offset="100%" stop-color="#be123c"/>
                </linearGradient>
                <linearGradient id="med26-ico-emerald" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#d1fae5"/>
                    <stop offset="50%" stop-color="#34d399"/>
                    <stop offset="100%" stop-color="#059669"/>
                </linearGradient>
                <linearGradient id="med26-ico-amber" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fef3c7"/>
                    <stop offset="50%" stop-color="#fbbf24"/>
                    <stop offset="100%" stop-color="#d97706"/>
                </linearGradient>
            </defs>`;
            document.body.insertBefore(svg, document.body.firstChild);
        }

        const TONES = {
            trophy: 'gold', crown: 'gold', medal: 'gold', starFill: 'gold', flame: 'amber',
            reportErr: 'rose', crossCircle: 'rose', warn: 'amber', check: 'emerald',
            dotGreen: 'raw', dotAmber: 'raw', dotRed: 'raw'
        };

        const PATHS = {
            portal: '<path d="M12 2.6L3 7.6h18L12 2.6z" fill="currentColor" fill-opacity="0.22"/><path d="M3 7.6h18M5.2 7.6v9.8M9.6 7.6v9.8M14.4 7.6v9.8M18.8 7.6v9.8M3 17.4h18M2 20.6h20"/><circle cx="12" cy="5.5" r="0.8" fill="currentColor" stroke="none"/>',
            home: '<path d="M4.8 10.6V19.5a1.2 1.2 0 0 0 1.2 1.2h12a1.2 1.2 0 0 0 1.2-1.2v-8.9L12 4.2 4.8 10.6z" fill="currentColor" fill-opacity="0.16"/><path d="M2.6 11.2L12 3.2l9.4 8"/><path d="M5 9.8v9.5a1.2 1.2 0 0 0 1.2 1.2h11.6a1.2 1.2 0 0 0 1.2-1.2V9.8"/><path d="M9.5 20.5v-5.2a1.2 1.2 0 0 1 1.2-1.2h2.6a1.2 1.2 0 0 1 1.2 1.2v5.2"/>',
            gear: '<circle cx="12" cy="12" r="3.1" fill="currentColor" fill-opacity="0.22"/><path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/><circle cx="12" cy="12" r="6.3" stroke-dasharray="3.4 2.1"/>',
            user: '<circle cx="12" cy="7.8" r="3.7" fill="currentColor" fill-opacity="0.20"/><path d="M4.6 20.2a7.4 7.4 0 0 1 14.8 0" fill="currentColor" fill-opacity="0.10"/>',
            cards: '<rect x="3.8" y="5.6" width="12.2" height="15.2" rx="2.6" fill="currentColor" fill-opacity="0.18"/><path d="M8.4 3h9.2A2.4 2.4 0 0 1 20 5.4v12.4"/><path d="M7.4 10.5h5M7.4 13.8h3.4"/><path d="M12.6 17.2l.8.8 1.4-1.6"/>',
            puzzle: '<rect x="3.5" y="3.5" width="7.2" height="7.2" rx="2.1" fill="currentColor" fill-opacity="0.20"/><rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2.1"/><rect x="3.5" y="13.3" width="7.2" height="7.2" rx="2.1"/><rect x="13.3" y="13.3" width="7.2" height="7.2" rx="2.1" fill="currentColor" fill-opacity="0.20"/><circle cx="7.1" cy="7.1" r="0.9" fill="currentColor" stroke="none"/><circle cx="16.9" cy="16.9" r="0.9" fill="currentColor" stroke="none"/>',
            target: '<circle cx="12" cy="12" r="8.8" fill="currentColor" fill-opacity="0.12"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4"/>',
            stopwatch: '<circle cx="12" cy="13.2" r="7.6" fill="currentColor" fill-opacity="0.16"/><path d="M12 9.2v4l2.8 1.8"/><path d="M9 2.5h6M12 2.5v3.1M17.8 6.8l1.6-1.6"/>',
            alarm: '<circle cx="12" cy="13" r="7.4" fill="currentColor" fill-opacity="0.16"/><path d="M12 9v4l2.6 1.8"/><path d="M5.4 4.4L2.8 6.8M18.6 4.4l2.6 2.4M7 19.6L5.4 21.2M17 19.6l1.6 1.6"/>',
            hourglass: '<path d="M6.2 2.8h11.6M6.2 21.2h11.6"/><path d="M7.8 2.8v3.4a4.2 4.2 0 0 0 1.8 3.4L12 11.2l2.4-1.6a4.2 4.2 0 0 0 1.8-3.4V2.8" fill="currentColor" fill-opacity="0.18"/><path d="M7.8 21.2v-3.4a4.2 4.2 0 0 1 1.8-3.4L12 12.8l2.4 1.6a4.2 4.2 0 0 1 1.8 3.4v3.4" fill="currentColor" fill-opacity="0.22"/>',
            bolt: '<path d="M13.4 2.2L4.5 13h6.4l-1.3 8.8 9.6-11h-6.4l.6-8.6z" fill="currentColor" fill-opacity="0.24"/>',
            swords: '<path d="M14.5 17.5L4.2 7.2V3.8h3.4L17.9 14.1"/><path d="M13 19l6-6M16.2 16.2l3.8 3.8M18.8 20.8l1.8-1.8"/><path d="M9.5 17.5L19.8 7.2V3.8h-3.4L6.1 14.1"/><path d="M11 19l-6-6M7.8 16.2L4 20"/>',
            atlas: '<rect x="2.8" y="4.2" width="18.4" height="15.6" rx="2.6" fill="currentColor" fill-opacity="0.14"/><circle cx="8.4" cy="9.4" r="1.7" fill="currentColor" stroke="none"/><path d="M21.2 15.2l-4.8-4.5-6.2 6-2.4-2.3-5 4.4"/>',
            flame: '<path d="M12.2 2.2c3.2 3.2 6.6 6.4 6.6 11.1a6.8 6.8 0 1 1-13.6 0c0-2.6 1.4-4.9 3.1-6.6 0 1.8 1 3 2.3 3.2-.5-2.5-.1-5.2 1.6-7.7z" fill="currentColor" fill-opacity="0.22"/><path d="M12 11.5c1.5 1.5 2.5 2.8 2.5 4.4a2.5 2.5 0 1 1-5 0c0-1.1.7-2.2 1.4-2.9" fill="currentColor" fill-opacity="0.32"/>',
            trophy: '<path d="M6.8 3.6h10.4v5.2a5.2 5.2 0 0 1-10.4 0V3.6z" fill="currentColor" fill-opacity="0.24"/><path d="M6.8 5.8H3.8v1.9a3.2 3.2 0 0 0 3 3.2M17.2 5.8h3v1.9a3.2 3.2 0 0 1-3 3.2M12 14v5.2M7.8 20.6h8.4"/><circle cx="12" cy="8.2" r="1.1" fill="currentColor" stroke="none"/>',
            medal: '<circle cx="12" cy="14.6" r="5.2" fill="currentColor" fill-opacity="0.24"/><path d="M8.2 3.2h7.6l-2.2 6.2h-3.2L8.2 3.2z" fill="currentColor" fill-opacity="0.12"/><path d="M12 12.2l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2.8-1.6z" fill="currentColor" stroke="none"/>',
            crown: '<path d="M2.8 17.4h18.4l-1.6-9.6-4.6 3.9L12 5.6l-3 6.1-4.6-3.9-1.6 9.6z" fill="currentColor" fill-opacity="0.24"/><path d="M4.2 20.4h15.6"/><circle cx="12" cy="4.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.4" cy="6.6" r="0.9" fill="currentColor" stroke="none"/><circle cx="19.6" cy="6.6" r="0.9" fill="currentColor" stroke="none"/>',
            starFill: '<path d="M12 2.6l2.8 5.7 6.3.9-4.5 4.4 1.1 6.2L12 16.8l-5.7 3 1.1-6.2-4.5-4.4 6.3-.9L12 2.6z" fill="currentColor" fill-opacity="0.34"/>',
            star: '<path d="M12 2.6l2.8 5.7 6.3.9-4.5 4.4 1.1 6.2L12 16.8l-5.7 3 1.1-6.2-4.5-4.4 6.3-.9L12 2.6z" fill="currentColor" fill-opacity="0.10"/>',
            pin: '<path d="M8.8 3.6h6.4l-1.1 5.6 3.1 2.9v1.3H6.8v-1.3l3.1-2.9-1.1-5.6z" fill="currentColor" fill-opacity="0.22"/><path d="M12 13.4V21"/>',
            flask: '<path d="M9.2 3h5.6M10.4 3v5.4l-5 8.6a2.2 2.2 0 0 0 1.9 3.3h9.4a2.2 2.2 0 0 0 1.9-3.3l-5-8.6V3" fill="currentColor" fill-opacity="0.16"/><path d="M7.5 15.2h9"/><circle cx="10.8" cy="17.6" r="0.8" fill="currentColor" stroke="none"/><circle cx="13.8" cy="16.9" r="0.6" fill="currentColor" stroke="none"/>',
            micro: '<path d="M5.8 19.6h12.4M10 19.6v-2.6M14.6 17a5.6 5.6 0 0 0-1-11"/><path d="M9.4 4.2l3.1 1.6-2.5 5-3.1-1.6 2.5-5z" fill="currentColor" fill-opacity="0.22"/><path d="M6.8 13.5h6.2"/>',
            bookOpen: '<path d="M2.5 5.4C5 4.4 9 4.4 12 6.8c3-2.4 7-2.4 9.5-1.4v13.2c-2.5-1-6.5-1-9.5 1.2-3-2.2-7-2.2-9.5-1.2V5.4z" fill="currentColor" fill-opacity="0.16"/><path d="M12 6.8v13"/>',
            books: '<rect x="3.8" y="3.8" width="4.6" height="16.4" rx="1.1" fill="currentColor" fill-opacity="0.18"/><rect x="9.4" y="5.4" width="4.6" height="14.8" rx="1.1"/><path d="M15 5l4.4 14.6"/>',
            calendar: '<rect x="3.4" y="4.8" width="17.2" height="15.8" rx="2.6" fill="currentColor" fill-opacity="0.15"/><path d="M3.4 9.6h17.2M8 2.8v3.6M16 2.8v3.6M8.4 14h.01M12 14h.01M15.6 14h.01M8.4 17.2h.01M12 17.2h.01"/>',
            clipboard: '<rect x="4.8" y="4.4" width="14.4" height="16.8" rx="2.4" fill="currentColor" fill-opacity="0.15"/><path d="M8.8 2.8h6.4v3.2H8.8V2.8zM8.8 11.4h6.4M8.8 15.2h4.4"/>',
            check: '<circle cx="12" cy="12" r="8.8" fill="currentColor" fill-opacity="0.18"/><path d="M8.3 12.2l2.4 2.5 5-5.3"/>',
            uncheck: '<rect x="4.4" y="4.4" width="15.2" height="15.2" rx="3.4" fill="currentColor" fill-opacity="0.07"/>',
            crossCircle: '<circle cx="12" cy="12" r="8.8" fill="currentColor" fill-opacity="0.18"/><path d="M9 9l6 6M15 9l-6 6"/>',
            print: '<path d="M6.4 9V3.4h11.2V9"/><rect x="3.8" y="9" width="16.4" height="7.6" rx="2.2" fill="currentColor" fill-opacity="0.16"/><path d="M7.4 14h9.2v6.6H7.4z"/>',
            doc: '<path d="M5.8 3.2h8.6l5.2 5.2v12.4H5.8z" fill="currentColor" fill-opacity="0.15"/><path d="M14.4 3.2v5.2h5.2M8.8 13h6.4M8.8 16.5h4.2"/>',
            folder: '<path d="M3.4 6.4a2 2 0 0 1 2-2h4.2l2 2.2h7a2 2 0 0 1 2 2v9.2a2 2 0 0 1-2 2H5.4a2 2 0 0 1-2-2V6.4z" fill="currentColor" fill-opacity="0.18"/>',
            search: '<circle cx="10.8" cy="10.8" r="6.8" fill="currentColor" fill-opacity="0.14"/><path d="M20 20l-4.1-4.1"/>',
            moon: '<path d="M20.2 14.4A8.4 8.4 0 1 1 9.6 3.8a6.7 6.7 0 0 0 10.6 10.6z" fill="currentColor" fill-opacity="0.22"/><circle cx="16.5" cy="6.2" r="0.8" fill="currentColor" stroke="none"/>',
            sun: '<circle cx="12" cy="12" r="4.1" fill="currentColor" fill-opacity="0.22"/><path d="M12 2.2v2.4M12 19.4v2.4M5.1 5.1l1.7 1.7M17.2 17.2l1.7 1.7M2.2 12h2.4M19.4 12h2.4M5.1 18.9l1.7-1.7M17.2 6.8l1.7-1.7"/>',
            amoled: '<circle cx="12" cy="12" r="8.6"/><path d="M12 3.4a8.6 8.6 0 0 1 0 17.2z" fill="currentColor" fill-opacity="0.85"/>',
            orbit: '<circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-28 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(28 12 12)"/>',
            soundOn: '<path d="M11 5.2L6.4 9H3.4v6h3L11 18.8V5.2z" fill="currentColor" fill-opacity="0.22"/><path d="M15.2 8.6a4.8 4.8 0 0 1 0 6.8M18.2 5.8a8.8 8.8 0 0 1 0 12.4"/>',
            soundOff: '<path d="M11 5.2L6.4 9H3.4v6h3L11 18.8V5.2z" fill="currentColor" fill-opacity="0.16"/><path d="M15.8 9.2l4.8 5.6M20.6 9.2l-4.8 5.6"/>',
            music: '<path d="M9.4 17.4V5.2l10.6-1.8v12.2"/><circle cx="7" cy="17.4" r="2.5" fill="currentColor" fill-opacity="0.22"/><circle cx="17.5" cy="15.6" r="2.5" fill="currentColor" fill-opacity="0.22"/>',
            bell: '<path d="M17.8 8.5a5.8 5.8 0 1 0-11.6 0c0 5.5-2 7.5-2 7.5h15.6s-2-2-2-7.5z" fill="currentColor" fill-opacity="0.18"/><path d="M10 19.8a2 2 0 0 0 4 0"/>',
            bellOff: '<path d="M13.7 20.5a2 2 0 0 1-3.4 0"/><path d="M6.4 6.6A5.8 5.8 0 0 0 6.2 8.5c0 5.5-2 7.5-2 7.5h11.5"/><path d="M17.8 8.5a5.8 5.8 0 0 0-8.8-5"/><path d="M3 3l18 18"/>',
            megaphone: '<path d="M4 11v2a1 1 0 0 0 1 1h2.5l7.5 4V6L7.5 10H5a1 1 0 0 0-1 1z" fill="currentColor" fill-opacity="0.18"/><path d="M18.5 9.2a4 4 0 0 1 0 5.6"/>',
            send: '<path d="M21 3.4L10.2 14.2"/><path d="M21 3.4l-6.4 17.2-3.6-7.5L3.4 9.6 21 3.4z" fill="currentColor" fill-opacity="0.20"/>',
            chat: '<path d="M20 11.4a7.5 7.5 0 0 1-7.5 7.5c-1.3 0-2.5-.3-3.6-.9L4 20l1.4-4.2A7.5 7.5 0 1 1 20 11.4z" fill="currentColor" fill-opacity="0.16"/><circle cx="9.2" cy="11.4" r="0.8" fill="currentColor" stroke="none"/><circle cx="12.2" cy="11.4" r="0.8" fill="currentColor" stroke="none"/><circle cx="15.2" cy="11.4" r="0.8" fill="currentColor" stroke="none"/>',
            /* نجمة ثمانية زخرفية إسلامية ملكية للأذكار (Rub el Hizb) */
            dhikr: '<rect x="5.4" y="5.4" width="13.2" height="13.2" rx="1.6" fill="currentColor" fill-opacity="0.16"/><rect x="5.4" y="5.4" width="13.2" height="13.2" rx="1.6" transform="rotate(45 12 12)" fill="currentColor" fill-opacity="0.14"/><circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/>',
            leaf: '<path d="M4.8 19.6c8.2 0 14.2-5.8 14.2-14V3.8h-2c-8 0-12.8 4.8-12.8 12.8v3h.6z" fill="currentColor" fill-opacity="0.20"/><path d="M4.8 19.6L14 10.4"/>',
            trash: '<path d="M4.5 7h15M9 7V4h6v3"/><path d="M6.5 7l1 13.2h9l1-13.2" fill="currentColor" fill-opacity="0.15"/><path d="M10.2 11v5.6M13.8 11v5.6"/>',
            play: '<path d="M7.2 4.8L19.4 12 7.2 19.2V4.8z" fill="currentColor" fill-opacity="0.34"/>',
            pause: '<rect x="6.2" y="4.8" width="4" height="14.4" rx="1.3" fill="currentColor" fill-opacity="0.34"/><rect x="13.8" y="4.8" width="4" height="14.4" rx="1.3" fill="currentColor" fill-opacity="0.34"/>',
            refresh: '<path d="M19.8 12a7.8 7.8 0 1 1-2.2-5.4"/><path d="M19.8 4.2v4.8H15"/>',
            shuffle: '<path d="M16 4.5h3.8v3.8M4.2 19.2L19.8 4.5M19.8 15.8v3.8H16M14.2 14.2l5.6 5.4M4.2 4.8l5 5"/>',
            rocket: '<path d="M19.2 4.8c-4.5.3-8.2 2.5-11 6l5 5c3.5-2.8 5.7-6.5 6-11z" fill="currentColor" fill-opacity="0.22"/><path d="M14.2 9.8L4.5 19.5M6.2 12.2l-2.8 1 2 2M11.8 17.8l-1 2.8-2-2"/><circle cx="14.5" cy="9.5" r="1" fill="currentColor" stroke="none"/>',
            /* شريحة ذكاء اصطناعي عصبية فاخرة (Luxury Neural Core) */
            ai: '<rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" fill-opacity="0.20"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.1" fill="currentColor" fill-opacity="0.35"/><path d="M9.2 2.8V6M14.8 2.8V6M9.2 18v3.2M14.8 18v3.2M2.8 9.2H6M2.8 14.8H6M18 9.2h3.2M18 14.8h3.2"/>',
            /* أيقونة البلاغ الذكي الملكية (Alert Shield Emblem — درع تنبيه فاخر) */
            reportErr: '<path d="M12 2.6l7.6 3.1v6c0 4.9-3.2 8.5-7.6 9.9-4.4-1.4-7.6-5-7.6-9.9v-6L12 2.6z" fill="currentColor" fill-opacity="0.22"/><path d="M12 7.8v5"/><circle cx="12" cy="16.1" r="1.1" fill="currentColor" stroke="none"/>',
            /* أيقونة النسخ الاحتياطي ونقل التقدّم بين الأجهزة (Cross-Device Sync) */
            backupSync: '<rect x="3.2" y="4.2" width="11.6" height="15.4" rx="2.4" fill="currentColor" fill-opacity="0.18"/><path d="M7.4 16.8h3.2"/><path d="M14.8 9.2h3.8a2 2 0 0 1 2 2v6.4a2 2 0 0 1-2 2h-3.8" fill="currentColor" fill-opacity="0.10"/><path d="M11.6 10.6l2.4-2.2 2.4 2.2M14 8.4v5.6"/>',
            importDown: '<path d="M12 3.6v11.6M7.6 11.2L12 15.6l4.4-4.4"/><path d="M4 16.4v2.4a1.6 1.6 0 0 0 1.6 1.6h12.8a1.6 1.6 0 0 0 1.6-1.6v-2.4" fill="currentColor" fill-opacity="0.16"/>',
            shield: '<path d="M12 2.8l7.2 2.9v6.2c0 4.6-3.1 7.9-7.2 9.3-4.1-1.4-7.2-4.7-7.2-9.3V5.7L12 2.8z" fill="currentColor" fill-opacity="0.18"/><path d="M9.1 12.1l2.1 2.1 4-4.2"/>',
            chart: '<path d="M3.8 20.2h16.4"/><rect x="5.8" y="11.6" width="3.2" height="8.6" rx="0.9" fill="currentColor" fill-opacity="0.18"/><rect x="10.4" y="6.8" width="3.2" height="13.4" rx="0.9" fill="currentColor" fill-opacity="0.28"/><rect x="15" y="9.4" width="3.2" height="10.8" rx="0.9" fill="currentColor" fill-opacity="0.18"/>',
            map: '<path d="M3.4 6.2L9 4.2l6 2 5.6-2v13.6L15 19.8l-6-2-5.6 2V6.2z" fill="currentColor" fill-opacity="0.15"/><path d="M9 4.2v13.6M15 6.2v13.6"/>',
            edit: '<path d="M16.2 3.6l4.2 4.2L8.2 20H4v-4.2L16.2 3.6z" fill="currentColor" fill-opacity="0.18"/><path d="M13.8 6l4.2 4.2"/>',
            link: '<path d="M10 13.2a4.8 4.8 0 0 0 6.8 0l2.1-2.1a4.8 4.8 0 0 0-6.8-6.8L10.8 5.6"/><path d="M14 10.8a4.8 4.8 0 0 0-6.8 0l-2.1 2.1a4.8 4.8 0 0 0 6.8 6.8l1.3-1.3"/>',
            steth: '<path d="M5.8 3.4v4.9a4.1 4.1 0 0 0 8.2 0V3.4M9.9 12.4v3.8a4.1 4.1 0 0 0 8.2 0v-2.2"/><circle cx="18.1" cy="11.8" r="2.1" fill="currentColor" fill-opacity="0.24"/>',
            order: '<path d="M9.5 6.5h10.5M9.5 12h10.5M9.5 17.5h10.5"/><circle cx="5" cy="6.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="17.5" r="1.4" fill="currentColor" stroke="none"/>',
            eye: '<path d="M2.2 12s3.8-6.2 9.8-6.2 9.8 6.2 9.8 6.2-3.8 6.2-9.8 6.2-9.8-6.2-9.8-6.2z" fill="currentColor" fill-opacity="0.14"/><circle cx="12" cy="12" r="2.9" fill="currentColor" fill-opacity="0.28"/>',
            zen: '<circle cx="12" cy="12" r="8.4" fill="currentColor" fill-opacity="0.12"/><circle cx="12" cy="12" r="3.6" fill="currentColor" fill-opacity="0.28"/>',
            lock: '<rect x="4.8" y="10.8" width="14.4" height="9.6" rx="2.4" fill="currentColor" fill-opacity="0.20"/><path d="M8.2 10.8V7.4a3.8 3.8 0 0 1 7.6 0v3.4"/><circle cx="12" cy="15.4" r="1.1" fill="currentColor" stroke="none"/>',
            key: '<circle cx="8" cy="12" r="3.6" fill="currentColor" fill-opacity="0.20"/><path d="M11.6 12h9M17.5 12v3M20 12v2.2"/>',
            bulb: '<path d="M12 2.8a6 6 0 0 0-3.5 10.8c.7.6 1 1.3 1 2.1h5c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 2.8z" fill="currentColor" fill-opacity="0.20"/><path d="M9.5 18.5h5M10.5 21h3"/>',
            warn: '<path d="M12 3L2.4 19.6h19.2L12 3z" fill="currentColor" fill-opacity="0.20"/><path d="M12 9.6v4.6"/><circle cx="12" cy="17.1" r="0.95" fill="currentColor" stroke="none"/>',
            camera: '<path d="M3.8 8.2h3.1l1.8-2.4h6.6l1.8 2.4h3.1a1.6 1.6 0 0 1 1.6 1.6v8.8a1.6 1.6 0 0 1-1.6 1.6H3.8a1.6 1.6 0 0 1-1.6-1.6V9.8a1.6 1.6 0 0 1 1.6-1.6z" fill="currentColor" fill-opacity="0.16"/><circle cx="12" cy="13.8" r="3.3" fill="currentColor" fill-opacity="0.16"/>',
            spark: '<path d="M12 2.4l2 5.6 5.6 2-5.6 2-2 5.6-2-5.6-5.6-2 5.6-2 2-5.6z" fill="currentColor" fill-opacity="0.28"/><path d="M18.6 15.4l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" fill="currentColor" stroke="none"/>',
            arrowLeft: '<path d="M19 12H5.5M11 6.5L5.5 12 11 17.5"/>',
            arrowRight: '<path d="M5 12h13.5M13 6.5L18.5 12 13 17.5"/>',
            arrowDown: '<path d="M12 5v13.5M6.5 13L12 18.5 17.5 13"/>',
            plus: '<path d="M12 5v14M5 12h14"/>',
            minus: '<path d="M5 12h14"/>',
            coffee: '<path d="M4.4 9h11.6v5.5a4.5 4.5 0 0 1-4.5 4.5H8.9a4.5 4.5 0 0 1-4.5-4.5V9z" fill="currentColor" fill-opacity="0.18"/><path d="M16 10.5h2a2 2 0 0 1 0 4h-2M8 5.2c0 1 1 1.2 1 2M12 5.2c0 1 1 1.2 1 2"/>',
            medical: '<rect x="9.4" y="3.8" width="5.2" height="16.4" rx="1.4" fill="currentColor" fill-opacity="0.22"/><rect x="3.8" y="9.4" width="16.4" height="5.2" rx="1.4" fill="currentColor" fill-opacity="0.22"/>',
            palette: '<circle cx="12" cy="12" r="8.6" fill="currentColor" fill-opacity="0.15"/><circle cx="8.6" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="12.4" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.8" cy="11.2" r="1.2" fill="currentColor" stroke="none"/>',
            diamond: '<path d="M6.2 4.2h11.6L21.8 9.8 12 20.4 2.2 9.8 6.2 4.2z" fill="currentColor" fill-opacity="0.24"/><path d="M2.2 9.8h19.6M9.2 4.2L7.8 9.8 12 20.4l4.2-10.6-1.4-5.6"/>',
            dotGreen: '<circle cx="12" cy="12" r="6.5" fill="#10b981" fill-opacity="0.28" stroke="#34d399"/><circle cx="12" cy="12" r="2.8" fill="#34d399" stroke="none"/>',
            dotAmber: '<circle cx="12" cy="12" r="6.5" fill="#f59e0b" fill-opacity="0.28" stroke="#fbbf24"/><circle cx="12" cy="12" r="2.8" fill="#fbbf24" stroke="none"/>',
            dotRed: '<circle cx="12" cy="12" r="6.5" fill="#ef4444" fill-opacity="0.28" stroke="#f87171"/><circle cx="12" cy="12" r="2.8" fill="#f87171" stroke="none"/>'
        };

        const MAP = {
            '🏛️': 'portal', '🏛': 'portal', '🏠': 'home', '⚙️': 'gear', '⚙': 'gear', '👤': 'user',
            '🃏': 'cards', '🧩': 'puzzle', '🎯': 'target', '⏱️': 'stopwatch', '⏱': 'stopwatch', '🍅': 'stopwatch',
            '⏰': 'alarm', '⏳': 'hourglass', '⚡': 'bolt', '⚔️': 'swords', '⚔': 'swords', '🖼️': 'atlas', '🖼': 'atlas',
            '🔥': 'flame', '🏆': 'trophy', '👑': 'crown', '🥇': 'medal', '🥈': 'medal', '🥉': 'medal',
            '⭐': 'starFill', '🌟': 'starFill', '☆': 'star', '📌': 'pin', '🧪': 'flask', '🔬': 'micro',
            '📖': 'bookOpen', '📚': 'books', '📅': 'calendar', '✅': 'check', '✔️': 'check', '✔': 'check',
            '☑️': 'check', '☑': 'check', '☐': 'uncheck', '❌': 'crossCircle', '🖨️': 'print', '🖨': 'print',
            '📄': 'doc', '📋': 'clipboard', '📂': 'folder', '🔍': 'search', '🌙': 'moon', '☀️': 'sun', '☀': 'sun',
            '🔆': 'sun', '🖤': 'amoled', '🌌': 'orbit', '🔊': 'soundOn', '🔇': 'soundOff', '🎵': 'music',
            '🔔': 'bell', '🔕': 'bellOff', '📢': 'megaphone', '✈️': 'send', '✈': 'send', '📤': 'send',
            '📥': 'importDown', '💬': 'chat', '📿': 'dhikr', '🤲': 'dhikr', '🕋': 'dhikr', '🌿': 'leaf',
            '🌱': 'leaf', '🤍': 'spark', '🗑️': 'trash', '🗑': 'trash', '▶️': 'play', '▶': 'play',
            '⏸️': 'pause', '⏸': 'pause', '🔄': 'refresh', '🔁': 'refresh', '♻️': 'refresh', '♻': 'refresh',
            '🔀': 'shuffle', '🚀': 'rocket', '🤖': 'ai', '🚩': 'reportErr', '🐞': 'reportErr',
            '💾': 'backupSync', '📲': 'backupSync', '🛡️': 'shield', '🛡': 'shield', '📊': 'chart',
            '🗺️': 'map', '🗺': 'map', '📝': 'edit', '✍️': 'edit', '✍': 'edit', '✏️': 'edit', '✏': 'edit',
            '🔗': 'link', '🩺': 'steth', '🔢': 'order', '👁️': 'eye', '👁': 'eye', '🧘': 'zen',
            '🔒': 'lock', '🔑': 'key', '💡': 'bulb', '⚠️': 'warn', '⚠': 'warn', '📸': 'camera',
            '✨': 'spark', '🎉': 'spark', '💪': 'bolt', '🤝': 'spark', '🎨': 'palette', '💎': 'diamond',
            '☕': 'coffee', '⚕️': 'medical', '⚕': 'medical', '➕': 'plus', '➖': 'minus', '👇': 'arrowDown',
            '🟢': 'dotGreen', '🟡': 'dotAmber', '🔴': 'dotRed',
            '⬅️': 'arrowLeft', '⬅': 'arrowLeft', '➡️': 'arrowRight', '➡': 'arrowRight'
        };

        const keys = Object.keys(MAP).sort((a, b) => b.length - a.length);
        const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const EMOJI_RE = new RegExp(keys.map(escRe).join('|'), 'g');
        const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'SVG', 'PATH', 'CODE', 'PRE']);
        const SKIP_SELECTORS = '#q-text, #q-answer, #mcq-container, #mq-q-text, #mq-ans-content, #mq-why-content, [data-med26-no-ico]';

        function makeIcoNode(name) {
            const sp = document.createElement('span');
            const tone = TONES[name] ? ` ico-tone-${TONES[name]}` : '';
            sp.className = `med26-ico${tone}`;
            sp.setAttribute('aria-hidden', 'true');
            sp.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${PATHS[name] || PATHS.spark}</svg>`;
            return sp;
        }

        function upgradeNodeTree(root) {
            if (!root) return;
            ensureSvgDefsSprite();
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            const toReplace = [];
            let n;
            while ((n = walker.nextNode())) {
                const p = n.parentElement;
                if (!p || SKIP_TAGS.has(p.tagName)) continue;
                if (p.closest(SKIP_SELECTORS) || p.closest('.med26-ico')) continue;
                const v = n.nodeValue;
                if (!v) continue;
                EMOJI_RE.lastIndex = 0;
                if (EMOJI_RE.test(v)) toReplace.push(n);
            }
            toReplace.forEach(textNode => {
                const val = textNode.nodeValue;
                if (!val || !textNode.parentNode) return;
                EMOJI_RE.lastIndex = 0;
                const frag = document.createDocumentFragment();
                let last = 0, m;
                while ((m = EMOJI_RE.exec(val)) !== null) {
                    if (m.index > last) frag.appendChild(document.createTextNode(val.slice(last, m.index)));
                    frag.appendChild(makeIcoNode(MAP[m[0]]));
                    last = m.index + m[0].length;
                }
                if (last < val.length) frag.appendChild(document.createTextNode(val.slice(last)));
                textNode.parentNode.replaceChild(frag, textNode);
            });
        }

        let _isUpgradingIco = false;
        const safeUpgradeTree = (root) => {
            if (!root || _isUpgradingIco) return;
            _isUpgradingIco = true;
            try { upgradeNodeTree(root); } finally { _isUpgradingIco = false; }
        };
        window.upgradeMed26Icons = safeUpgradeTree;

        let pendingTimer = null;
        const pendingRoots = new Set();
        const IGNORE_MUT_IDS = /^(cd-|pomo-|timer-|mq-counter|station-timer)/;
        const scheduleUpgrade = (targetNode) => {
            if (!targetNode || _isUpgradingIco) return;
            const el = targetNode.nodeType === 1 ? targetNode : targetNode.parentElement;
            if (!el || SKIP_TAGS.has(el.tagName)) return;
            if (el.id && IGNORE_MUT_IDS.test(el.id)) return;
            if (el.closest && (el.closest(SKIP_SELECTORS) || el.closest('.med26-ico'))) return;
            const txt = el.textContent || '';
            EMOJI_RE.lastIndex = 0;
            if (!EMOJI_RE.test(txt)) return;
            pendingRoots.add(el);
            if (pendingTimer) return;
            pendingTimer = setTimeout(() => {
                pendingTimer = null;
                const batch = Array.from(pendingRoots);
                pendingRoots.clear();
                for (const node of batch) {
                    if (node && node.isConnected) safeUpgradeTree(node);
                }
            }, 90);
        };

        const boot = () => {
            ensureSvgDefsSprite();
            safeUpgradeTree(document.body);
            if (typeof MutationObserver !== 'undefined' && document.body) {
                new MutationObserver(muts => {
                    if (_isUpgradingIco) return;
                    for (const m of muts) {
                        if (m.type === 'childList' && m.addedNodes.length) {
                            for (const nd of m.addedNodes) {
                                if (nd.nodeType === 1 && nd.classList && nd.classList.contains('med26-ico')) continue;
                                scheduleUpgrade(nd.nodeType === 1 ? nd : m.target);
                            }
                        } else if (m.type === 'characterData' && m.target && m.target.nodeValue) {
                            EMOJI_RE.lastIndex = 0;
                            if (EMOJI_RE.test(m.target.nodeValue)) scheduleUpgrade(m.target);
                        }
                    }
                }).observe(document.body, { childList: true, subtree: true, characterData: true });
            }
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
        else boot();
    })();

    // ================= 4. محرك النسخ الاحتياطي ونقل التقدّم بين الأجهزة (Sync Code + JSON + QR) =================
    const BACKUP_EXCLUDE_RE = /^(med26_scoreboard_cache|med26_fc_overrides_|med26_ver_|med26_cloud_cache|med26_fb_)/;
    const ARRAY_MERGE_KEYS = new Set([
        'med26_f2_mastered', 'med26_f2_mistakes', 'med26_f2_bookmarks',
        'med26_mq_mastered', 'med26_mq_mistakes', 'med26_mq_bookmarks',
        'med26_isl2_mastered', 'med26_isl2_mistakes', 'med26_isl2_bookmarks',
        'med26_ai_mastered', 'med26_ai_mistakes', 'med26_ai_bookmarks'
    ]);
    const SRS_MERGE_KEYS = new Set(['med26_mq_srs_v1', 'med26_isl2_srs_v1', 'med26_ai_srs_v1', 'med26_smart_mistakes_v1']);
    const MAX_NUM_KEYS = new Set([
        'med26_total_solved_count', 'med26_best_streak', 'med26_mq_best_streak',
        'med26_isl2_best_streak', 'med26_ai_best_streak',
        'med26_tasbeeh_1', 'med26_tasbeeh_2', 'med26_tasbeeh_3', 'med26_tasbeeh_4'
    ]);

    function collectProgressObject() {
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith('med26_') || BACKUP_EXCLUDE_RE.test(k)) continue;
            const raw = localStorage.getItem(k);
            if (raw === null || raw === '' || raw === '[]' || raw === '{}') continue;
            try { data[k] = JSON.parse(raw); } catch (e) { data[k] = raw; }
        }
        return { v: 1, app: 'MED26', exportedAt: Date.now(), data };
    }

    function summarizeBackupObj(obj) {
        const d = (obj && obj.data && typeof obj.data === 'object') ? obj.data : (obj || {});
        const arrLen = (k) => Array.isArray(d[k]) ? d[k].length : 0;
        const objLen = (k) => (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) ? Object.keys(d[k]).length : 0;
        const mastered = arrLen('med26_f2_mastered') + arrLen('med26_mq_mastered') + arrLen('med26_isl2_mastered') + arrLen('med26_ai_mastered');
        const srs = objLen('med26_mq_srs_v1') + objLen('med26_isl2_srs_v1') + objLen('med26_ai_srs_v1');
        const bookmarks = arrLen('med26_f2_bookmarks') + arrLen('med26_mq_bookmarks') + arrLen('med26_isl2_bookmarks') + arrLen('med26_ai_bookmarks');
        const mistakes = arrLen('med26_f2_mistakes') + arrLen('med26_mq_mistakes') + arrLen('med26_isl2_mistakes') + arrLen('med26_ai_mistakes');
        const cl = objLen('med26_f2_lab_checklist');
        return {
            user: d.med26_username || 'طالب MED26',
            mastered, srs, bookmarks, mistakes, checklist: cl,
            keysCount: Object.keys(d).length
        };
    }

    function bytesToB64Url(bytes) {
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function b64UrlToBytes(str) {
        let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        const bin = atob(b64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    async function encodeSyncCode(obj) {
        const json = JSON.stringify(obj);
        const rawBytes = new TextEncoder().encode(json);
        if (typeof CompressionStream === 'function') {
            try {
                const cs = new CompressionStream('deflate-raw');
                const w = cs.writable.getWriter();
                w.write(rawBytes);
                w.close();
                const compBuf = await new Response(cs.readable).arrayBuffer();
                return 'MED26Z1:' + bytesToB64Url(new Uint8Array(compBuf));
            } catch (e) {}
        }
        return 'MED26J1:' + bytesToB64Url(rawBytes);
    }

    async function decodeSyncCode(rawInput) {
        const clean = String(rawInput || '').trim();
        if (!clean) throw new Error('أدخل كود النقل أو اختر ملف JSON أولاً.');
        if (clean.startsWith('{')) {
            const parsed = JSON.parse(clean);
            if (!parsed || typeof parsed !== 'object') throw new Error('صيغة JSON غير صالحة.');
            return parsed.data ? parsed : { v: 1, app: 'MED26', data: parsed };
        }
        if (clean.startsWith('MED26Z1:')) {
            if (typeof DecompressionStream !== 'function') throw new Error('متصفحك قديم لا يدعم فك الضغط، استخدم ملف JSON بدلاً من الكود.');
            const bytes = b64UrlToBytes(clean.slice(8).replace(/\s+/g, ''));
            const ds = new DecompressionStream('deflate-raw');
            const w = ds.writable.getWriter();
            w.write(bytes);
            w.close();
            const outBuf = await new Response(ds.readable).arrayBuffer();
            const parsed = JSON.parse(new TextDecoder().decode(outBuf));
            if (!parsed || !parsed.data) throw new Error('كود النقل غير مكتمل أو تالف.');
            return parsed;
        }
        if (clean.startsWith('MED26J1:')) {
            const bytes = b64UrlToBytes(clean.slice(8).replace(/\s+/g, ''));
            const parsed = JSON.parse(new TextDecoder().decode(bytes));
            if (!parsed || !parsed.data) throw new Error('كود النقل غير مكتمل أو تالف.');
            return parsed;
        }
        throw new Error('كود غير معروف — يجب أن يبدأ بـ MED26Z1: أو MED26J1: أو يكون ملف JSON من المنصة.');
    }

    function applyImportedProgress(backupObj, mode = 'merge') {
        const incoming = (backupObj && backupObj.data && typeof backupObj.data === 'object') ? backupObj.data : {};
        if (mode === 'replace') {
            const toRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.startsWith('med26_') && !BACKUP_EXCLUDE_RE.test(k)) toRemove.push(k);
            }
            toRemove.forEach(k => localStorage.removeItem(k));
            Object.entries(incoming).forEach(([k, val]) => {
                if (!k.startsWith('med26_') || BACKUP_EXCLUDE_RE.test(k)) return;
                localStorage.setItem(k, typeof val === 'string' ? val : JSON.stringify(val));
            });
            return;
        }

        Object.entries(incoming).forEach(([k, val]) => {
            if (!k.startsWith('med26_') || BACKUP_EXCLUDE_RE.test(k)) return;
            const curRaw = localStorage.getItem(k);
            let cur = null;
            if (curRaw !== null) { try { cur = JSON.parse(curRaw); } catch (e) { cur = curRaw; } }

            if (ARRAY_MERGE_KEYS.has(k) && Array.isArray(val)) {
                const merged = Array.from(new Set([...(Array.isArray(cur) ? cur : []), ...val]));
                localStorage.setItem(k, JSON.stringify(merged));
            } else if (SRS_MERGE_KEYS.has(k) && val && typeof val === 'object' && !Array.isArray(val)) {
                const base = (cur && typeof cur === 'object' && !Array.isArray(cur)) ? { ...cur } : {};
                Object.entries(val).forEach(([cardId, rec]) => {
                    const prev = base[cardId];
                    const tNew = Number(rec?.lastReviewed || rec?.lastSeen || 0);
                    const tOld = Number(prev?.lastReviewed || prev?.lastSeen || 0);
                    if (!prev || tNew >= tOld) base[cardId] = rec;
                });
                localStorage.setItem(k, JSON.stringify(base));
            } else if (k === 'med26_f2_lab_checklist' && val && typeof val === 'object') {
                const base = (cur && typeof cur === 'object') ? { ...cur } : {};
                Object.entries(val).forEach(([labId, row]) => {
                    const prev = base[labId] || {};
                    const mergedRow = { ...prev };
                    ['study1', 'rev1', 'rev2', 'rev3', 'qs'].forEach(f => {
                        if (row && row[f]) mergedRow[f] = true;
                    });
                    if (row && row.notes && !mergedRow.notes) mergedRow.notes = row.notes;
                    base[labId] = mergedRow;
                });
                localStorage.setItem(k, JSON.stringify(base));
            } else if (MAX_NUM_KEYS.has(k)) {
                const best = Math.max(parseInt(cur || '0', 10) || 0, parseInt(val || '0', 10) || 0);
                localStorage.setItem(k, String(best));
            } else if (curRaw === null || curRaw === '' || curRaw === 'طالب MED26') {
                localStorage.setItem(k, typeof val === 'string' ? val : JSON.stringify(val));
            }
        });
    }

    function renderQuickQrBox(syncCode) {
        const wrap = document.getElementById('med26-bk-qr-box');
        if (!wrap) return;
        const importUrl = `${window.location.origin}${window.location.pathname}#sync=${encodeURIComponent(syncCode)}`;
        if (importUrl.length > 900) {
            wrap.innerHTML = `<div class="text-[11px] font-bold text-[var(--text-muted)] text-center leading-relaxed p-2">
                📊 حجم بياناتك كبير (${syncCode.length} حرفاً لاحتوائه على سجل SM-2 مفصّل) — انسخ <strong>كود النقل المختصر</strong> أو حمّل <strong>ملف JSON</strong> لنقله بضغطة زر.
            </div>`;
            return;
        }
        const qrApi = `https://api.qrserver.com/v1/create-qr-code/?size=176x176&margin=8&data=${encodeURIComponent(importUrl)}`;
        wrap.innerHTML = `<div class="flex flex-col items-center gap-2">
            <img src="${qrApi}" alt="QR Sync" class="w-40 h-40 rounded-2xl bg-white p-1.5 border border-[var(--border-color)] shadow-lg" onerror="this.parentElement.innerHTML='<span class=text-[11px]>تعذّر توليد QR بدون إنترنت — استخدم كود النقل أو ملف JSON</span>'">
            <span class="text-[10.5px] font-bold text-[var(--text-muted)]">امسح الرمز بكاميرا الجوال أو الآيباد لنقل تقدّمك مباشرة 📲</span>
        </div>`;
    }

    let _cachedSyncCode = '';
    let _parsedImportObj = null;

    window.openMed26BackupModal = async function (defaultTab = 'export') {
        let modal = document.getElementById('med26-backup-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'med26-backup-modal';
            modal.dir = 'rtl';
            modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };
            document.body.appendChild(modal);
        }

        const snap = collectProgressObject();
        const stats = summarizeBackupObj(snap);
        _cachedSyncCode = await encodeSyncCode(snap);
        _parsedImportObj = null;

        modal.innerHTML = `<div class="med26-tool-panel space-y-4 text-right" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-9 h-9 rounded-xl bg-white/5 border border-[var(--border-color)] flex items-center justify-center text-lg shrink-0">💾</span>
                    <div class="min-w-0">
                        <h3 class="text-sm sm:text-base font-black text-white truncate">النسخ الاحتياطي ونقل التقدّم</h3>
                        <p class="text-[10.5px] text-[var(--text-muted)] font-bold">انقل تقدّمك وجدول SM-2 والمفضلة بين الجوال والآيباد والكمبيوتر</p>
                    </div>
                </div>
                <button type="button" onclick="document.getElementById('med26-backup-modal').classList.remove('open')" class="med26-slim-pill !px-3 !py-1 text-xs">✕</button>
            </div>

            <div class="grid grid-cols-4 gap-2 text-center">
                <div class="bg-black/30 border border-white/10 rounded-xl p-2"><div class="text-sm font-black text-emerald-400">${stats.mastered}</div><div class="text-[9.5px] text-[var(--text-muted)] font-bold">أتقنتها</div></div>
                <div class="bg-black/30 border border-white/10 rounded-xl p-2"><div class="text-sm font-black text-[var(--gold-bright)]">${stats.srs}</div><div class="text-[9.5px] text-[var(--text-muted)] font-bold">جدول SM-2</div></div>
                <div class="bg-black/30 border border-white/10 rounded-xl p-2"><div class="text-sm font-black text-amber-300">${stats.bookmarks}</div><div class="text-[9.5px] text-[var(--text-muted)] font-bold">⭐ مفضلة</div></div>
                <div class="bg-black/30 border border-white/10 rounded-xl p-2"><div class="text-sm font-black text-rose-400">${stats.mistakes}</div><div class="text-[9.5px] text-[var(--text-muted)] font-bold">🎯 أخطائي</div></div>
            </div>

            <div class="flex gap-2">
                <button type="button" id="med26-bk-tab-export" onclick="window._switchMed26BackupTab('export')" class="med26-tool-tab ${defaultTab === 'export' ? 'is-active' : ''}">📤 تصدير / نسخ احتياطي</button>
                <button type="button" id="med26-bk-tab-import" onclick="window._switchMed26BackupTab('import')" class="med26-tool-tab ${defaultTab === 'import' ? 'is-active' : ''}">📥 استيراد من جهاز آخر</button>
            </div>

            <div id="med26-bk-pane-export" class="${defaultTab === 'export' ? '' : 'hidden'} space-y-3">
                <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-[11px] font-extrabold text-[var(--gold-bright)]">
                        <span>🔑 كود النقل المضغوط (Sync Code):</span>
                        <span class="text-[10px] text-[var(--text-muted)]" dir="ltr">${_cachedSyncCode.length} chars</span>
                    </div>
                    <textarea id="med26-bk-code-out" readonly rows="3" dir="ltr" class="med26-tool-textarea font-mono text-[10.5px]">${escHtml(_cachedSyncCode)}</textarea>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button type="button" onclick="window._copyMed26SyncCode()" class="gold-btn py-2.5 px-4 rounded-xl text-xs font-black">📋 نسخ كود النقل</button>
                    <button type="button" onclick="window._downloadMed26BackupJson()" class="med26-slim-pill !rounded-xl py-2.5 px-4 text-xs font-extrabold text-center">📄 تحميل ملف JSON</button>
                </div>
                <div class="pt-1">
                    <button type="button" onclick="window._toggleMed26QrPreview()" class="w-full med26-slim-pill !rounded-xl py-2 text-[11px] font-extrabold">📲 عرض رمز QR للمسح السريع بكاميرا الجوال/الآيباد</button>
                    <div id="med26-bk-qr-box" class="hidden mt-2.5 p-3 rounded-2xl bg-black/30 border border-white/10"></div>
                </div>
            </div>

            <div id="med26-bk-pane-import" class="${defaultTab === 'import' ? '' : 'hidden'} space-y-3">
                <div class="space-y-1.5">
                    <label class="block text-[11px] font-extrabold text-[var(--gold-bright)]">📥 الصق كود النقل (MED26Z1:...) أو حمّل ملف JSON:</label>
                    <textarea id="med26-bk-code-in" rows="3" dir="ltr" oninput="window._previewMed26ImportCode()" placeholder="MED26Z1:..." class="med26-tool-textarea font-mono text-[10.5px]"></textarea>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <label class="med26-slim-pill !rounded-xl py-2 px-3.5 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5">
                        <span>📂 اختيار ملف JSON</span>
                        <input type="file" accept=".json,application/json,text/plain" onchange="window._readMed26BackupFile(this)" class="hidden">
                    </label>
                    <div class="flex items-center gap-3 text-[11px] font-extrabold">
                        <label class="flex items-center gap-1 cursor-pointer"><input type="radio" name="med26-bk-mode" value="merge" checked><span>🔀 دمج ذكي</span></label>
                        <label class="flex items-center gap-1 cursor-pointer text-rose-300"><input type="radio" name="med26-bk-mode" value="replace"><span>♻️ استبدال</span></label>
                    </div>
                </div>
                <div id="med26-bk-import-preview" class="hidden rounded-xl p-2.5 bg-emerald-950/35 border border-emerald-500/40 text-[11px] font-bold text-emerald-200"></div>
                <button type="button" onclick="window._confirmMed26Import()" class="w-full gold-btn py-3 rounded-xl text-xs sm:text-sm font-black">✅ استعادة التقدّم الآن</button>
            </div>
        </div>`;

        modal.classList.add('open');
        if (window.upgradeMed26Icons) window.upgradeMed26Icons(modal);
    };

    window._switchMed26BackupTab = function (tab) {
        const isExp = tab === 'export';
        document.getElementById('med26-bk-pane-export')?.classList.toggle('hidden', !isExp);
        document.getElementById('med26-bk-pane-import')?.classList.toggle('hidden', isExp);
        document.getElementById('med26-bk-tab-export')?.classList.toggle('is-active', isExp);
        document.getElementById('med26-bk-tab-import')?.classList.toggle('is-active', !isExp);
    };

    window._copyMed26SyncCode = function () {
        if (!_cachedSyncCode) return;
        navigator.clipboard.writeText(_cachedSyncCode)
            .then(() => window.med26Toast('📋 تم نسخ كود النقل! افتح المنصة في جهازك الآخر واختر «استيراد» والصقه.', 'success'))
            .catch(() => {
                const ta = document.getElementById('med26-bk-code-out');
                if (ta) { ta.select(); document.execCommand('copy'); }
                window.med26Toast('📋 تم تحديد كود النقل — انسخه الآن.', 'info');
            });
    };

    window._downloadMed26BackupJson = function () {
        const snap = collectProgressObject();
        const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
        const d = new Date();
        const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `MED26_Backup_${stamp}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        window.med26Toast('✅ تم تحميل ملف النسخة الاحتياطية JSON بنجاح!', 'success');
    };

    window._toggleMed26QrPreview = function () {
        const box = document.getElementById('med26-bk-qr-box');
        if (!box) return;
        const willShow = box.classList.toggle('hidden') === false;
        if (willShow) renderQuickQrBox(_cachedSyncCode);
    };

    window._previewMed26ImportCode = async function () {
        const raw = document.getElementById('med26-bk-code-in')?.value || '';
        const prev = document.getElementById('med26-bk-import-preview');
        if (!prev) return;
        if (!raw.trim()) { prev.classList.add('hidden'); _parsedImportObj = null; return; }
        try {
            const obj = await decodeSyncCode(raw);
            _parsedImportObj = obj;
            const st = summarizeBackupObj(obj);
            prev.className = 'rounded-xl p-2.5 bg-emerald-950/35 border border-emerald-500/40 text-[11px] font-bold text-emerald-200';
            prev.innerText = `✅ نسخة صالحة (${st.user}): ${st.mastered} متقنة • ${st.srs} جدول SM-2 • ${st.bookmarks} مفضلة • ${st.mistakes} أخطاء`;
            prev.classList.remove('hidden');
        } catch (e) {
            _parsedImportObj = null;
            prev.className = 'rounded-xl p-2.5 bg-rose-950/35 border border-rose-500/40 text-[11px] font-bold text-rose-200';
            prev.innerText = `⚠️ ${e.message}`;
            prev.classList.remove('hidden');
        }
    };

    window._readMed26BackupFile = function (inp) {
        const file = inp?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const ta = document.getElementById('med26-bk-code-in');
            if (ta) { ta.value = String(reader.result || ''); window._previewMed26ImportCode(); }
        };
        reader.readAsText(file);
    };

    window._confirmMed26Import = async function () {
        const raw = document.getElementById('med26-bk-code-in')?.value || '';
        let obj = _parsedImportObj;
        if (!obj) {
            try { obj = await decodeSyncCode(raw); }
            catch (e) { window.med26Toast(`⚠️ ${e.message}`, 'warn'); return; }
        }
        const mode = document.querySelector('input[name="med26-bk-mode"]:checked')?.value || 'merge';
        applyImportedProgress(obj, mode);
        document.getElementById('med26-backup-modal')?.classList.remove('open');
        window.med26Toast('✅ تم استيراد التقدّم بنجاح! جاري تحديث الصفحة...', 'success');
        setTimeout(() => location.reload(), 900);
    };

    (function checkAutoSyncHash() {
        const h = window.location.hash || '';
        if (!h.startsWith('#sync=')) return;
        const code = decodeURIComponent(h.slice(6));
        if (!code) return;
        window.addEventListener('DOMContentLoaded', async () => {
            try {
                history.replaceState(null, '', window.location.pathname + window.location.search);
                await window.openMed26BackupModal('import');
                const ta = document.getElementById('med26-bk-code-in');
                if (ta) { ta.value = code; window._previewMed26ImportCode(); }
            } catch (e) {}
        });
    })();

    // ================= 5. زر «بلّغ عن خطأ في هذا السؤال» الذكي (لجميع المسارات الخمسة) =================
    const ERROR_TYPES = [
        { val: 'خطأ في الإجابة النموذجية', icon: '❌' },
        { val: 'خطأ في صياغة السؤال / إملاء', icon: '📝' },
        { val: 'مشكلة في الصورة / السلايد المرجعي', icon: '🖼️' },
        { val: 'خطأ في التصنيف (المادة / الدرس)', icon: '📂' }
    ];

    let _activeReportCtx = null;
    let _selectedReportType = ERROR_TYPES[0].val;

    function buildFormattedTelegramReport(ctx, errType, note) {
        const trackAr = ctx.trackLabel || TRACK_LABELS[ctx.track] || ctx.track || 'المنصة';
        const lines = [
            '🚩 بلاغ خطأ — منصة MED26',
            `• المسار: ${trackAr}`,
            `• المادة / الوحدة: ${ctx.subject || 'غير محدد'}`,
            `• المحاضرة / الدرس: ${ctx.lab || 'غير محدد'}`,
            `• رقم السؤال: #${ctx.qId}`,
            `• نوع الخطأ: ${errType}`,
            note ? `• الملاحظة: ${note}` : null,
            ctx.qSnippet ? `• مقتطف السؤال: ${String(ctx.qSnippet).slice(0, 140)}` : null
        ].filter(Boolean);
        return lines.join('\n');
    }

    window.openMed26SmartReportModal = function (ctx) {
        if (!ctx || ctx.qId === undefined || ctx.qId === null) {
            window.med26Toast('⚠️ افتح سؤالاً أو بطاقة أولاً للإبلاغ عن خطأ.', 'warn');
            return;
        }
        _activeReportCtx = ctx;
        _selectedReportType = ERROR_TYPES[0].val;

        let modal = document.getElementById('med26-smart-report-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'med26-smart-report-modal';
            modal.dir = 'rtl';
            modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };
            document.body.appendChild(modal);
        }

        const trackAr = ctx.trackLabel || TRACK_LABELS[ctx.track] || ctx.track || '';
        const chipsHtml = ERROR_TYPES.map((t, idx) => `
            <button type="button" data-rep-type="${escHtml(t.val)}" onclick="window._pickMed26ReportType(this)" class="med26-rep-chip ${idx === 0 ? 'is-selected' : ''}">
                <span>${t.icon}</span><span class="truncate">${escHtml(t.val)}</span>
            </button>`).join('');

        modal.innerHTML = `<div class="med26-tool-panel space-y-4 text-right" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-9 h-9 rounded-xl bg-rose-500/18 border border-rose-400/45 text-rose-300 flex items-center justify-center text-lg shrink-0">🐞</span>
                    <div class="min-w-0">
                        <h3 class="text-sm sm:text-base font-black text-white">بلّغ عن خطأ في هذا السؤال</h3>
                        <p class="text-[10.5px] text-[var(--text-muted)] font-bold">يُرفق تلقائياً [المسار | المادة | الدرس | رقم السؤال]</p>
                    </div>
                </div>
                <button type="button" onclick="document.getElementById('med26-smart-report-modal').classList.remove('open')" class="med26-slim-pill !px-3 !py-1 text-xs">✕</button>
            </div>

            <div class="rounded-2xl p-3 bg-black/35 border border-white/10 space-y-1.5 text-[11px] font-bold">
                <div class="flex flex-wrap items-center gap-1.5 text-[var(--gold-bright)]">
                    <span class="px-2 py-0.5 rounded-full bg-white/10">${escHtml(trackAr)}</span>
                    <span>•</span>
                    <span>${escHtml(ctx.subject || '')}</span>
                    ${ctx.lab ? `<span>•</span><span class="opacity-85">${escHtml(ctx.lab)}</span>` : ''}
                    <span class="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/35" dir="ltr">#${escHtml(ctx.qId)}</span>
                </div>
                ${ctx.qSnippet ? `<div class="text-[var(--text-muted)] line-clamp-2 text-[11px]" dir="auto">${escHtml(ctx.qSnippet)}</div>` : ''}
            </div>

            <div class="space-y-1.5">
                <div class="text-[11px] font-extrabold text-[var(--gold-bright)]">اختر نوع الخطأ:</div>
                <div id="med26-rep-chips" class="grid grid-cols-1 sm:grid-cols-2 gap-2">${chipsHtml}</div>
            </div>

            <div class="space-y-1.5">
                <label class="block text-[11px] font-extrabold text-[var(--gold-bright)]">ملاحظة إضافية (اختياري):</label>
                <textarea id="med26-rep-note" rows="2" placeholder="اكتب التصحيح الصحيح أو رقم السلايد إن أمكن..." class="med26-tool-textarea"></textarea>
            </div>

            <div class="space-y-2 pt-1">
                <button type="button" id="med26-rep-send-btn" onclick="window._submitMed26SmartReport()" class="w-full gold-btn py-3 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2">
                    <span>🐞</span><span>إرسال مباشر لقسم المراجعة في لوحة الإدارة</span>
                </button>
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" onclick="window._copyMed26SmartReport()" class="med26-slim-pill !rounded-xl py-2.5 px-3 text-xs font-extrabold text-center">📋 نسخ البلاغ كاملاً</button>
                    <a href="${BOT_URL}" target="_blank" onclick="window._copyMed26SmartReport(true)" class="med26-slim-pill !rounded-xl py-2.5 px-3 text-xs font-extrabold text-center">✈️ نسخ وفتح ${BOT_HANDLE}</a>
                </div>
            </div>
        </div>`;

        modal.classList.add('open');
        if (window.upgradeMed26Icons) window.upgradeMed26Icons(modal);
    };

    window._pickMed26ReportType = function (btn) {
        _selectedReportType = btn?.dataset?.repType || ERROR_TYPES[0].val;
        document.querySelectorAll('#med26-rep-chips .med26-rep-chip').forEach(b => {
            b.classList.toggle('is-selected', b === btn);
        });
    };

    window._copyMed26SmartReport = function (silent = false) {
        if (!_activeReportCtx) return;
        const note = (document.getElementById('med26-rep-note')?.value || '').trim();
        const text = buildFormattedTelegramReport(_activeReportCtx, _selectedReportType, note);
        navigator.clipboard?.writeText(text).then(() => {
            if (!silent) window.med26Toast(`📋 تم نسخ بيانات البلاغ كاملة! يمكنك لصقها مباشرة في ${BOT_HANDLE}.`, 'success');
        }).catch(() => {});
    };

    window._submitMed26SmartReport = async function () {
        if (!_activeReportCtx) return;
        const note = (document.getElementById('med26-rep-note')?.value || '').trim();
        const btn = document.getElementById('med26-rep-send-btn');
        if (btn) { btn.disabled = true; btn.innerText = '⏳ جاري إرسال البلاغ...'; }

        const repId = `REP_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
        const payload = {
            id: repId,
            qId: _activeReportCtx.qId,
            subject: _activeReportCtx.subject || '',
            lab: _activeReportCtx.lab || '',
            track: _activeReportCtx.track || 'practical',
            qSnippet: String(_activeReportCtx.qSnippet || '').slice(0, 160),
            errorType: _selectedReportType,
            note: note || _selectedReportType,
            studentName: localStorage.getItem('med26_username') || 'طالب MED26',
            createdAt: new Date().toLocaleString('ar-SA')
        };

        try {
            const res = await fetch(`${FB_BASE}/reports/${repId}.json`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            document.getElementById('med26-smart-report-modal')?.classList.remove('open');
            window.med26Toast('✅ وصل بلاغك مباشرة لقسم المراجعة في لوحة الإدارة، جزاك الله خيراً!', 'success');
        } catch (e) {
            window._copyMed26SmartReport(true);
            window.med26Toast(`⚠️ تعذّر الإرسال المباشر — تم نسخ البلاغ تلقائياً لحافظتك لإرساله عبر ${BOT_HANDLE}.`, 'warn');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<span>🐞</span><span>إرسال مباشر لقسم المراجعة في لوحة الإدارة</span>';
                if (window.upgradeMed26Icons) window.upgradeMed26Icons(btn);
            }
        }
    };
})();
