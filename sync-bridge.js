/* ================= MED26 Unified Cloud Sync Bridge (V8 - Practical + Theory) ================= */
(function initMed26UnifiedSyncBridge() {
    const FB_URL = (typeof FIREBASE_BASE_URL !== 'undefined')
        ? FIREBASE_BASE_URL
        : 'https://med26-f2-ospe-default-rtdb.firebaseio.com';

    const CURRENT_TRACK = (document.body.dataset.track || '').toLowerCase() === 'theory'
        || window.location.pathname.toLowerCase().includes('theory')
        ? 'theory'
        : 'practical';
    const IS_THEORY = (CURRENT_TRACK === 'theory');
    window.MED26_CURRENT_TRACK = CURRENT_TRACK;

    document.documentElement.dataset.track = CURRENT_TRACK;
    if (IS_THEORY) {
        document.body.dataset.track = 'theory';
        window.MED26_MULTIPAGE_MODE = false;
    }

    // المواد والمحاضرات المعتمدة للنظري حسب قائمة الفاينال الرسمية MED26 (6 مواد • 31 محاضرة)
    const DEFAULT_THEORY_FINAL_SUBJECTS = [
        {"id": "THEORY_PATHOLOGY", "name": "Pathology", "color": "#fb7185", "track": "theory", "era": "final", "hidden": false, "labs": ["Chronic inflammation", "Granulomatous disease: applied cases", "Healing & Repair", "Inflammation", "Hemodynamic disorders 1", "Edema & Shock", "Thrombosis, Embolism, Infarction and Shock (Hemodynamic disorders-2)", "Neoplasia", "Morphology and clinical aspects of tumors", "Spread of malignant tumors", "Nutritional Diseases (Nutritional Pathology)", "Pathogenesis of fungal infection"]},
        {"id": "THEORY_MICROBIOLOGY", "name": "Microbiology", "color": "#34d399", "track": "theory", "era": "final", "hidden": false, "labs": ["Bacterial mechanisms of antibiotic resistance", "Intro to medical parasitology", "Pathogenesis of viral infection", "Herpes virus"]},
        {"id": "THEORY_PHARMACOLOGY", "name": "Pharmacology", "color": "#f472b6", "track": "theory", "era": "final", "hidden": false, "labs": ["Aminoglycosides & Spectinomycin", "β-lactam antibiotics & other cell-wall inhibitors", "Sulfonamides, Trimethoprim & Fluoroquinolones", "Protein synthesis inhibitors", "Antifungal drugs", "Antiviral drugs", "Autacoid drugs I", "Autacoid drugs II"]},
        {"id": "THEORY_BIOCHEMISTRY", "name": "Biochemistry", "color": "#fbbf24", "track": "theory", "era": "final", "hidden": false, "labs": ["Oncogenes and Carcinogenesis", "Tumor markers", "Tumour suppressor genes"]},
        {"id": "THEORY_HISTOLOGY", "name": "Histology", "color": "#38bdf8", "track": "theory", "era": "final", "hidden": false, "labs": ["Chromosomes 1&2", "Structure of small vessels", "WBCs in health & diseases"]},
        {"id": "THEORY_PHYSIOLOGY", "name": "Physiology", "color": "#2dd4bf", "track": "theory", "era": "final", "hidden": false, "labs": ["Hemostasis"]}
    ];

    const DEFAULT_SUBJECTS = [
        { id: 'MICROBIOLOGY', name: 'MICROBIOLOGY', color: '#10b981', track: 'practical', hidden: false, labs: ['Gram-positive Bacteria', 'Gram-negative Bacteria', 'Antibiotic Susceptibility', 'Molecular Techniques', 'Laboratory Identification of Fungal Infections'] },
        { id: 'PATHOLOGY', name: 'PATHOLOGY', color: '#f43f5e', track: 'practical', hidden: false, labs: ['Cell injury & Adaptation', 'Inflammation', 'Hemodynamic Disorders', 'Neoplasia'] },
        { id: 'HISTOLOGY', name: 'HISTOLOGY', color: '#a855f7', track: 'practical', hidden: false, labs: ['Loose Connective Tissues', 'Small Blood Vessels'] },
        { id: 'SURGERY', name: 'SURGERY', color: '#0ea5e9', track: 'practical', hidden: false, labs: ['Breast Cancer'] },
        ...DEFAULT_THEORY_FINAL_SUBJECTS
    ];

    function mergeWithDefaultTheorySubjects(activeNormalized) {
        const defaults = normalizeSubjectsList(DEFAULT_THEORY_FINAL_SUBJECTS);
        const input = Array.isArray(activeNormalized) ? activeNormalized : [];
        const practicalOnly = input
            .filter(s => (s.track || 'practical') !== 'theory')
            .map(s => {
                const isMicro = String(s.name || '').trim().toLowerCase() === 'microbiology';
                const seenLabs = new Set();
                const mappedLabs = [];
                (s.labs || []).forEach(l => {
                    const copy = Object.assign({}, l);
                    if (isMicro && String(copy.name || '').trim().toLowerCase().includes('parasit')) {
                        copy.name = 'Laboratory Identification of Fungal Infections';
                    }
                    const low = String(copy.name || '').trim().toLowerCase();
                    if (low && !seenLabs.has(low)) {
                        seenLabs.add(low);
                        mappedLabs.push(copy);
                    }
                });
                return Object.assign({}, s, { labs: mappedLabs });
            });
        const cloudTheory = input.filter(s => (s.track || 'practical') === 'theory' && s.era === THEORY_ACTIVE_ERA);
        const LEGACY_THEORY_SUBS = new Set(['genetics & biochemistry']);
        const LEGACY_THEORY_LABS = new Set([
            'oncogenes', 'carcinogenesis', 'tumor suppressor', 'chromosomes 1', 'chromosomes ii',
            'bacteria and mechanism of antibiotic resistance', 'herpesviruses', 'pathogenicity of viral infections',
            'pathology of fungal infections', 'medical parasitology', 'healing and repair', 'hemodynamic disorders-1',
            'nutritional pathology', 'hemodynamic disorders-2', 'edema', 'shock', 'clinical aspects of tumours',
            'beta-lactam antibiotics', 'inhibitors of microbial protein synthesis', 'aminoglycosides',
            'sulfonamides, trimethoprim and fluoroquinolones', 'anti-viral drugs', 'autacoid drugs i-ii',
            'anti-fungal drugs', 'anti-cancer & anti-tb drugs', 'amyloidosis', 'β-lactam antibiotics & other cell-wall inhibitors ii'
        ]);
        const theoryMerged = defaults.map(defSub => {
            const cMatch = cloudTheory.find(s => s.name.trim().toLowerCase() === defSub.name.trim().toLowerCase());
            const labs = (defSub.labs || []).map(l => Object.assign({}, l));
            if (cMatch && Array.isArray(cMatch.labs)) {
                const seen = new Set(labs.map(l => l.name.trim().toLowerCase()));
                cMatch.labs.forEach(cl => {
                    const clLow = String(cl?.name || '').trim().toLowerCase();
                    if (clLow && !seen.has(clLow) && !LEGACY_THEORY_LABS.has(clLow)) {
                        labs.push(Object.assign({}, cl));
                        seen.add(clLow);
                    }
                });
            }
            return Object.assign({}, defSub, { labs });
        });
        const defSubNames = new Set(defaults.map(d => d.name.trim().toLowerCase()));
        cloudTheory.forEach(cs => {
            const csLow = cs.name.trim().toLowerCase();
            if (!defSubNames.has(csLow) && !LEGACY_THEORY_SUBS.has(csLow)) {
                theoryMerged.push(Object.assign({}, cs, { labs: (cs.labs || []).map(l => Object.assign({}, l)) }));
            }
        });
        return [...practicalOnly, ...theoryMerged];
    }

    function parseTheoryQuestionYear(q) {
        const raw = String(q?.year || q?.badgeText || '').trim();
        const m4 = raw.match(/\b(20\d{2})\b/);
        if (m4) return parseInt(m4[1], 10);
        const m2 = raw.match(/(?:^|\D)(1[89]|2\d)(?:$|\D)/);
        if (m2) return 2000 + parseInt(m2[1], 10);
        return 0;
    }

    // الترتيب الإلزامي للنظري: التجميعات أولاً تنازلياً حسب السنة (2025 -> 2020/2019)، ثم التدريبات بالترتيب
    function sortTheoryQuestionsForSession(list) {
        if (!Array.isArray(list)) return [];
        return list.map((q, idx) => ({ q, idx })).sort((a, b) => {
            const catRank = (c) => { const s = String(c || 'compilation').trim().toLowerCase(); return s === 'compilation' ? 0 : (s === 'practice' ? 1 : 2); };
            const aComp = catRank(a.q?.category);
            const bComp = catRank(b.q?.category);
            if (aComp !== bComp) return aComp - bComp;
            if (aComp === 0) {
                const ay = parseTheoryQuestionYear(a.q);
                const by = parseTheoryQuestionYear(b.q);
                if (ay !== by) return by - ay;
            }
            const ao = typeof a.q?.order === 'number' ? a.q.order : (Number(a.q?.id) || a.idx);
            const bo = typeof b.q?.order === 'number' ? b.q.order : (Number(b.q?.id) || b.idx);
            if (ao !== bo) return ao - bo;
            return a.idx - b.idx;
        }).map(x => x.q);
    }
    window.sortTheoryQuestionsForSession = sortTheoryQuestionsForSession;

    const _preloadedTheoryRefSlides = new Set();
    function preloadTheoryRefSlides(fromIdx) {
        if (!IS_THEORY || !Array.isArray(currentList)) return;
        [fromIdx + 1, fromIdx + 2].forEach(i => {
            const nq = currentList[i];
            if (!nq || !nq.refSlide || _preloadedTheoryRefSlides.has(nq.refSlide)) return;
            _preloadedTheoryRefSlides.add(nq.refSlide);
            const im = new Image(); im.decoding = 'async'; im.src = nq.refSlide;
        });
    }

    window.openTheoryRefSlide = function(src) {
        if (!src) return;
        const zImg = document.getElementById('zoom-img');
        if (zImg) {
            zImg.onerror = function() {
                this.onerror = null;
                if (typeof closeZoomModal === 'function') closeZoomModal();
                if (typeof med26Toast === 'function') med26Toast('📄 تعذر تحميل صورة السلايد المرجعي.');
            };
        }
        if (typeof openZoomModal === 'function') openZoomModal(src);
    };

    function getQuestionsArray() {
        if (typeof questionsDB !== 'undefined' && Array.isArray(questionsDB)) return questionsDB;
        window.questionsDB = window.questionsDB || [];
        return window.questionsDB;
    }

    function getLabsArray() {
        if (typeof F2_OSPE_LABS !== 'undefined' && Array.isArray(F2_OSPE_LABS)) return F2_OSPE_LABS;
        window.F2_OSPE_LABS = window.F2_OSPE_LABS || [];
        return window.F2_OSPE_LABS;
    }

    function normalizeLabObj(l) {
        return typeof l === 'string'
            ? { name: l.trim(), hidden: false }
            : { name: String(l?.name || '').trim(), hidden: !!l?.hidden };
    }

    // تصفية أسئلة ومواد الميد القديمة لقسم النظري تلقائياً بدون الحاجة للمس قاعدة البيانات (العملي لا يتأثر أبداً)
    const THEORY_ACTIVE_ERA = 'final';

    function normalizeSubjectsList(list) {
        if (!Array.isArray(list) || !list.length) return [];
        return list.map(s => ({
            id: String(s.id || s.name || '').trim(),
            name: String(s.name || '').trim(),
            color: s.color || (s.track === 'theory' ? '#e11d38' : '#10b981'),
            track: s.track || 'practical',
            era: s.era || '',
            hidden: !!s.hidden,
            labs: (Array.isArray(s.labs) ? s.labs : []).map(normalizeLabObj).filter(l => l.name)
        })).filter(s => s.name);
    }

    const ORIGINAL_CHECKLIST_SNAPSHOT = JSON.parse(JSON.stringify(getLabsArray()));
    window.MED26_ALL_SUBJECTS = normalizeSubjectsList(DEFAULT_SUBJECTS);
    window.MED26_DYNAMIC_SUBJECTS = window.MED26_ALL_SUBJECTS.filter(s => s.track === CURRENT_TRACK && !s.hidden);

    function hexToRgbTuple(hex) {
        const clean = (hex || (IS_THEORY ? '#e11d38' : '#cfa96b')).replace('#', '');
        if (clean.length !== 6) return IS_THEORY ? '225, 29, 72' : '207, 169, 107';
        return `${parseInt(clean.slice(0, 2), 16)}, ${parseInt(clean.slice(2, 4), 16)}, ${parseInt(clean.slice(4, 6), 16)}`;
    }

    function slugifyId(str) {
        return String(str || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '_').replace(/^_+|_+$/g, '') || 'item';
    }

    // أيقونات SVG موحّدة ومصغّرة لكل مادة طبية
    window.getMed26SubjectIconSvg = function(subjectName, size = 20) {
        const key = String(subjectName || '').trim().toLowerCase();
        const s = Number(size) || 20;
        let inner = '';
        if (key.includes('genet')) {
            // شريط DNA للـ Genetics
            inner = `<path d="M8 3c0 4 8 4 8 9s-8 5-8 9"/><path d="M16 3c0 4-8 4-8 9s8 5 8 9"/><line x1="9" y1="6" x2="15" y2="6"/><line x1="9.5" y1="12" x2="14.5" y2="12"/><line x1="9" y1="18" x2="15" y2="18"/>`;
        } else if (key.includes('micro')) {
            // ميكروب للـ Microbiology
            inner = `<circle cx="12" cy="12" r="5.2"/><circle cx="10.5" cy="10.8" r="1" fill="currentColor" stroke="none"/><circle cx="13.8" cy="13.2" r="0.9" fill="currentColor" stroke="none"/><line x1="12" y1="3" x2="12" y2="6.8"/><line x1="12" y1="17.2" x2="12" y2="21"/><line x1="3" y1="12" x2="6.8" y2="12"/><line x1="17.2" y1="12" x2="21" y2="12"/><line x1="5.6" y1="5.6" x2="8.3" y2="8.3"/><line x1="15.7" y1="15.7" x2="18.4" y2="18.4"/><line x1="18.4" y1="5.6" x2="15.7" y2="8.3"/><line x1="8.3" y1="15.7" x2="5.6" y2="18.4"/>`;
        } else if (key.includes('histo')) {
            // خلية بنواة للـ Histology
            inner = `<path d="M12 3.5c4.9 0 8.5 3.3 8.5 8.1 0 4.9-3.9 8.9-8.8 8.9-4.7 0-8.2-3.4-8.2-8.2 0-5 3.6-8.8 8.5-8.8z"/><circle cx="11.5" cy="12" r="3.1"/><circle cx="12" cy="11.6" r="1" fill="currentColor" stroke="none"/><circle cx="16.4" cy="9.5" r="0.8" fill="currentColor" stroke="none"/><circle cx="15.8" cy="15.5" r="0.8" fill="currentColor" stroke="none"/>`;
        } else if (key.includes('pharm')) {
            // كبسولة للـ Pharmacology
            inner = `<path d="M10.5 4.5a4.24 4.24 0 0 1 6 6l-6 6a4.24 4.24 0 0 1-6-6l6-6z"/><line x1="7.5" y1="7.5" x2="13.5" y2="13.5"/><line x1="12.2" y1="6.8" x2="14.2" y2="8.8"/>`;
        } else if (key.includes('patho')) {
            // مجهر للـ Pathology
            inner = `<path d="M6 19.5h12"/><path d="M10 19.5v-2.5"/><path d="M14.5 17a5.5 5.5 0 0 0-1-10.9"/><path d="M9.5 4.5l3 1.5-2.5 5-3-1.5 2.5-5z"/><line x1="7" y1="13.5" x2="13" y2="13.5"/>`;
        } else if (key.includes('bioch')) {
            // حلقة جزيئية للـ Biochemistry
            inner = `<polygon points="12,4 18,7.5 18,14.5 12,18 6,14.5 6,7.5"/><line x1="12" y1="4" x2="12" y2="1.8"/><line x1="18" y1="14.5" x2="20.5" y2="16"/><line x1="6" y1="14.5" x2="3.5" y2="16"/><circle cx="12" cy="11" r="2.2"/>`;
        } else if (key.includes('physio')) {
            // نبض ECG للـ Physiology
            inner = `<path d="M2.5 12h4l2.2-6 3.1 12 2.4-7.5 1.8 1.5h5.5"/>`;
        } else if (key.includes('surg')) {
            // مشرط/جراحة للـ Surgery
            inner = `<path d="M14.5 4.5l5 5-8.5 8.5-5.5 1.5 1.5-5.5 7.5-9.5z"/><line x1="12.5" y1="6.5" x2="17.5" y2="11.5"/>`;
        } else {
            // أيقونة طبية عامة للمواد الأخرى
            inner = `<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>`;
        }
        return `<span class="subject-svg-icon" aria-hidden="true"><svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></span>`;
    };

    // التحقق من أن السؤال يتبع المسار الحالي (عملي أو نظري) وغير مخفي في Draft Mode
    window.isQuestionVisibleInTrack = function(q) {
        if (!q) return false;
        const qTrack = q.track || 'practical';
        if (qTrack !== CURRENT_TRACK) return false;
        if (qTrack === 'theory' && q.era !== THEORY_ACTIVE_ERA) return false;
        const subCfg = window.MED26_ALL_SUBJECTS.find(s => (s.track || 'practical') === CURRENT_TRACK && s.name.toLowerCase() === String(q.subject || '').toLowerCase());
        if (subCfg) {
            if (subCfg.hidden) return false;
            const qLabLow = String(q.lab || '').toLowerCase().trim();
            const hiddenLabMatch = (subCfg.labs || []).find(l => l.hidden && (qLabLow === l.name.toLowerCase() || qLabLow.includes(l.name.toLowerCase()) || l.name.toLowerCase().includes(qLabLow)));
            if (hiddenLabMatch) return false;
        }
        return true;
    };
    window.isQuestionVisibleInPractical = window.isQuestionVisibleInTrack;

    // ================= 1. التنسيقات + الشاشة المحايدة + بطاقة النظري الحمراء في شاشة الاختيار =================
    function injectSharedStyles() {
        if (document.getElementById('med26-sync-v8-styles')) return;
        const style = document.createElement('style');
        style.id = 'med26-sync-v8-styles';
        style.textContent = `
            /* إخفاء نافذة الإقرار المنفصلة لأن الإقرار أصبح مدمجاً بفخامة داخل البوابة الافتتاحية بعد ستارة MED26F2 */
            #disclaimer-modal { display: none !important; opacity: 0 !important; pointer-events: none !important; }

            /* ================= البوابة الافتتاحية الفاخرة (Luxury Editorial Portal × MED26 Obsidian & Champagne Gold) ================= */
            #portal-choice-modal {
                position: fixed;
                inset: 0;
                width: 100vw;
                height: 100dvh;
                z-index: 99998;
                background-color: #090807 !important;
                color: #f7f4ef !important;
                display: none;
                flex-direction: column;
                overflow-x: hidden;
                overflow-y: auto;
                -webkit-overflow-scrolling: touch;
            }
            #portal-choice-modal.open { display: flex !important; }
            #portal-choice-modal * { box-sizing: border-box; }

            /* الشريط العلوي الفاخر (أسود أوبسيدياني مع خط ذهبي مصقول 1px) */
            .med26-intro-topstrip {
                width: 100%;
                background: linear-gradient(90deg, #0b0a08 0%, #17130e 50%, #0b0a08 100%) !important;
                color: #e7ca94 !important;
                font-size: 10.5px;
                font-weight: 800;
                letter-spacing: 1.4px;
                text-align: center;
                padding: 6.5px 12px;
                position: relative;
                z-index: 45;
                flex-shrink: 0;
                border-bottom: 1px solid rgba(207, 169, 107, 0.28);
            }
            .med26-intro-topstrip::after {
                content: "";
                position: absolute;
                bottom: -1px;
                left: 18%;
                right: 18%;
                height: 1px;
                background: linear-gradient(90deg, transparent, rgba(247, 228, 188, 0.85), transparent);
                pointer-events: none;
            }
            .med26-intro-topstrip * { color: #e7ca94 !important; }

            /* ================= 1. ستارة الافتتاح المتبادلة (M E D 2 6 F 2 — مدة ثانيتين) ================= */
            .med26-curtain-overlay {
                position: fixed;
                inset: 0;
                z-index: 70;
                display: grid;
                grid-template-columns: repeat(7, 1fr);
                direction: ltr;
                pointer-events: auto;
                cursor: pointer;
                overflow: hidden;
                background: transparent;
            }
            .med26-curtain-overlay.is-done {
                pointer-events: none;
                visibility: hidden;
            }
            .med26-shutter-col {
                position: relative;
                height: 100%;
                background: linear-gradient(180deg, #0d0b09 0%, #090807 52%, #110e0b 100%);
                border-right: 1px solid rgba(207, 169, 107, 0.12);
                display: flex;
                align-items: center;
                justify-content: center;
                will-change: transform;
                transition: transform 1.05s cubic-bezier(0.76, 0, 0.24, 1);
            }
            .med26-shutter-col:last-child { border-right: none; }
            .med26-shutter-col::after {
                content: "";
                position: absolute;
                inset: 0;
                background: radial-gradient(circle at 50% 50%, rgba(207, 169, 107, 0.08) 0%, transparent 65%);
                pointer-events: none;
            }
            .med26-shutter-letter {
                display: inline-block;
                font-family: 'Oswald', 'Cairo', Impact, sans-serif !important;
                font-size: clamp(3.5rem, 15.5vw, 15.5rem);
                font-weight: 700;
                line-height: 1.32;
                padding: 0.08em 0.05em 0.26em;
                letter-spacing: -0.02em;
                user-select: none;
                background: linear-gradient(180deg, #ffffff 0%, #f1e9dc 55%, #b5aa98 100%);
                -webkit-background-clip: text;
                background-clip: text;
                color: transparent !important;
                filter: drop-shadow(0 12px 32px rgba(0, 0, 0, 0.65));
                animation: med26LetterReveal 0.75s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            /* ألوان متناغمة فاخرة: MED عاجي لؤلؤي • 26 ذهبي ملكي • F2 برونز-شامبين متناسق */
            .med26-shutter-col.is-gold .med26-shutter-letter {
                background: linear-gradient(180deg, #fff5dc 0%, #e5be78 48%, #9b7230 100%);
                -webkit-background-clip: text;
                background-clip: text;
                color: transparent !important;
                filter: drop-shadow(0 0 28px rgba(207, 169, 107, 0.38));
            }
            .med26-shutter-col.is-champagne .med26-shutter-letter {
                background: linear-gradient(180deg, #f7ead2 0%, #cfa96b 52%, #7d5e2d 100%);
                -webkit-background-clip: text;
                background-clip: text;
                color: transparent !important;
                filter: drop-shadow(0 0 20px rgba(207, 169, 107, 0.24));
            }
            @keyframes med26LetterReveal {
                from { opacity: 0; transform: translateY(22px) scale(0.95); }
                to   { opacity: 1; transform: translateY(0) scale(1); }
            }

            /* شعار MED26 العائم أعلى الستارة + شريط التقدم الذهبي خلال الثانيتين */
            .med26-curtain-crest {
                position: absolute;
                top: clamp(26px, 6vh, 56px);
                left: 50%;
                transform: translateX(-50%);
                z-index: 75;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 8px;
                pointer-events: none;
                transition: opacity 0.35s ease, transform 0.45s ease;
            }
            .med26-curtain-crest-logo {
                height: clamp(46px, 7.5vh, 72px);
                width: auto;
                object-fit: contain;
                filter: drop-shadow(0 0 24px rgba(235, 210, 164, 0.42));
            }
            .med26-curtain-crest-sub {
                font-size: 10.5px;
                font-weight: 800;
                letter-spacing: 2.8px;
                color: #cfa96b !important;
                text-transform: uppercase;
                white-space: nowrap;
            }
            .med26-curtain-bottom {
                position: absolute;
                bottom: clamp(24px, 5vh, 44px);
                left: 50%;
                transform: translateX(-50%);
                z-index: 75;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 10px;
                pointer-events: none;
                transition: opacity 0.3s ease;
            }
            .med26-curtain-bar-track {
                width: min(260px, 68vw);
                height: 2.5px;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.12);
                overflow: hidden;
            }
            .med26-curtain-bar-fill {
                height: 100%;
                width: 0%;
                background: linear-gradient(90deg, #9a7133 0%, #f5dfb2 60%, #ffffff 100%);
                box-shadow: 0 0 12px rgba(235, 210, 164, 0.8);
            }
            .med26-curtain-overlay.is-counting .med26-curtain-bar-fill {
                animation: med26CurtainProgress 2.05s cubic-bezier(0.25, 0.85, 0.45, 1) forwards;
            }
            @keyframes med26CurtainProgress {
                from { width: 0%; }
                to   { width: 100%; }
            }
            .med26-curtain-hint {
                font-size: 11px;
                font-weight: 800;
                color: #c4baa8 !important;
                letter-spacing: 0.4px;
                padding: 5px 14px;
                border-radius: 999px;
                background: rgba(20, 18, 16, 0.78);
                border: 1px solid rgba(207, 169, 107, 0.28);
                white-space: nowrap;
            }
            .med26-curtain-overlay.is-splitting .med26-curtain-crest {
                opacity: 0;
                transform: translate(-50%, -24px);
            }
            .med26-curtain-overlay.is-splitting .med26-curtain-bottom { opacity: 0; }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(odd) {
                transform: translate3d(0, -114%, 0);
            }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(even) {
                transform: translate3d(0, 114%, 0);
            }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(2) { transition-delay: 0.04s; }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(3) { transition-delay: 0.08s; }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(4) { transition-delay: 0.02s; }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(5) { transition-delay: 0.09s; }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(6) { transition-delay: 0.05s; }
            .med26-curtain-overlay.is-splitting .med26-shutter-col:nth-child(7) { transition-delay: 0.11s; }

            /* ================= 2. الخلفية المتحركة بوضوح وفخامة (Dynamic Kinetic Silk + Flowing Orbs + Beams) ================= */
            .med26-portal-stage {
                position: relative;
                flex: 1;
                width: 100%;
                display: flex;
                flex-direction: column;
                background: radial-gradient(ellipse at 50% 0%, #1c1712 0%, #0b0a09 55%, #070605 100%);
                overflow: hidden;
            }
            .med26-portal-gridlines {
                position: absolute;
                inset: 0;
                pointer-events: none;
                background-image: linear-gradient(to right, rgba(207, 169, 107, 0.075) 1px, transparent 1px);
                background-size: calc(100% / 7) 100%;
                z-index: 1;
            }
            /* خطوط ضوئية ذهبية منزلقة على الأعمدة المعمارية */
            .med26-beam-line {
                position: absolute;
                top: -35%;
                width: 1.5px;
                height: 36%;
                background: linear-gradient(180deg, transparent 0%, rgba(235, 210, 164, 0.72) 55%, transparent 100%);
                pointer-events: none;
                z-index: 2;
                will-change: transform;
                animation: med26BeamDrop 6.5s linear infinite;
            }
            .med26-beam-1 { left: calc(100% / 7 * 2); animation-delay: 0s; }
            .med26-beam-2 { left: calc(100% / 7 * 5); animation-delay: -3.2s; animation-duration: 7.8s; }
            @keyframes med26BeamDrop {
                0%   { transform: translate3d(0, 0, 0); opacity: 0; }
                15%  { opacity: 0.9; }
                85%  { opacity: 0.9; }
                100% { transform: translate3d(0, 420%, 0); opacity: 0; }
            }

            /* هالات ضوئية كبيرة تتحرك بوضوح ونعومة */
            .med26-portal-orb {
                position: absolute;
                border-radius: 50%;
                pointer-events: none;
                z-index: 2;
                filter: blur(72px);
                will-change: transform, opacity;
            }
            .med26-orb-gold {
                top: -12%;
                right: -8%;
                width: 58vw;
                height: 58vw;
                max-width: 760px;
                max-height: 760px;
                background: radial-gradient(circle, rgba(235, 210, 164, 0.30) 0%, rgba(207, 169, 107, 0.14) 45%, transparent 72%);
                animation: med26OrbGoldFlow 9.5s ease-in-out infinite alternate;
            }
            .med26-orb-crimson {
                bottom: -16%;
                left: -10%;
                width: 56vw;
                height: 56vw;
                max-width: 720px;
                max-height: 720px;
                background: radial-gradient(circle, rgba(225, 29, 56, 0.24) 0%, rgba(184, 143, 77, 0.12) 48%, transparent 74%);
                animation: med26OrbCrimsonFlow 11.5s ease-in-out infinite alternate;
            }
            @keyframes med26OrbGoldFlow {
                0%   { transform: translate3d(4vw, -3vh, 0) scale(0.92); opacity: 0.65; }
                50%  { transform: translate3d(-16vw, 12vh, 0) scale(1.18); opacity: 1; }
                100% { transform: translate3d(-8vw, 24vh, 0) scale(1.02); opacity: 0.78; }
            }
            @keyframes med26OrbCrimsonFlow {
                0%   { transform: translate3d(-4vw, 4vh, 0) scale(0.94); opacity: 0.60; }
                50%  { transform: translate3d(18vw, -14vh, 0) scale(1.20); opacity: 0.96; }
                100% { transform: translate3d(8vw, -22vh, 0) scale(1.04); opacity: 0.72; }
            }

            /* ================= المقطع الطبي السينمائي في الجهة اليسرى (حركة خطية مستمرة 60fps بدون توقف أو قفز) ================= */
            .med26-left-reel {
                position: absolute;
                top: 0;
                left: 0;
                bottom: 0;
                width: 62%;
                z-index: 2;
                overflow: hidden;
                pointer-events: none;
                opacity: 0;
                transition: opacity 1.1s ease;
                -webkit-mask-image: linear-gradient(90deg, rgba(0, 0, 0, 0.98) 0%, rgba(0, 0, 0, 0.88) 46%, rgba(0, 0, 0, 0.36) 76%, rgba(0, 0, 0, 0) 100%);
                mask-image: linear-gradient(90deg, rgba(0, 0, 0, 0.98) 0%, rgba(0, 0, 0, 0.88) 46%, rgba(0, 0, 0, 0.36) 76%, rgba(0, 0, 0, 0) 100%);
            }
            .med26-left-reel.has-media {
                opacity: 1;
            }
            .med26-left-reel::after {
                content: "";
                position: absolute;
                inset: 0;
                z-index: 6;
                pointer-events: none;
                background:
                    linear-gradient(180deg, rgba(9, 8, 7, 0.76) 0%, rgba(9, 8, 7, 0.14) 24%, rgba(9, 8, 7, 0.16) 74%, rgba(9, 8, 7, 0.92) 100%),
                    radial-gradient(ellipse at 28% 48%, rgba(207, 169, 107, 0.08) 0%, rgba(9, 8, 7, 0.38) 78%);
            }
            .med26-reel-slide {
                position: absolute;
                inset: -6%;
                width: 112%;
                height: 112%;
                background-size: cover;
                background-position: center;
                opacity: 0;
                z-index: 1;
                filter: contrast(1.06) saturate(0.94) brightness(0.78);
                transform: scale(1.03) translate3d(0, 0, 0);
                transition: opacity 1.85s cubic-bezier(0.37, 0, 0.63, 1);
                will-change: opacity, transform;
                backface-visibility: hidden;
            }
            /* فصل طبقة الظهور (is-active / is-leaving) عن طبقة الحركة المستمرة (is-moving) لمنع أي توقف أو قفزة أثناء التلاشي */
            .med26-reel-slide.is-leaving {
                opacity: 0;
                z-index: 3;
            }
            .med26-reel-slide.is-active {
                opacity: 1;
                z-index: 4;
            }
            .med26-reel-slide.is-instant { transition: none !important; }
            .med26-reel-slide.is-moving[data-kb="1"] { animation: med26Kb1 12s linear forwards; }
            .med26-reel-slide.is-moving[data-kb="2"] { animation: med26Kb2 12s linear forwards; }
            .med26-reel-slide.is-moving[data-kb="3"] { animation: med26Kb3 12s linear forwards; }
            .med26-reel-slide.is-moving[data-kb="4"] { animation: med26Kb4 12s linear forwards; }
            .med26-reel-slide.is-moving[data-kb="5"] { animation: med26Kb5 12s linear forwards; }

            @keyframes med26Kb1 {
                0%   { transform: scale(1.02) translate3d(-1.6%, 0.9%, 0); }
                100% { transform: scale(1.13) translate3d(1.6%, -1.0%, 0); }
            }
            @keyframes med26Kb2 {
                0%   { transform: scale(1.12) translate3d(1.5%, -0.8%, 0); }
                100% { transform: scale(1.02) translate3d(-1.5%, 0.9%, 0); }
            }
            @keyframes med26Kb3 {
                0%   { transform: scale(1.03) translate3d(0.4%, 1.7%, 0); }
                100% { transform: scale(1.13) translate3d(-1.2%, -1.4%, 0); }
            }
            @keyframes med26Kb4 {
                0%   { transform: scale(1.11) translate3d(-1.7%, -0.6%, 0); }
                100% { transform: scale(1.02) translate3d(1.5%, 0.7%, 0); }
            }
            @keyframes med26Kb5 {
                0%   { transform: scale(1.02) translate3d(1.2%, -1.3%, 0); }
                100% { transform: scale(1.13) translate3d(-1.1%, 1.1%, 0); }
            }

            .med26-reel-video {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                object-fit: cover;
                z-index: 5;
                opacity: 0;
                filter: contrast(1.06) saturate(0.94) brightness(0.78);
                transition: opacity 0.9s ease;
            }
            .med26-left-reel.has-video .med26-reel-video { opacity: 1; }
            .med26-left-reel.has-video .med26-reel-slide { opacity: 0 !important; animation: none !important; }

            /* إيقاف حركة المقطع والخلفية داخل البوابة */
            #portal-choice-modal.reel-paused .med26-reel-slide,
            #portal-choice-modal.reel-paused .med26-silk-svg-a,
            #portal-choice-modal.reel-paused .med26-silk-svg-b,
            #portal-choice-modal.reel-paused .med26-portal-orb,
            #portal-choice-modal.reel-paused .med26-beam-line,
            #portal-choice-modal.reel-paused .med26-gold-mote,
            body.no-bg-motion .med26-reel-slide {
                animation-play-state: paused !important;
            }

            /* هالة إضاءة ذهبية فائقة النعومة تتبع مؤشر الفأرة على سطح المكتب */
            .med26-cursor-glow {
                position: absolute;
                top: 0;
                left: 0;
                width: 520px;
                height: 520px;
                border-radius: 50%;
                background: radial-gradient(circle, rgba(235, 210, 164, 0.11) 0%, rgba(207, 169, 107, 0.04) 38%, transparent 70%);
                pointer-events: none;
                z-index: 5;
                opacity: 0;
                transform: translate3d(-999px, -999px, 0);
                transition: opacity 0.45s ease;
                will-change: transform;
            }
            @media (hover: none), (pointer: coarse) {
                .med26-cursor-glow { display: none !important; }
            }

            /* تهدئة خفيفة للأمواج عندما يكون المقطع الطبي ظاهراً لإبراز اللقطات بوضوح */
            .med26-portal-stage.has-reel-media .med26-silk-bg {
                opacity: 0.36;
                transition: opacity 0.8s ease;
            }

            /* شريط اللقطة السينمائية المصغّر مع نقاط التبديل اليدوي أسفل اليسار */
            .med26-reel-hud {
                position: absolute;
                left: 22px;
                bottom: 18px;
                z-index: 22;
                display: inline-flex;
                align-items: center;
                gap: 10px;
                padding: 6px 14px;
                border-radius: 999px;
                background: rgba(12, 10, 9, 0.72);
                border: 1px solid rgba(235, 210, 164, 0.26);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
                box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.7);
                font-size: 10px;
                font-weight: 800;
                letter-spacing: 0.9px;
                color: #ebd2a4 !important;
            }
            .med26-reel-dot-live {
                width: 6px;
                height: 6px;
                border-radius: 999px;
                background: #e5c68e;
                box-shadow: 0 0 10px rgba(235, 210, 164, 0.9);
                animation: med26ReelPulse 2.2s ease-in-out infinite;
                flex-shrink: 0;
            }
            .med26-reel-dots {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding-right: 4px;
                border-right: 1px solid rgba(235, 210, 164, 0.22);
            }
            .med26-reel-pip {
                width: 6px;
                height: 6px;
                border-radius: 999px;
                background: rgba(235, 210, 164, 0.28);
                border: none;
                padding: 0;
                cursor: pointer;
                transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.25s ease;
            }
            .med26-reel-pip:hover { background: rgba(235, 210, 164, 0.65); }
            .med26-reel-pip.is-active {
                position: relative;
                width: 24px;
                background: rgba(235, 210, 164, 0.22);
                overflow: hidden;
            }
            .med26-reel-pip.is-active::after {
                content: "";
                position: absolute;
                inset: 0;
                width: 0%;
                border-radius: 999px;
                background: linear-gradient(90deg, #cfa96b 0%, #fff1d0 100%);
                animation: med26PipFill 5.4s linear forwards;
            }
            #portal-choice-modal.reel-paused .med26-reel-pip.is-active::after {
                animation-play-state: paused !important;
            }
            @keyframes med26PipFill {
                from { width: 0%; }
                to   { width: 100%; }
            }
            #portal-choice-modal.reel-paused .med26-reel-dot-live {
                animation: none;
                opacity: 0.4;
            }
            @keyframes med26ReelPulse {
                0%, 100% { opacity: 1; transform: scale(1); }
                50%      { opacity: 0.35; transform: scale(0.75); }
            }

            @media (max-width: 1024px) {
                .med26-left-reel {
                    width: 100%;
                    height: 58%;
                    bottom: auto;
                    opacity: 0;
                    -webkit-mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.82) 0%, rgba(0, 0, 0, 0.42) 60%, rgba(0, 0, 0, 0) 100%);
                    mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.82) 0%, rgba(0, 0, 0, 0.42) 60%, rgba(0, 0, 0, 0) 100%);
                }
                .med26-left-reel.has-media { opacity: 0.52; }
                .med26-reel-hud { display: none !important; }
            }

            /* طبقتا الأمواج الحريرية المتعاكسة (حركة واضحة ومرنة بـ 60 إطار) */
            .med26-silk-bg {
                position: absolute;
                inset: 0;
                pointer-events: none;
                z-index: 3;
                overflow: hidden;
            }
            .med26-silk-svg-a,
            .med26-silk-svg-b {
                position: absolute;
                top: -12%;
                left: -12%;
                width: 124%;
                height: 124%;
                will-change: transform;
            }
            .med26-silk-svg-a {
                animation: med26SilkDriftA 8.5s ease-in-out infinite alternate;
            }
            .med26-silk-svg-b {
                animation: med26SilkDriftB 11s ease-in-out infinite alternate;
            }
            @keyframes med26SilkDriftA {
                0%   { transform: translate3d(-4%, -3%, 0) rotate(-1.5deg) scale(1.00); }
                50%  { transform: translate3d(4.5%, 4.5%, 0) rotate(1.8deg) scale(1.08); }
                100% { transform: translate3d(-2%, 6.5%, 0) rotate(-0.8deg) scale(1.04); }
            }
            @keyframes med26SilkDriftB {
                0%   { transform: translate3d(4.5%, 4%, 0) rotate(1.6deg) scale(1.05); }
                50%  { transform: translate3d(-5%, -4%, 0) rotate(-1.6deg) scale(1.10); }
                100% { transform: translate3d(2%, -6%, 0) rotate(1deg) scale(1.02); }
            }

            /* علامة مائية فاخرة للشعار تتنفّس في العمق */
            .med26-portal-watermark {
                position: absolute;
                left: 50%;
                top: 52%;
                width: min(440px, 68vw);
                transform: translate(-50%, -50%);
                opacity: 0.045;
                pointer-events: none;
                z-index: 2;
                animation: med26WmBreath 10s ease-in-out infinite alternate;
            }
            @keyframes med26WmBreath {
                0%   { transform: translate(-50%, -50%) scale(0.96); opacity: 0.035; }
                100% { transform: translate(-50%, -50%) scale(1.05); opacity: 0.06; }
            }

            /* ================= 3. شريط التنقل الزجاجي العلوي ================= */
            .med26-portal-nav {
                position: relative;
                z-index: 20;
                width: 100%;
                max-width: 1320px;
                margin: 0 auto;
                padding: 14px 20px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                border-bottom: 1px solid rgba(207, 169, 107, 0.16);
                background: rgba(12, 10, 9, 0.42);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
            }
            .med26-portal-nav-btn {
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(207, 169, 107, 0.30);
                color: #ebd2a4 !important;
                border-radius: 999px;
                padding: 6px 14px;
                font-size: 11px;
                font-weight: 800;
                cursor: pointer;
                transition: background 0.18s ease, border-color 0.18s ease, transform 0.15s ease;
            }
            .med26-portal-nav-btn:hover {
                background: rgba(207, 169, 107, 0.18);
                border-color: #f3dcaf;
                transform: translateY(-1px);
            }

            /* ================= 4. محتوى البوابة: الهيرو + الشعار + الإحصائيات + الإقرار المدمج + قائمة الأقسام ================= */
            .med26-portal-body {
                position: relative;
                z-index: 15;
                flex: 1;
                width: 100%;
                max-width: 1280px;
                margin: 0 auto;
                padding: 24px 20px 36px;
                display: flex;
                flex-direction: column;
                justify-content: center;
                gap: 22px;
                opacity: 0;
                transform: translateY(20px);
                transition: opacity 0.72s ease 0.25s, transform 0.72s cubic-bezier(0.22, 1, 0.36, 1) 0.25s;
            }
            #portal-choice-modal.portal-revealed .med26-portal-body {
                opacity: 1;
                transform: translateY(0);
            }

            /* نسيج مخملي ناعم فائق الدقة (Luxury Matte Grain) فوق البوابة */
            .med26-portal-stage::after {
                content: "";
                position: absolute;
                inset: 0;
                pointer-events: none;
                z-index: 4;
                opacity: 0.035;
                background-image: radial-gradient(rgba(235, 210, 164, 0.85) 0.55px, transparent 0.55px);
                background-size: 22px 22px;
            }

            /* ذرّات ضوئية ذهبية ناعمة في العمق */
            .med26-gold-mote {
                position: absolute;
                border-radius: 999px;
                pointer-events: none;
                z-index: 3;
                background: radial-gradient(circle, rgba(247, 228, 188, 0.95) 0%, rgba(207, 169, 107, 0.35) 45%, transparent 72%);
                will-change: transform, opacity;
                animation: med26MoteFloat 9s ease-in-out infinite alternate;
            }
            .med26-mote-1 { width: 7px; height: 7px; top: 22%; right: 16%; animation-duration: 8.5s; }
            .med26-mote-2 { width: 5px; height: 5px; top: 64%; right: 38%; animation-duration: 10.5s; animation-delay: -3s; }
            .med26-mote-3 { width: 8px; height: 8px; top: 34%; left: 22%; animation-duration: 11.5s; animation-delay: -5s; }
            .med26-mote-4 { width: 5px; height: 5px; bottom: 20%; left: 42%; animation-duration: 9.2s; animation-delay: -2s; }
            @keyframes med26MoteFloat {
                0%   { transform: translate3d(0, 0, 0) scale(0.8); opacity: 0.25; }
                50%  { transform: translate3d(14px, -22px, 0) scale(1.25); opacity: 0.85; }
                100% { transform: translate3d(-10px, -36px, 0) scale(0.9); opacity: 0.35; }
            }

            /* بطاقة الشعار والعنوان الملكي الفاخر */
            .med26-luxury-badge {
                display: inline-flex;
                align-items: center;
                gap: 7px;
                padding: 5.5px 15px;
                border-radius: 999px;
                background: linear-gradient(135deg, rgba(235, 210, 164, 0.18) 0%, rgba(207, 169, 107, 0.05) 100%);
                border: 1px solid rgba(235, 210, 164, 0.44);
                box-shadow: 0 4px 18px -6px rgba(207, 169, 107, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.18);
                color: #f3dcaf !important;
                font-size: 11px;
                font-weight: 900;
                letter-spacing: 0.7px;
            }
            .med26-hero-logo-box {
                position: relative;
                width: 84px;
                height: 84px;
                border-radius: 24px;
                background: radial-gradient(circle at 30% 20%, rgba(247, 228, 188, 0.22) 0%, rgba(22, 19, 16, 0.92) 72%);
                border: 1.5px solid rgba(235, 210, 164, 0.52);
                box-shadow:
                    0 16px 40px -10px rgba(207, 169, 107, 0.42),
                    0 0 0 4px rgba(207, 169, 107, 0.08),
                    inset 0 1px 1px rgba(255, 255, 255, 0.26);
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 11px;
                flex-shrink: 0;
            }
            /* .med26-gold-foil-text unified in core.css */

            /* ================= لوحة «منارة MED26» الشعرية الملكية (نظيفة بدون مربعات حواف + خط Amiri) ================= */
            .med26-royal-poem-plaque {
                position: relative;
                overflow: hidden;
                border-radius: 22px;
                padding: 18px 26px 20px;
                background:
                    radial-gradient(ellipse at 50% 0%, rgba(235, 210, 164, 0.13) 0%, transparent 64%),
                    linear-gradient(155deg, rgba(20, 17, 14, 0.72) 0%, rgba(10, 9, 8, 0.82) 58%, rgba(18, 15, 12, 0.76) 100%);
                border: 1px solid rgba(235, 210, 164, 0.30);
                box-shadow:
                    0 24px 54px -20px rgba(0, 0, 0, 0.86),
                    0 0 40px -18px rgba(207, 169, 107, 0.24),
                    inset 0 1px 0 rgba(255, 245, 220, 0.20);
                backdrop-filter: blur(20px) saturate(140%);
                -webkit-backdrop-filter: blur(20px) saturate(140%);
            }
            .med26-royal-poem-plaque::before {
                content: "";
                position: absolute;
                top: 0;
                left: 16%;
                right: 16%;
                height: 1px;
                background: linear-gradient(90deg, transparent, rgba(247, 228, 188, 0.88), transparent);
                pointer-events: none;
            }
            .med26-royal-poem-plaque::after {
                content: "";
                position: absolute;
                top: -40%;
                left: -60%;
                width: 42%;
                height: 180%;
                background: linear-gradient(105deg, transparent 20%, rgba(255, 245, 220, 0.07) 50%, transparent 80%);
                transform: rotate(12deg);
                pointer-events: none;
                animation: med26PlaqueSheen 8.5s ease-in-out infinite;
            }
            @keyframes med26PlaqueSheen {
                0%, 62% { transform: translateX(0) rotate(12deg); opacity: 0; }
                76%     { opacity: 1; }
                100%    { transform: translateX(460%) rotate(12deg); opacity: 0; }
            }
            .med26-manara-title {
                display: inline-flex;
                align-items: center;
                gap: 7px;
                padding: 3.5px 14px;
                border-radius: 999px;
                background: linear-gradient(135deg, rgba(235, 210, 164, 0.16) 0%, rgba(207, 169, 107, 0.05) 100%);
                border: 1px solid rgba(235, 210, 164, 0.36);
                font-size: 11.5px;
                font-weight: 900;
                letter-spacing: 0.6px;
                color: #f5dfb2 !important;
                box-shadow: 0 4px 16px -6px rgba(207, 169, 107, 0.35);
            }
            .med26-poem-line {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: center;
                gap: 6px 14px;
            }
            .med26-poem-hemistich {
                font-family: 'Amiri', 'Cairo', serif !important;
                font-size: clamp(1.22rem, 2.02vw, 1.56rem);
                font-weight: 700;
                line-height: 2.02;
                letter-spacing: 0.2px;
                background: linear-gradient(180deg, #fffdf7 0%, #f5dfb2 52%, #cfa96b 100%);
                -webkit-background-clip: text;
                background-clip: text;
                color: transparent !important;
                filter: drop-shadow(0 2px 10px rgba(0, 0, 0, 0.55));
                white-space: nowrap;
            }
            .med26-poem-ornament {
                color: #cfa96b !important;
                font-size: 11px;
                opacity: 0.85;
            }

            /* ================= لمسات الفخامة والاحترافية العامة على كامل الموقع ================= */
            body {
                -webkit-font-smoothing: antialiased;
                -moz-osx-font-smoothing: grayscale;
                text-rendering: optimizeLegibility;
            }
            body:not(.light-mode):not(.amoled-mode) .app-card {
                box-shadow: 0 20px 46px -20px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(235, 210, 164, 0.14) !important;
            }
            body:not(.light-mode):not(.amoled-mode):not([data-track="theory"]) .app-card::before {
                content: "";
                position: absolute;
                top: 0;
                left: 12%;
                right: 12%;
                height: 1px;
                background: linear-gradient(90deg, transparent, rgba(235, 210, 164, 0.46), transparent);
                pointer-events: none;
                z-index: 2;
            }
            body[data-track="theory"]:not(.light-mode):not(.amoled-mode) .app-card::before {
                content: "";
                position: absolute;
                top: 0;
                left: 12%;
                right: 12%;
                height: 1px;
                background: linear-gradient(90deg, transparent, rgba(251, 113, 133, 0.46), transparent);
                pointer-events: none;
                z-index: 2;
            }
            .gold-btn:not(#ai-floating-btn), .med26-pledge-btn, .med26-preview-cta {
                position: relative;
                overflow: hidden;
            }
            .gold-btn::after, .med26-pledge-btn::after, .med26-preview-cta::after {
                content: "";
                position: absolute;
                top: -20%;
                left: -65%;
                width: 42%;
                height: 140%;
                background: linear-gradient(105deg, transparent 15%, rgba(255, 255, 255, 0.38) 50%, transparent 85%);
                transform: skewX(-18deg);
                pointer-events: none;
                transition: left 0.58s cubic-bezier(0.22, 1, 0.36, 1);
            }
            @media (hover: hover) and (pointer: fine) {
                .gold-btn:hover::after, .med26-pledge-btn:hover::after, .med26-preview-cta:hover::after {
                    left: 125%;
                }
            }
            #main-header {
                box-shadow: 0 12px 34px -18px rgba(0, 0, 0, 0.72);
            }
            /* scrollbar unified in core.css */
            body.no-bg-motion .med26-gold-mote,
            body.no-bg-motion .med26-royal-poem-plaque::after,
            body.no-bg-motion .med26-gold-foil-text {
                animation: none !important;
            }

            /* بطاقة إقرار الاستخدام الداخلي (زجاج أوبسيدياني مدخّن فاخر) */
            .med26-pledge-card {
                position: relative;
                border-radius: 20px;
                padding: 16px 20px;
                background: linear-gradient(135deg, rgba(18, 15, 13, 0.70) 0%, rgba(10, 9, 8, 0.82) 100%);
                border: 1px solid rgba(235, 210, 164, 0.30);
                box-shadow: 0 20px 48px -22px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 245, 220, 0.16);
                backdrop-filter: blur(22px) saturate(145%);
                -webkit-backdrop-filter: blur(22px) saturate(145%);
                transition: border-color 0.25s ease, box-shadow 0.25s ease, background 0.25s ease;
            }
            .med26-pledge-card.is-agreed {
                border-color: rgba(16, 185, 129, 0.48) !important;
                background: linear-gradient(135deg, rgba(6, 40, 28, 0.50) 0%, rgba(12, 16, 14, 0.82) 100%);
                padding: 11px 18px;
            }
            .med26-pledge-card.needs-attention {
                border-color: #f43f5e !important;
                box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.28), 0 18px 42px -14px rgba(244, 63, 94, 0.35) !important;
                animation: med26PledgeShake 0.42s ease;
            }
            @keyframes med26PledgeShake {
                0%, 100% { transform: translateX(0); }
                20% { transform: translateX(-6px); }
                40% { transform: translateX(6px); }
                60% { transform: translateX(-4px); }
                80% { transform: translateX(4px); }
            }
            .med26-pledge-btn {
                background: linear-gradient(135deg, #ebd2a4 0%, #b88f4d 100%);
                color: #141210 !important;
                font-weight: 900;
                border-radius: 13px;
                padding: 10px 22px;
                font-size: 13px;
                cursor: pointer;
                transition: filter 0.16s ease, transform 0.14s ease, box-shadow 0.18s ease;
                box-shadow: 0 10px 26px -8px rgba(207, 169, 107, 0.56);
                white-space: nowrap;
            }
            .med26-pledge-btn:hover { filter: brightness(1.07); transform: translateY(-1px); box-shadow: 0 12px 28px -6px rgba(235, 210, 164, 0.65); }

            /* الصفوف التحريرية المرقّمة مع المؤشر المنزلق والهالة اللونية الناعمة */
            .med26-editorial-list {
                position: relative;
                padding-right: 22px;
            }
            .med26-editorial-track {
                position: absolute;
                top: 0;
                bottom: 0;
                right: 0;
                width: 2.5px;
                border-radius: 99px;
                background: rgba(255, 255, 255, 0.08);
            }
            .med26-editorial-indicator {
                position: absolute;
                right: 0;
                top: 0;
                width: 2.5px;
                height: 76px;
                border-radius: 99px;
                background: #cfa96b;
                box-shadow: 0 0 22px rgba(207, 169, 107, 0.85);
                transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), height 0.34s ease, background-color 0.28s ease, box-shadow 0.28s ease;
            }
            .med26-editorial-row {
                position: relative;
                width: 100%;
                text-align: right;
                padding: 18px 14px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                background: transparent;
                cursor: pointer;
                transition: opacity 0.24s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), background 0.28s ease, border-color 0.24s ease;
                opacity: 0.56;
                border-radius: 16px;
            }
            .med26-editorial-row:first-of-type { border-top: 1px solid rgba(255, 255, 255, 0.08); }
            .med26-editorial-row:hover,
            .med26-editorial-row.is-active {
                opacity: 1;
                transform: translateX(-5px);
                background: linear-gradient(270deg, rgba(235, 210, 164, 0.075) 0%, rgba(255, 255, 255, 0.015) 65%, transparent 100%);
            }
            .med26-editorial-num {
                font-family: 'Oswald', 'Cairo', sans-serif !important;
                font-size: 13px;
                font-weight: 700;
                letter-spacing: 1.4px;
                color: #9e9484 !important;
                min-width: 26px;
            }
            .med26-editorial-row.is-active .med26-editorial-num { color: var(--row-accent, #ebd2a4) !important; }
            .med26-editorial-title {
                font-size: clamp(1.32rem, 2.7vw, 2.25rem);
                font-weight: 900;
                line-height: 1.15;
                color: #f7f4ef !important;
                transition: color 0.22s ease;
            }
            .med26-editorial-row.is-active .med26-editorial-title {
                color: var(--row-accent, #ebd2a4) !important;
            }
            .med26-editorial-pill {
                display: inline-flex;
                align-items: center;
                padding: 2px 9px;
                border-radius: 999px;
                font-size: 9.5px;
                font-weight: 900;
                letter-spacing: 0.9px;
                text-transform: uppercase;
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.12);
                color: #c4baa8 !important;
                vertical-align: middle;
            }
            .med26-editorial-row.is-active .med26-editorial-pill {
                border-color: var(--row-accent, #cfa96b);
                color: var(--row-accent, #ebd2a4) !important;
                background: rgba(0, 0, 0, 0.28);
            }
            .med26-editorial-sub {
                font-size: 12px;
                font-weight: 700;
                color: #b5ab9a !important;
                margin-top: 4px;
            }
            .med26-editorial-arrow {
                width: 40px;
                height: 40px;
                border-radius: 999px;
                border: 1px solid rgba(255, 255, 255, 0.16);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 14px;
                color: #f7f4ef !important;
                flex-shrink: 0;
                transition: background 0.24s ease, color 0.24s ease, border-color 0.24s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease;
            }
            .med26-editorial-row.is-active .med26-editorial-arrow {
                background: var(--row-accent, #cfa96b);
                border-color: var(--row-accent, #cfa96b);
                color: var(--row-ink, #141210) !important;
                transform: scale(1.07);
                box-shadow: 0 6px 20px -4px rgba(0, 0, 0, 0.55);
            }

            /* بطاقة المعاينة الزجاجية الفاخرة (زجاج أوبسيدياني مدخّن يسمح ببروز المقطع الطبي خلفها بنعومة) */
            .med26-preview-frame {
                position: relative;
                border-radius: 24px;
                overflow: hidden;
                border: 1px solid rgba(235, 210, 164, 0.32);
                background: linear-gradient(155deg, rgba(20, 17, 14, 0.72) 0%, rgba(10, 9, 8, 0.84) 100%);
                box-shadow: 0 30px 70px -22px rgba(0, 0, 0, 0.88), inset 0 1px 0 rgba(255, 255, 255, 0.15);
                backdrop-filter: blur(22px) saturate(145%);
                -webkit-backdrop-filter: blur(22px) saturate(145%);
                transition: border-color 0.32s ease, box-shadow 0.32s ease, transform 0.28s ease;
            }
            .med26-preview-frame::before {
                content: "";
                position: absolute;
                top: 0;
                left: 14%;
                right: 14%;
                height: 1px;
                background: linear-gradient(90deg, transparent, rgba(247, 228, 188, 0.85), transparent);
                z-index: 15;
                pointer-events: none;
            }
            .med26-preview-visual {
                position: relative;
                height: 192px;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                padding: 20px;
                overflow: hidden;
                transition: background 0.38s ease;
            }
            .med26-preview-visual::before {
                content: "";
                position: absolute;
                inset: 0;
                background-image: repeating-linear-gradient(-28deg, rgba(255, 255, 255, 0.045) 0px, rgba(255, 255, 255, 0.045) 3px, transparent 3px, transparent 22px);
                pointer-events: none;
            }
            .med26-preview-tag {
                display: inline-flex;
                align-items: center;
                padding: 4px 11px;
                border-radius: 999px;
                font-size: 11px;
                font-weight: 800;
                background: rgba(255, 255, 255, 0.055);
                border: 1px solid rgba(255, 255, 255, 0.12);
                color: #e2e8f0 !important;
            }
            .med26-preview-cta {
                width: 100%;
                padding: 13px 18px;
                border-radius: 15px;
                font-size: 14px;
                font-weight: 900;
                display: inline-flex;
                align-items: center;
                justify-content: space-between;
                cursor: pointer;
                transition: filter 0.18s ease, transform 0.16s ease, box-shadow 0.2s ease;
                box-shadow: 0 12px 28px -8px rgba(0, 0, 0, 0.58);
            }
            .med26-preview-cta:hover { filter: brightness(1.07); transform: translateY(-1.5px); }

            /* حماية ألوان البوابة الداكنة حتى لو كان المستخدم في الوضع الفاتح */
            body.light-mode #portal-choice-modal,
            body.light-mode #portal-choice-modal .med26-portal-stage { background-color: #090807 !important; color: #f7f4ef !important; }
            body.light-mode #portal-choice-modal .text-white { color: #ffffff !important; }
            body.light-mode #portal-choice-modal .med26-muted-txt { color: #c4baa8 !important; }
            body.light-mode #portal-choice-modal .text-emerald-300 { color: #6ee7b7 !important; }
            body.light-mode #portal-choice-modal .text-rose-300 { color: #fda4af !important; }
            body.light-mode #portal-choice-modal .text-amber-300 { color: #fcd34d !important; }

            @media (max-width: 767px) {
                .med26-portal-nav { padding: 11px 14px; }
                .med26-portal-body { padding: 16px 14px 28px; gap: 16px; justify-content: flex-start; }
                .med26-hero-logo-box { width: 60px; height: 60px; border-radius: 18px; padding: 7px; }
                .med26-royal-poem-plaque { padding: 15px 14px; border-radius: 18px; }
                .med26-poem-hemistich { font-size: 1.15rem; line-height: 1.85; white-space: normal; }
                .med26-editorial-row { padding: 14px 6px; }
                .med26-preview-visual { height: 158px; }
            }
            .stealth-admin-link { position: absolute; bottom: 10px; right: 14px; font-size: 10px; font-weight: 800; color: #94a3b8; opacity: 0.28; text-decoration: none; padding: 2px 6px; border-radius: 6px; z-index: 50; }
            .stealth-admin-link:hover { opacity: 0.95; color: #0f172a; }
            footer .stealth-admin-link:hover { color: var(--gold-bright); }
            body:not(.med26-zen-mode) #ai-floating-btn { position: fixed !important; right: auto !important; top: auto !important; display: inline-flex !important; visibility: visible !important; }
            #admin-urgent-banner { background: linear-gradient(90deg, rgba(245, 158, 11, 0.2), rgba(16, 185, 129, 0.2)); border-bottom: 1.5px solid rgba(207, 169, 107, 0.5); }
            #student-report-modal { position: fixed; inset: 0; z-index: 100000; background: rgba(10, 9, 8, 0.85); backdrop-filter: blur(6px); display: none; align-items: center; justify-content: center; padding: 16px; }
            #student-report-modal.open { display: flex !important; }
			/* إخفاء رد المناضل أسفل الإجابة وأزرار الردود الجاهزة في الموقعين مع إبقاء الشات اليدوي */
            #munadil-viva-followup-card,
            #ai-viva-preset-btn,
            #ai-tutor-drawer .grid.grid-cols-2 { display: none !important; }
			/* ================= إصلاح شامل لألوان الوضع الفاتح (White Mode) في العملي والنظري ================= */
            body.light-mode .text-white { color: var(--text-main) !important; }
            body.light-mode .text-slate-100,
            body.light-mode .text-slate-200,
            body.light-mode .text-slate-300 { color: #334155 !important; }
            body.light-mode .text-amber-200,
            body.light-mode .text-amber-300,
            body.light-mode .text-amber-400 { color: #9a5b00 !important; }
            body.light-mode .text-orange-300,
            body.light-mode .text-orange-400 { color: #c2410c !important; }
            body.light-mode .text-emerald-100,
            body.light-mode .text-emerald-200,
            body.light-mode .text-emerald-300,
            body.light-mode .text-emerald-400 { color: #047857 !important; }
            body.light-mode .text-red-300,
            body.light-mode .text-red-400,
            body.light-mode .text-rose-100,
            body.light-mode .text-rose-200,
            body.light-mode .text-rose-300 { color: #be123c !important; }
            body.light-mode .text-sky-200,
            body.light-mode .text-sky-300 { color: #0369a1 !important; }
            body.light-mode .text-purple-300 { color: #6d28d9 !important; }

            /* صناديق الإجابة والملاحظات وشريط الإنجاز في الوضع الفاتح */
            body.light-mode [class*="bg-emerald-950/"] { background-color: rgba(16, 185, 129, 0.12) !important; color: #064e3b !important; }
            body.light-mode [class*="bg-black/40"] { background-color: rgba(15, 23, 42, 0.12) !important; }
            body.light-mode [class*="bg-slate-950/"] { background-color: #f8fafc !important; border-color: rgba(180, 83, 9, 0.35) !important; }
            body.light-mode .warn-highlight { background: rgba(220, 38, 38, 0.12) !important; color: #b91c1c !important; border-color: rgba(220, 38, 38, 0.35) !important; }

            /* بطاقات المتصدرين الثلاثة الأولى في الوضع الفاتح */
            body.light-mode .rank-1-fx { background: linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%) !important; color: #581c87 !important; border-color: #9333ea !important; }
            body.light-mode .rank-2-fx { background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%) !important; color: #78350f !important; border-color: #d97706 !important; }
            body.light-mode .rank-3-fx { background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%) !important; color: #0c4a6e !important; border-color: #0284c7 !important; }

            /* حماية الأزرار والبطاقات التي تبقى خلفيتها داكنة أو ملونة بالكامل في الوضع الفاتح */
            body.light-mode .bg-emerald-600,
            body.light-mode .bg-amber-600,
            body.light-mode .bg-red-600,
            body.light-mode .bg-rose-600,
            body.light-mode .nav-correct,
            body.light-mode .nav-wrong { color: #ffffff !important; }

            body[data-track="theory"].light-mode .gold-btn,
            body[data-track="theory"].light-mode .gold-btn *,
            body[data-track="theory"].light-mode .pill-btn.active,
            body[data-track="theory"].light-mode .pill-btn.active *,
            body[data-track="theory"].light-mode .pill-btn:hover,
            body[data-track="theory"].light-mode .pill-btn:hover * { color: #ffffff !important; }

            body:not([data-track="theory"]).light-mode .gold-btn,
            body:not([data-track="theory"]).light-mode .gold-btn * { color: #ffffff !important; }
            body:not([data-track="theory"]).light-mode .pill-btn.active,
            body:not([data-track="theory"]).light-mode .pill-btn.active *,
            body:not([data-track="theory"]).light-mode .pill-btn:hover,
            body:not([data-track="theory"]).light-mode .pill-btn:hover * { color: #181512 !important; }

            body.light-mode #luxury-score-card [class*="bg-black/"] { background-color: rgba(0, 0, 0, 0.35) !important; }
            body.light-mode #luxury-score-card .text-white,
            body.light-mode #med26-pomo-widget .text-white,
            body.light-mode #portal-choice-modal .text-white { color: #ffffff !important; }
            body.light-mode #luxury-score-card .text-emerald-400,
            body.light-mode #f2-checklist-modal .text-emerald-300,
            body.light-mode #med26-pomo-widget .text-emerald-300 { color: #34d399 !important; }
            body.light-mode #luxury-score-card .text-amber-400,
            body.light-mode #f2-checklist-modal .text-amber-300,
            body.light-mode #f2-checklist-modal .text-amber-400,
            body.light-mode #med26-pomo-widget .text-amber-300,
            body.light-mode #med26-pomo-widget .text-amber-400 { color: #fbbf24 !important; }
            body.light-mode #luxury-score-card .text-sky-300 { color: #7dd3fc !important; }
            body.light-mode #f2-checklist-modal .text-slate-100,
            body.light-mode #f2-checklist-modal .text-slate-200,
            body.light-mode #f2-checklist-modal .text-slate-300,
            body.light-mode #med26-pomo-widget .text-slate-200,
            body.light-mode #med26-pomo-widget .text-slate-300 { color: #e2e8f0 !important; }
            body.light-mode #f2-checklist-modal .text-rose-300,
            body.light-mode #med26-pomo-widget .text-rose-300,
            body.light-mode #portal-choice-modal .choice-theory-red-card .text-rose-100 { color: #ffe4e6 !important; }

            /* ================= تحسينات التجاوب للشاشات الصغيرة (Mobile & iPad) ================= */
            @media (max-width: 767px) {
                #portal-choice-modal { align-items: flex-start !important; padding-top: 24px !important; padding-bottom: 24px !important; }
                #switch-portal-track-btn, #admin-top-access-btn { padding: 4px 8px !important; font-size: 11px !important; }
                #mobile-bottom-bar button { font-size: 9px !important; padding-left: 2px !important; padding-right: 2px !important; white-space: nowrap; overflow: hidden; }
                #pomo-expanded { max-width: 90vw !important; }
            }
        `;
        document.head.appendChild(style);
        if (!document.getElementById('med26-luxury-fonts')) {
            const fl = document.createElement('link');
            fl.id = 'med26-luxury-fonts';
            fl.rel = 'stylesheet';
            fl.href = 'https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,700;1,700&family=Oswald:wght@700&display=swap';
            document.head.appendChild(fl);
        }

        // المسرح المعماري الفخم مدمج مباشرة في #bg-Stage داخل core.js (بدون خطوط مائلة أو صور)
    }

    // ================= 2. محرك تحويل الهوية والمسميات الكاملة لصفحة النظري (theory.html) =================
    const THEORY_TEXT_REPLACEMENTS = [
        ['منصة OSPE التفاعلية | F2', 'منصة تجميعات النظري | MED26'],
        ['بنك التجميعات والتدريبات • طب جازان', 'بنك أسئلة المحاضرات والاختبارات • طب جازان'],
        ['بنك التجميعات والتدريبات التفاعلي لـ Foundation 2', 'بنك تجميعات النظري التفاعلي لطلاب MED26'],
        ['العد التنازلي لاختبار F2 OSPE (27/12 - 8:00 ص):', 'العد التنازلي للاختبار النظري (MED26):'],
        ['الأطلس البصري ومفاتيح البصم', 'المراجعة السريعة والأسئلة'],
        ['الأطلس البصري السريع ومفاتيح البصم', 'المراجعة السريعة لبنك النظري'],
        ['الأطلس البصري', 'المراجعة السريعة'],
        ['الأطلس', 'المراجعة'],
        ['محطة اليوم السريعة', 'سؤال اليوم السريع'],
        ['عينة عشوائية أخرى', 'سؤال عشوائي آخر'],
        ['مراجعة خاطفة لجميع صور العينات والكلمات المفتاحية قبل دخول قاعة الـ OSPE بـ 10 دقائق', 'مراجعة سريعة لجميع أسئلة المحاضرات وإجاباتها النموذجية قبل الاختبار'],
        ['تدرّب مع محاكي الـ 18 محطة (من 20 درجة)، وتحدي الـ 60 ثانية السريع، ورابط تحدي الأصدقاء، وطباعة ملف أخطائك وملاحظاتك كـ PDF.', 'تدرّب مع محاكي الاختبار (18 سؤال)، وتحدي الـ 60 ثانية السريع، ورابط تحدي الأصدقاء، وطباعة ملف أخطائك وملاحظاتك كـ PDF.'],
        ['خطة وChecklist لابات F2 OSPE', 'خطة وChecklist محاضرات النظري'],
        ['خريطة المحطات:', 'خريطة الأسئلة:'],
        ['إجمالي المحطات', 'إجمالي الأسئلة'],
        ['محطات أتقنتها', 'أسئلة أتقنتها'],
        ['ختم اللابات', 'ختم المحاضرات'],
        ['فلترة اللابات', 'فلترة المحاضرات'],
        ['المحطة السابقة', 'السؤال السابق'],
        ['المحطة التالية', 'السؤال التالي'],
        ['المحطات الصحيحة', 'الأسئلة الصحيحة'],
        ['عدد المحطات المطابقة لاختياراتك:', 'عدد الأسئلة المطابقة لاختياراتك:'],
        ['عدد المحطات:', 'عدد الأسئلة:'],
        ['جميع المحطات المطابقة', 'جميع الأسئلة المطابقة'],
        ['ترتيب عشوائي للمحطات', 'ترتيب عشوائي للأسئلة'],
        ['مراجعة المحطات الأكثر تكراراً', 'مراجعة الأسئلة الأكثر تكراراً'],
        ['اختر المواد، المعامل، والسنوات', 'اختر المواد، المحاضرات، والسنوات'],
        ['اختر المواد واللابات الفرعية والسنوات', 'اختر المواد والمحاضرات الفرعية والسنوات'],
        ['تحليل نقاط الضعف حسب المعمل (Lab Breakdown):', 'تحليل نقاط الضعف حسب المحاضرة (Lecture Breakdown):'],
        ['تدرّب على هذا المعمل', 'تدرّب على هذه المحاضرة'],
        ['تنبيه فريق العملي (Practical Team Note):', 'تنبيه فريق التجميعات (Theory Team Note):'],
        ['تواصل مع فريق العملي (Practical Team)', 'تواصل مع فريق التجميعات (Theory Team)'],
        ['إرسال البلاغ لفريق العملي', 'إرسال البلاغ لفريق التجميعات'],
        ['فريق العملي', 'فريق التجميعات'],
       ['Done by Lester Crest', 'Done by Lester Crest'],
        ['FOUNDATION 2 OSPE', 'THEORY QUESTION BANK'],
        ['F2 OSPE', 'تجميعات النظري'],
        ['OSPE', 'النظري'],
        ['STATION QUESTION:', 'THEORY QUESTION:'],
        ['المصحح التلقائي للكتاب', 'المصحح التلقائي للإجابة'],
        ['إخفاء اسم اللاب', 'إخفاء اسم المحاضرة'],
        ['إخفاء المادة واللاب', 'إخفاء المادة والمحاضرة'],
        ['قسم التدريبات العملية', 'قسم التدريبات النظرية'],
        ['التدريبات العملية', 'التدريبات النظرية'],
        ['تدريب عملي', 'تدريب نظري'],
        ['أسطورة الـ OSPE', 'أسطورة النظري'],
        ['وحش العملي', 'وحش النظري'],
        ['بصمة "المناضل" السريعة', 'ربط "المناضل" السريع'],
        ['شرح المحطة الحالية', 'شرح السؤال الحالي'],
        ['شرح المحطة المعروضة أمامك فوراً:', 'شرح السؤال المعروض أمامك فوراً:'],
        ['كيف أفرقها عن المتشابهات؟', 'كيف أفرقها عن المتشابهات؟'],
        ['Lab Title', 'Lecture Title'],
        ['المحاضرات واللابات', 'المحاضرات'],
        ['اللابات', 'المحاضرات'],
        ['لابات', 'محاضرات'],
        ['المحطات', 'الأسئلة'],
        ['محطات', 'أسئلة'],
        ['المحطة', 'السؤال'],
        ['محطة', 'سؤال'],
        ['معمل', 'محاضرة']
    ];

    const THEORY_EN_REPLACEMENTS = [
        ['FOUNDATION 2 OSPE', 'THEORY QUESTION BANK'],
        ['F2 OSPE Exam:', 'Theory Exam:'],
        ['F2 OSPE Countdown (Dec 27 - 8:00 AM):', 'Theory Exam Countdown (MED26):'],
        ['F2 OSPE Lab Completion Checklist', 'Theory Lectures Checklist'],
        ['Interactive OSPE Platform | F2', 'Theory Question Bank | MED26'],
        ['F2 OSPE', 'Theory'],
        ['OSPE Simulator', 'Theory Simulator'],
        ['OSPE', 'Theory'],
        ['STATION QUESTION:', 'THEORY QUESTION:'],
        ['Lab Title', 'Lecture Title'],
        ['Visual Atlas & Buzzwords', 'Quick Review & Questions'],
        ['Visual Atlas', 'Quick Review'],
        ['Practical Team Note', 'Theory Team Note'],
        ['Practical Team', 'Theory Team'],
        ['Previous Station', 'Previous Question'],
        ['Next Station', 'Next Question'],
        ['Station Map:', 'Question Map:'],
        ['Correct Stations', 'Correct Questions'],
        ['Practice This Lab', 'Practice This Lecture'],
        ['Weakness Breakdown by Lab:', 'Weakness Breakdown by Lecture:']
    ];

    function translateStringToTheory(str) {
        if (!str || typeof str !== 'string') return str;
        const isEn = document.documentElement.lang === 'en' || localStorage.getItem('med26_lang') === 'en';
        let out = str;
        if (isEn && !/[\u0600-\u06FF]/.test(out)) {
            for (const [from, to] of THEORY_EN_REPLACEMENTS) {
                if (out.includes(from)) out = out.split(from).join(to);
            }
            return out;
        }
        for (const [from, to] of THEORY_TEXT_REPLACEMENTS) {
            if (out.includes(from)) out = out.split(from).join(to);
        }
        // استبدال كلمة "لاب" المنفصلة فقط دون المساس بكلمة "الطلاب" أو "طلاب"
        out = out.replace(/(^|[\s\d(\/])لاب(?=$|[\s.,،)\/!:])/g, '$1محاضرة');
        if (isEn && typeof window.med26TranslateText === 'function') {
            out = window.med26TranslateText(out);
        }
        return out;
    }

    function applyTheoryVisualAndTerminologyPass() {
        if (!IS_THEORY) return;

        // 1. الحفاظ على المسرح المعماري الأوبسيدياني الفخم المطابق 100% للبوابة الرئيسية

        // 2. إجبار استخدام شعار النظري الأحمر logo-theory.png (مع fallback لـ logo.png)
        window.loadTransparentLogo = function() {
            window.globalLogoDataUrl = 'logo-theory.png';
            document.querySelectorAll('img[data-logo]').forEach(el => {
                el.decoding = 'async';
                el.onerror = function() {
                    if (!this.dataset.fbTried) { this.dataset.fbTried = '1'; this.src = 'logo.png'; }
                };
                if (!el.getAttribute('src') || el.getAttribute('src').includes('logo.png') && !el.dataset.fbTried) {
                    el.src = 'logo-theory.png';
                }
            });
        };
        window.loadTransparentLogo();

        // 3. تحديث عناوين المتصفح في PAGE_TITLES_MAP
        if (typeof PAGE_TITLES_MAP !== 'undefined') {
            PAGE_TITLES_MAP.home = 'الرئيسية | منصة تجميعات النظري MED26';
            PAGE_TITLES_MAP.atlas = 'المراجعة السريعة | تجميعات النظري MED26';
            PAGE_TITLES_MAP.custom = 'إعداد التدريب المخصص | تجميعات النظري MED26';
            PAGE_TITLES_MAP.scoreboard = 'لوحة المتصدرين Score Board | تجميعات النظري MED26';
            PAGE_TITLES_MAP.trainer = 'جلسة التدريب والاختبار | تجميعات النظري MED26';
            PAGE_TITLES_MAP.report = 'تقرير النتيجة | تجميعات النظري MED26';
            PAGE_TITLES_MAP.checklist = 'جدول ختم المحاضرات Checklist | تجميعات النظري MED26';
        }
        document.title = translateStringToTheory(document.title);

        // 4. استبدال كل المسميات النصية والـ placeholders في الصفحة
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const pTag = node.parentElement?.tagName;
            if (!pTag || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT'].includes(pTag)) continue;
            if (node.parentElement.closest('#q-text, #q-answer, #mcq-container, [data-custom-site-text="1"]')) continue;
            const orig = node.nodeValue;
            if (orig && orig.trim()) {
                const updated = translateStringToTheory(orig);
                if (updated !== orig) node.nodeValue = updated;
            }
        }

        document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(el => {
            const ph = el.getAttribute('placeholder');
            if (ph) {
                const nextPh = translateStringToTheory(ph)
                    .replace('اسأل المناضل أي سؤال عن هذه العينة...', 'اسأل المناضل أي سؤال عن هذا السؤال النظري...');
                if (nextPh !== ph) el.setAttribute('placeholder', nextPh);
            }
        });
    }

    // ================= 3. نافذة التبليغ عن الأخطاء =================
    function setupStudentReportUI() {
        if (!document.getElementById('student-report-modal')) {
            const modal = document.createElement('div');
            modal.id = 'student-report-modal';
            modal.dir = 'rtl';
            modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };
            modal.innerHTML = `
                <div class="app-card max-w-md w-full rounded-3xl p-5 sm:p-6 space-y-4 border-2 border-rose-400/60 shadow-2xl">
                    <div class="flex justify-between items-center border-b border-[var(--border-color)] pb-3">
                        <h3 class="font-black text-base text-rose-300 flex items-center gap-2">🚩 الإبلاغ عن خطأ في السؤال</h3>
                        <button type="button" onclick="document.getElementById('student-report-modal').classList.remove('open')" class="pill-btn px-2.5 py-1 rounded-lg text-xs">✕</button>
                    </div>
                    <div id="rep-modal-q-info" class="text-xs font-bold text-[var(--gold-bright)] bg-[var(--bg-secondary)] p-2.5 rounded-xl border border-[var(--border-color)]"></div>
                    <div class="space-y-2 text-xs font-bold">
                        <label class="block text-[var(--text-main)]">نوع الخطأ أو الملاحظة:</label>
                        <select id="rep-error-type" class="w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-2.5 text-xs font-bold text-[var(--text-main)]">
                            <option value="خطأ في الإجابة النموذجية">❌ خطأ في الإجابة النموذجية</option>
                            <option value="خطأ إملائي أو نص غير واضح">✍️ خطأ إملائي أو نص ناقص</option>
                            <option value="صورة غير مطابقة أو غير واضحة">🖼️ مشكلة في الصورة المرفقة</option>
                            <option value="تصنيف المحاضرة أو المادة غير صحيح">📂 تصنيف ${IS_THEORY ? 'المحاضرة' : 'اللاب'} أو المادة غير صحيح</option>
                            <option value="ملاحظة أخرى">💡 ملاحظة أخرى</option>
                        </select>
                        <textarea id="rep-error-note" rows="3" placeholder="اكتب توضيحاً مختصراً للخطأ ليصل لفريق الأدمن فوراً..." class="w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-3 text-xs font-bold text-[var(--text-main)] focus:outline-none focus:border-rose-400"></textarea>
                    </div>
                    <button type="button" id="rep-submit-btn" onclick="submitStudentErrorReport()" class="w-full gold-btn py-3 rounded-2xl text-sm font-black shadow-lg">إرسال البلاغ لفريق ${IS_THEORY ? 'التجميعات' : 'العملي'} 🚩</button>
                </div>
            `;
            document.body.appendChild(modal);
        }

        // منع تكرار زر التبليغ: إذا كان زر التبليغ الأساسي (#station-smart-report-btn) موجوداً في core.js، لا نُنشئ زراً ثانياً ونحذف أي نسخة مكررة
        const existingNativeRepBtn = document.getElementById('station-smart-report-btn');
        const oldDupRepBtn = document.getElementById('report-err-btn');
        if (existingNativeRepBtn) {
            if (oldDupRepBtn) oldDupRepBtn.remove();
        } else {
            const copyBtn = document.querySelector('#station-card button[onclick="copyStationLink()"]');
            if (copyBtn && copyBtn.parentElement && !oldDupRepBtn) {
                const repBtn = document.createElement('button');
                repBtn.id = 'report-err-btn';
                repBtn.type = 'button';
                repBtn.onclick = openStudentReportModal;
                repBtn.className = 'pill-btn px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold text-rose-300 border-rose-400/40 flex items-center gap-1';
                repBtn.title = 'بلّغ عن خطأ في هذا السؤال';
                repBtn.innerHTML = '<span>🚩</span><span class="hidden sm:inline">بلّغ عن خطأ</span>';
                copyBtn.parentElement.insertBefore(repBtn, copyBtn);
            }
        }
    }

    window.openStudentReportModal = function() {
        const q = (typeof currentList !== 'undefined' && currentList[currentIndex]) ? currentList[currentIndex] : null;
        if (!q) return;
        if (typeof window.openMed26SmartReportModal === 'function') {
            window.openMed26SmartReportModal({
                track: q.track || CURRENT_TRACK,
                subject: q.subject || '',
                lab: q.lab || '',
                qId: q.id,
                qSnippet: q.q || ''
            });
            return;
        }
        document.getElementById('rep-modal-q-info').innerText = `السؤال #${q.id} • ${q.subject} (${q.lab})`;
        document.getElementById('rep-error-note').value = '';
        document.getElementById('student-report-modal').classList.add('open');
    };

    window.submitStudentErrorReport = async function() {
        const q = (typeof currentList !== 'undefined' && currentList[currentIndex]) ? currentList[currentIndex] : null;
        if (!q) return;
        const type = document.getElementById('rep-error-type').value;
        const note = document.getElementById('rep-error-note').value.trim();
        const btn = document.getElementById('rep-submit-btn');
        btn.disabled = true; btn.innerText = '⏳ جاري الإرسال...';

        const repId = `REP_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
        const payload = {
            id: repId, qId: q.id, subject: q.subject || '', lab: q.lab || '',
            track: q.track || CURRENT_TRACK,
            qSnippet: String(q.q || '').slice(0, 140),
            errorType: type, note: note || type,
            studentName: localStorage.getItem('med26_username') || 'طالب MED26',
            createdAt: new Date().toLocaleString('ar-SA')
        };

        try {
            await fetch(`${FB_URL}/reports/${repId}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            document.getElementById('student-report-modal').classList.remove('open');
            med26Toast('✅ تم إرسال البلاغ بنجاح إلى صندوق البلاغات في لوحة الأدمن، شكراً لمساهمتك!');
        } catch (e) {
            med26Toast('⚠️ تعذر إرسال البلاغ، تأكد من اتصالك بالإنترنت.');
        } finally {
            btn.disabled = false; btn.innerText = `إرسال البلاغ لفريق ${IS_THEORY ? 'التجميعات' : 'العملي'} 🚩`;
        }
    };

    // ================= 4. فصل البوابة في index.html المستقلة + تذكّر الإقرار مدى الحياة (مرة واحدة فقط) =================
    let _med26PortalInitialized = false;
    function setupNeutralDisclaimerAndPortal() {
        if (_med26PortalInitialized) return;
        _med26PortalInitialized = true;

        // إخفاء أي نافذة تحذير قديمة لأن الإقرار أصبح مدمجاً مرة واحدة فقط في البوابة المستقلة index.html
        const oldDisc = document.getElementById('disclaimer-modal');
        if (oldDisc) { oldDisc.style.display = 'none'; oldDisc.innerHTML = ''; }
        document.body.classList.remove('modal-open');
        document.documentElement.classList.add('session-agreed');
        sessionStorage.setItem('med26_session_agreed', '1');
        if (localStorage.getItem('med26_pledge_agreed_forever') === '1') {
            sessionStorage.setItem('med26_session_agreed', '1');
        }

        // دعم الروابط المباشرة لتحدي 1v1 أو لمحطة محددة مباشرة
        const params = new URLSearchParams(window.location.search);
        if (params.get('challenge') || params.get('station')) {
            window.addEventListener('DOMContentLoaded', () => {
                setTimeout(() => { if (typeof window.acceptDisclaimer === 'function') window.acceptDisclaimer(); }, 350);
            });
        }
    }

    // ================= 5. مزامنة الـ Checklist (لابات للعملي / محاضرات للنظري) =================
    function syncChecklistLabs(visibleSubjects) {
        if (!Array.isArray(visibleSubjects)) return;
        const labsArr = getLabsArray();
        const rebuilt = [];
        let seq = 1;

        visibleSubjects.forEach(sub => {
            if (sub.hidden) return;
            const subName = sub.name;
            const subColor = sub.color || (IS_THEORY ? '#e11d38' : '#10b981');
            (sub.labs || []).forEach(labObj => {
                if (labObj.hidden || !labObj.name) return;
                const cleanTitle = labObj.name;

                const orig = !IS_THEORY ? ORIGINAL_CHECKLIST_SNAPSHOT.find(o => {
                    const sameSub = o.subject.toLowerCase() === subName.toLowerCase();
                    const oT = o.title.toLowerCase(), cT = cleanTitle.toLowerCase();
                    return sameSub && (oT === cT || oT.includes(cT.slice(0, 10)) || cT.includes(oT.slice(0, 10)));
                }) : null;

                rebuilt.push({
                    id: orig ? orig.id : `cl_${CURRENT_TRACK}_${slugifyId(subName)}_${slugifyId(cleanTitle)}`,
                    num: seq++,
                    subject: subName,
                    title: cleanTitle,
                    color: subColor,
                    keywords: (orig && Array.isArray(orig.keywords))
                        ? orig.keywords
                        : cleanTitle.toLowerCase().split(/\s+/).filter(w => w.length > 2)
                });
            });
        });

        labsArr.splice(0, labsArr.length, ...rebuilt);
        window.F2_OSPE_LABS = labsArr;

        window.detectStationLabId = function(station) {
            const sub = (station.sub || station.subject || '').toLowerCase().trim();
            const labRaw = (station.lab || '').toLowerCase().trim();
            const text = `${station.title || ''} ${labRaw} ${station.q || ''} ${station.a || ''}`.toLowerCase();
            const subjLabs = labsArr.filter(l => l.subject.toLowerCase() === sub || sub.includes(l.subject.toLowerCase().slice(0, 4)));
            if (subjLabs.length === 1) return subjLabs[0].id;
            const exact = subjLabs.find(l => l.title.toLowerCase() === labRaw || labRaw.includes(l.title.toLowerCase()) || l.title.toLowerCase().includes(labRaw));
            if (exact) return exact.id;
            for (const lab of subjLabs) {
                if ((lab.keywords || []).some(kw => text.includes(kw))) return lab.id;
            }
            return subjLabs.length > 0 ? subjLabs[0].id : null;
        };

        const unitWord = IS_THEORY ? 'محاضرة' : 'لاب';
        window.updateChecklistProgressUI = function() {
            const data = typeof getChecklistData === 'function' ? getChecklistData() : {};
            const totalLabs = labsArr.length;
            const checkFields = ['study1', 'rev1', 'rev2', 'rev3', 'qs'];
            let totalChecks = 0, studiedLabs = 0;

            labsArr.forEach(lab => {
                const row = data[lab.id] || {};
                if (row.study1) studiedLabs++;
                checkFields.forEach(f => { if (row[f]) totalChecks++; });
            });

            const pct = totalLabs > 0 ? Math.round((totalChecks / (totalLabs * 5)) * 100) : 0;
            const bar = document.getElementById('cl-progress-bar');
            const txt = document.getElementById('cl-progress-text');
            const badge = document.getElementById('nav-cl-badge');
            const heroLabs = document.getElementById('hero-quick-labs');

            if (bar) bar.style.width = `${pct}%`;
            if (txt) txt.innerText = totalLabs > 0
                ? `أنجزت مذاكرة ${studiedLabs} من ${totalLabs} ${unitWord} (${pct}% من إجمالي المراجعات والأسئلة) 🎉`
                : `لا توجد ${IS_THEORY ? 'محاضرات' : 'لابات'} مضافة حالياً — ستظهر تلقائياً فور إضافتها من الأدمن`;
            if (badge) badge.innerText = `${studiedLabs}/${totalLabs}`;
            if (heroLabs) heroLabs.innerText = `✅ ${studiedLabs}/${totalLabs} ${unitWord} (${totalLabs > 0 ? Math.round((studiedLabs / totalLabs) * 100) : 0}%)`;
        };

        window.updateChecklistProgressUI();

        const clModal = document.getElementById('f2-checklist-modal');
        if (clModal && !clModal.classList.contains('hidden') && typeof window.openLabChecklistModal === 'function') {
            window.openLabChecklistModal();
        }
    }

    function hookChecklistModalTitle() {
        const origOpen = window.openLabChecklistModal;
        if (typeof origOpen === 'function' && !origOpen._v8Wrapped) {
            window.openLabChecklistModal = function(...args) {
                const res = origOpen.apply(this, args);
                const modal = document.getElementById('f2-checklist-modal');
                if (modal) {
                    const count = getLabsArray().length;
                    const h2 = modal.querySelector('h2');
                    if (h2) h2.innerHTML = IS_THEORY
                        ? `✅ خطة وChecklist محاضرات النظري (${count} Lectures)`
                        : `✅ خطة وChecklist لابات F2 OSPE (${count} Labs)`;
                    if (IS_THEORY) {
                        const tbody = modal.querySelector('tbody');
                        if (tbody && count === 0) {
                            tbody.innerHTML = `<tr><td colspan="9" class="p-8 text-center text-sm font-bold text-rose-200">📚 لا توجد محاضرات نظري مضافة بعد — ستظهر هنا تلقائياً فور إضافتها من لوحة الأدمن.</td></tr>`;
                        }
                        applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
                    }
                }
                if (typeof window.updateChecklistProgressUI === 'function') window.updateChecklistProgressUI();
                return res;
            };
            window.openLabChecklistModal._v8Wrapped = true;
        }
    }

    // ================= 6. مزامنة التدريب المخصص (المواد + المحاضرات/اللابات الفرعية) =================
    function syncCustomTrainingSection(visibleSubjects) {
        const customSubjectsEl = document.getElementById('custom-subjects');
        if (!customSubjectsEl || !Array.isArray(visibleSubjects)) return;

        const labsArr = getLabsArray();
        const subGroupWord = IS_THEORY ? 'محاضرات' : 'لابات';
        const accentColor = IS_THEORY ? '#e11d38' : '#cfa96b';

        if (visibleSubjects.length === 0) {
            customSubjectsEl.innerHTML = `<div class="col-span-full text-center py-6 px-4 rounded-xl bg-[var(--bg-card)] border border-dashed border-[var(--border-color)] text-xs font-bold text-[var(--text-muted)]">📚 لا توجد مواد مضافة في هذا القسم بعد — ستظهر تلقائياً فور إضافتها من لوحة الأدمن.</div>`;
        } else {
            customSubjectsEl.innerHTML = visibleSubjects.map(sub => {
                const subName = sub.name;
                const subColor = sub.color || accentColor;
                const rgb = hexToRgbTuple(subColor);
                const subLabs = labsArr.filter(l => l.subject.toLowerCase() === subName.toLowerCase());

                return `
                    <label class="med26-custom-subcard flex flex-col gap-2 cursor-pointer" style="border-top: 2px solid ${subColor};">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                                <input type="checkbox" class="custom-sub-main-cb med26-cl-cb shrink-0" style="accent-color:${accentColor}" value="${subName.replace(/"/g, '&quot;')}" checked>
                                <span class="w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0" style="background:rgba(${rgb},0.16); color:${subColor}; border:1px solid rgba(${rgb},0.38);">${window.getMed26SubjectIconSvg(subName, 15)}</span>
                                <span class="font-black text-xs sm:text-sm truncate" style="color:${subColor}">${subName}</span>
                            </div>
                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-black/40 border border-white/10 text-[var(--text-muted)] shrink-0">${subLabs.length} ${subGroupWord}</span>
                        </div>
                        <div class="sublabs-container-box w-full mt-1 pt-2 border-t border-white/10 space-y-1 text-right" dir="rtl" onclick="event.stopPropagation()">
                            <div class="text-[10.5px] font-black text-[var(--gold-bright)] mb-1 flex justify-between items-center px-1">
                                <span>${IS_THEORY ? '📖' : '🔬'} ${subGroupWord} ${subName}:</span>
                                <div class="flex items-center gap-2">
                                    <button type="button" onclick="event.preventDefault();event.stopPropagation();this.closest('.sublabs-container-box').querySelectorAll('.sublab-cb').forEach(c=>c.checked=true);if(typeof updateCustomCount==='function')updateCustomCount();" class="text-[10px] text-emerald-400 hover:underline font-extrabold">الكل</button>
                                    <button type="button" onclick="event.preventDefault();event.stopPropagation();this.closest('.sublabs-container-box').querySelectorAll('.sublab-cb').forEach(c=>c.checked=false);if(typeof updateCustomCount==='function')updateCustomCount();" class="text-[10px] text-rose-300 hover:underline font-extrabold">مسح</button>
                                </div>
                            </div>
                            ${subLabs.map(lab => `
                                <label onclick="event.stopPropagation()" class="med26-custom-lab-row text-[11px] text-[var(--text-main)]">
                                    <input type="checkbox" class="sublab-cb w-3.5 h-3.5 rounded shrink-0" style="accent-color:${accentColor}" data-subject="${subName.replace(/"/g, '&quot;')}" data-lab-title="${lab.title.replace(/"/g, '&quot;')}" value="${lab.id}" checked>
                                    <span class="flex-1 font-bold truncate" dir="ltr" style="text-align:left">${String(lab.num).padStart(2, '0')}. ${lab.title}</span>
                                </label>
                            `).join('')}
                        </div>
                    </label>
                `;
            }).join('');
        }

        customSubjectsEl.querySelectorAll('.custom-sub-main-cb').forEach(cb => {
            cb.addEventListener('change', () => {
                const box = cb.closest('label')?.querySelector('.sublabs-container-box');
                if (box) box.classList.toggle('hidden', !cb.checked);
                if (typeof window.updateCustomCount === 'function') window.updateCustomCount();
            });
        });
        customSubjectsEl.querySelectorAll('.sublab-cb').forEach(cb => {
            cb.addEventListener('change', () => { if (typeof window.updateCustomCount === 'function') window.updateCustomCount(); });
        });

        window.getCustomFilteredList = function() {
            const qArr = getQuestionsArray().filter(window.isQuestionVisibleInTrack);
            const checkedSubjects = Array.from(document.querySelectorAll('#custom-subjects .custom-sub-main-cb:checked')).map(i => i.value);
            const checkedSubLabCbs = Array.from(document.querySelectorAll('#custom-subjects .sublab-cb:checked'));
            const checkedLabIds = checkedSubLabCbs.map(c => c.value);
            const checkedLabTitles = checkedSubLabCbs.map(c => (c.dataset.labTitle || '').toLowerCase());
            const hasSubLabs = document.querySelectorAll('#custom-subjects .sublab-cb').length > 0;

            const allYearVals = Array.from(document.querySelectorAll('#custom-years input')).map(i => i.value);
            const checkedYears = Array.from(document.querySelectorAll('#custom-years input:checked')).map(i => i.value);
            const catEl = document.querySelector('input[name="custom-cat"]:checked');
            const cat = catEl ? catEl.value : 'all';
            const qType = document.getElementById('custom-type')?.value || 'all';
            const highYieldOnly = !!document.getElementById('custom-highyield')?.checked;

            const checkedSubjectsLow = checkedSubjects.map(s => String(s || '').trim().toLowerCase());
            const filteredCustom = qArr.filter(q => {
                if (!checkedSubjectsLow.includes(String(q.subject || '').trim().toLowerCase())) return false;
                if (hasSubLabs) {
                    const qLabLow = (q.lab || '').toLowerCase();
                    const labId = typeof window.detectStationLabId === 'function' ? window.detectStationLabId(q) : null;
                    const matchById = labId && checkedLabIds.includes(labId);
                    const matchByTitle = checkedLabTitles.some(t => t && (qLabLow === t || qLabLow.includes(t) || t.includes(qLabLow)));
                    if (!matchById && !matchByTitle) return false;
                }
                if (cat !== 'all' && q.category !== cat) return false;
                const yrStr = String(q.year || '').replace(/[^\d]/g, '');
                if (q.category === 'compilation' && yrStr && allYearVals.includes(yrStr) && !checkedYears.includes(yrStr)) return false;
                if (qType !== 'all' && q.type !== qType) return false;
                if (highYieldOnly && !q.highYield) return false;
                return true;
            });
            return IS_THEORY ? sortTheoryQuestionsForSession(filteredCustom) : filteredCustom;
        };

        if (typeof window.updateCustomCount === 'function') window.updateCustomCount();
    }

    // ================= 7. مزامنة شبكة المواد في الرئيسية + حالة النظري الفارغ + المراجعة السريعة =================
    let selectedCompSubjectName = null;
    let selectedCompCatFilter = 'all';
    let selectedCompLecSearch = '';
    let expandedCompLabKey = null;
    let compHoverIntentTimer = null;

    function matchQuestionToLab(q, labName) {
        const qLabLow = String(q?.lab || '').trim().toLowerCase();
        const labLow = String(labName || '').trim().toLowerCase();
        if (!labLow) return false;
        if (qLabLow === labLow) return true;
        if (IS_THEORY) return false;
        return qLabLow.includes(labLow) || (qLabLow.length > 3 && labLow.includes(qLabLow));
    }

    function updateCompIndicatorPos() {
        const ind = document.getElementById('comp-editorial-indicator');
        const activeRow = document.querySelector('#comp-subject-rows .comp-editorial-row.is-active');
        if (!ind || !activeRow) return;
        const accent = activeRow.dataset.accent || '#cfa96b';
        ind.style.transform = `translate3d(0, ${activeRow.offsetTop}px, 0)`;
        ind.style.height = `${activeRow.offsetHeight}px`;
        ind.style.backgroundColor = accent;
        ind.style.boxShadow = `0 0 22px ${accent}`;
    }

    window.setCompSubjectCatFilter = function(cat) {
        selectedCompCatFilter = ['all', 'compilation', 'practice'].includes(cat) ? cat : 'all';
        renderCompSubjectPreview(window.MED26_DYNAMIC_SUBJECTS || [], selectedCompSubjectName, false);
    };

    window.setCompLecSearchQuery = function(val) {
        selectedCompLecSearch = String(val || '');
        renderCompSubjectPreview(window.MED26_DYNAMIC_SUBJECTS || [], selectedCompSubjectName, false);
    };

    window.toggleCompLectureAccordion = function(labKey) {
        expandedCompLabKey = (expandedCompLabKey === labKey) ? null : labKey;
        document.querySelectorAll('#comp-lec-pathway .comp-lec-item').forEach(item => {
            item.classList.toggle('is-open', item.dataset.labKey === expandedCompLabKey);
        });
    };

    function renderCompSubjectPreview(visibleSubjects, subName, animatePanel = true) {
        const panel = document.getElementById('comp-preview-panel');
        if (!panel) return;
        const sub = (visibleSubjects || []).find(s => s.name === subName) || (visibleSubjects || [])[0];
        if (!sub) { panel.innerHTML = ''; return; }

        selectedCompSubjectName = sub.name;
        const qArr = getQuestionsArray().filter(window.isQuestionVisibleInTrack);
        const labsArr = getLabsArray();
        const checklistData = typeof getChecklistData === 'function' ? getChecklistData() : {};
        const itemUnit = IS_THEORY ? 'سؤال' : 'محطة';
        const subTagWord = IS_THEORY ? 'محاضرات' : 'معامل';
        const subColor = sub.color || '#cfa96b';
        const rgb = hexToRgbTuple(subColor);
        const visibleLabs = (sub.labs || []).filter(l => !l.hidden);
        const subNameLow = sub.name.trim().toLowerCase();
        const subQs = qArr.filter(q => String(q.subject || '').trim().toLowerCase() === subNameLow);
        const subCompQs = subQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'compilation');
        const subPracQs = subQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'practice');
        const subCompPracQs = subQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'comprehensive');
        const doneSub = subQs.filter(q => (typeof masteredIds !== 'undefined') && masteredIds.includes(q.id)).length;
        const subPct = subQs.length ? Math.round((doneSub / subQs.length) * 100) : 0;
        const safeSubAttr = sub.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const searchLow = selectedCompLecSearch.trim().toLowerCase();

        // بناء قائمة المحاضرات/اللابات مع حساب التجميعات والتدريبات والتدريبات الشاملة لكل محاضرة بدقة
        const labEntries = visibleLabs.map((labObj, lIdx) => {
            const labName = labObj.name;
            const labQs = subQs.filter(q => matchQuestionToLab(q, labName));
            const compQs = labQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'compilation');
            const pracQs = labQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'practice');
            const compPracQs = labQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'comprehensive');
            const doneLab = labQs.filter(q => (typeof masteredIds !== 'undefined') && masteredIds.includes(q.id)).length;
            const labPct = labQs.length ? Math.round((doneLab / labQs.length) * 100) : 0;
            const clObj = labsArr.find(l => l.subject.trim().toLowerCase() === subNameLow && l.title.trim().toLowerCase() === labName.trim().toLowerCase());
            const isCheckedInCl = !!(clObj && checklistData[clObj.id] && checklistData[clObj.id].study1);
            const isDone = (labQs.length > 0 && labPct === 100) || isCheckedInCl;
            return {
                idx: lIdx,
                numStr: String(lIdx + 1).padStart(2, '0'),
                key: `${sub.name}::${labName}`,
                name: labName,
                allCount: labQs.length,
                compCount: compQs.length,
                pracCount: pracQs.length,
                compPracCount: compPracQs.length,
                doneLab,
                labPct,
                isDone
            };
        });

        const filteredEntries = labEntries.filter(en => {
            if (searchLow && !en.name.toLowerCase().includes(searchLow)) return false;
            if (selectedCompCatFilter === 'compilation' && en.compCount === 0 && subCompQs.length > 0) return false;
            if (selectedCompCatFilter === 'practice' && en.pracCount === 0 && subPracQs.length > 0) return false;
            if (selectedCompCatFilter === 'comprehensive' && en.compPracCount === 0 && subCompPracQs.length > 0) return false;
            return true;
        });

        if (!expandedCompLabKey || !filteredEntries.some(e => e.key === expandedCompLabKey)) {
            expandedCompLabKey = filteredEntries.length ? filteredEntries[0].key : null;
        }

        const lecturesPathwayHtml = filteredEntries.length
            ? filteredEntries.map((en, i) => {
                const safeLab = en.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                const safeKey = en.key.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                const isOpen = en.key === expandedCompLabKey;
                const isNoCompLab = !IS_THEORY && en.compCount === 0 && en.name.trim().toLowerCase().includes('laboratory identification of fungal');
                const compBadgeHtml = isNoCompLab
                    ? `<span class="px-2 py-0.5 rounded-full bg-black/35 border border-white/15 text-[var(--text-muted)]">📌 لا توجد تجميعات</span>`
                    : `<span class="px-2 py-0.5 rounded-full bg-black/35 border border-[#cfa96b]/30 text-[#ebd2a4]">📌 تجميعات: ${en.compCount}</span>`;
                const compBtnHtml = isNoCompLab
                    ? `<button type="button" disabled class="comp-lec-action-btn is-comp opacity-55 cursor-not-allowed"><span>📌 لا توجد تجميعات</span></button>`
                    : `<button type="button" onclick="startTraining({subject:'${safeSubAttr}', lab:'${safeLab}', category:'compilation'})" class="comp-lec-action-btn is-comp"><span>📌 التجميعات (${en.compCount})</span></button>`;
                return `
                    <div data-lab-key="${en.key.replace(/"/g, '&quot;')}"
                        class="comp-lec-item ${isOpen ? 'is-open' : ''} ${en.isDone ? 'is-done' : ''}"
                        style="--lec-i:${Math.min(i, 12)}; --lec-accent:${subColor};">
                        <span class="comp-lec-node">${en.isDone ? '✓' : en.numStr}</span>
                        <button type="button" onclick="window.toggleCompLectureAccordion('${safeKey}')" class="comp-lec-head">
                            <div class="min-w-0 flex-1 space-y-1">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="text-xs sm:text-sm font-black text-[var(--text-main)] truncate" dir="auto">${en.name}</span>
                                    <span class="text-[10px] font-black shrink-0" style="color:${en.isDone ? '#34d399' : subColor}">${en.doneLab}/${en.allCount} ${itemUnit}</span>
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[var(--text-muted)]">
                                    ${compBadgeHtml}
                                    <span class="px-2 py-0.5 rounded-full bg-black/35 border border-sky-400/25 text-sky-200">🧪 تدريبات: ${en.pracCount}</span>
                                    ${IS_THEORY ? `<span class="comp-prac-mini-badge">🌟 تدريبات شاملة: ${en.compPracCount}</span>` : ''}
                                    ${en.isDone ? `<span class="text-emerald-400 font-extrabold">• ✓ مكتمل</span>` : ''}
                                </div>
                                <div class="w-full h-1 bg-black/35 rounded-full overflow-hidden mt-1">
                                    <div class="h-full transition-all duration-500" style="width:${en.labPct}%; background:${en.isDone ? '#10b981' : subColor};"></div>
                                </div>
                            </div>
                            <span class="comp-lec-chevron">▾</span>
                        </button>
                        <div class="comp-lec-drawer">
                            <div class="comp-lec-drawer-inner">
                                <div class="px-3.5 pb-3 pt-1 border-t border-white/10 ${IS_THEORY ? 'comp-lec-actions-grid has-4' : 'grid grid-cols-3 gap-2'}">
                                    <button type="button" onclick="startTraining({subject:'${safeSubAttr}', lab:'${safeLab}', category:'all'})" class="comp-lec-action-btn is-primary">
                                        <span>▶ الكل (${en.allCount})</span>
                                    </button>
                                    ${compBtnHtml}
                                    <button type="button" onclick="startTraining({subject:'${safeSubAttr}', lab:'${safeLab}', category:'practice'})" class="comp-lec-action-btn is-prac">
                                        <span>🧪 التدريبات (${en.pracCount})</span>
                                    </button>
                                    ${IS_THEORY ? `<button type="button" onclick="startTraining({subject:'${safeSubAttr}', lab:'${safeLab}', category:'comprehensive'})" class="comp-lec-action-btn is-comp-prac">
                                        <span>🌟 التدريبات الشاملة (${en.compPracCount})</span>
                                    </button>` : ''}
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }).join('')
            : `<div class="text-xs text-[var(--text-muted)] font-bold py-8 text-center bg-black/25 rounded-2xl border border-dashed border-white/10">لا توجد ${subTagWord} مطابقة لهذا الفلتر حالياً</div>`;

        if (animatePanel) {
            panel.classList.remove('comp-panel-animate');
            void panel.offsetWidth;
            panel.classList.add('comp-panel-animate');
        }

        panel.innerHTML = `
            <!-- رأس المادة الفخم (ثابت في الأعلى) -->
            <div class="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                <div class="flex items-center gap-3 min-w-0">
                    <span class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style="background:rgba(${rgb},0.16); color:${subColor}; border:1px solid rgba(${rgb},0.42);">
                        ${window.getMed26SubjectIconSvg(sub.name, 22)}
                    </span>
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-base sm:text-xl font-black text-white truncate">${sub.name}</h3>
                            <span class="med26-luxury-badge !py-0.5 !px-2.5 !text-[10px]">${visibleLabs.length} ${subTagWord}</span>
                        </div>
                        <p class="text-[11px] text-[var(--text-muted)] font-semibold">${subQs.length} ${itemUnit} • ${subCompQs.length} تجميعات • ${subPracQs.length} تدريبات${IS_THEORY ? ` • ${subCompPracQs.length} تدريبات شاملة` : ''}</p>
                    </div>
                </div>
                <span class="text-xs sm:text-sm font-black px-3 py-1 rounded-full bg-black/45 border border-[#cfa96b]/35" style="color:${subColor}">${subPct}%</span>
            </div>

            <!-- شريط تقدّم المادة (ثابت) -->
            <div class="shrink-0 w-full h-1.5 bg-black/45 rounded-full overflow-hidden">
                <div class="h-full transition-all duration-500" style="width:${subPct}%; background:linear-gradient(90deg, ${subColor}, var(--gold-primary));"></div>
            </div>

            <!-- شريط الفلترة والبحث الموحّد (ثابت دائماً حتى لا يتغير ارتفاع اللوحة أبداً) -->
            <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" onclick="window.setCompSubjectCatFilter('all')" class="comp-filter-tab ${selectedCompCatFilter === 'all' ? 'is-active' : ''}">الكل (${visibleLabs.length})</button>
                    <button type="button" onclick="window.setCompSubjectCatFilter('compilation')" class="comp-filter-tab ${selectedCompCatFilter === 'compilation' ? 'is-active' : ''}">📌 التجميعات (${subCompQs.length})</button>
                    <button type="button" onclick="window.setCompSubjectCatFilter('practice')" class="comp-filter-tab ${selectedCompCatFilter === 'practice' ? 'is-active' : ''}">🧪 التدريبات (${subPracQs.length})</button>
                    ${IS_THEORY ? `<button type="button" onclick="window.setCompSubjectCatFilter('comprehensive')" class="comp-filter-tab ${selectedCompCatFilter === 'comprehensive' ? 'is-active' : ''}">🌟 التدريبات الشاملة (${subCompPracQs.length})</button>` : ''}
                </div>
                <input type="text" value="${selectedCompLecSearch.replace(/"/g, '&quot;')}" oninput="window.setCompLecSearchQuery(this.value)" placeholder="🔍 ابحث في ${subTagWord}..." class="w-full sm:w-48 bg-black/40 border border-white/10 rounded-full px-3 py-1 text-[11px] font-bold text-white placeholder:text-[#9e9484] focus:outline-none focus:border-[#ebd2a4]/60">
            </div>

            <!-- قائمة المحاضرات/اللابات داخل مساحة ثابتة قابلة للتمرير بنعومة -->
            <div id="comp-lec-pathway" class="comp-lec-pathway space-y-2.5">
                <div class="comp-lec-rail"></div>
                ${lecturesPathwayHtml}
            </div>

            <!-- أزرار البدء الشامل للمادة كاملة (مثبتة أسفل اللوحة دائماً) -->
            <div class="mt-auto shrink-0 pt-3 border-t border-white/10 ${IS_THEORY ? 'comp-sub-actions-grid has-4' : 'grid grid-cols-1 sm:grid-cols-3 gap-2'}">
                <button type="button" onclick="startTraining({subject:'${safeSubAttr}', category:'all'})" class="gold-btn py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black text-center">▶ كل المادة (${subQs.length})</button>
                <button type="button" onclick="startTraining({subject:'${safeSubAttr}', category:'compilation'})" class="med26-slim-pill !rounded-xl py-2.5 px-3 text-xs sm:text-sm font-extrabold text-center">📌 كل التجميعات (${subCompQs.length})</button>
                <button type="button" onclick="startTraining({subject:'${safeSubAttr}', category:'practice'})" class="med26-slim-pill !rounded-xl py-2.5 px-3 text-xs sm:text-sm font-bold text-center">🧪 كل التدريبات (${subPracQs.length})</button>
                ${IS_THEORY ? `<button type="button" onclick="startTraining({subject:'${safeSubAttr}', category:'comprehensive'})" class="med26-slim-pill comp-sub-comp-prac-btn !rounded-xl py-2.5 px-3 text-xs sm:text-sm font-black text-center">🌟 كل التدريبات الشاملة (${subCompPracQs.length})</button>` : ''}
            </div>
        `;
    }

    window.hoverCompSubjectRow = function(subName) {
        if (document.documentElement.classList.contains('is-ipad-or-touch')) return;
        if (window.matchMedia && window.matchMedia('(hover: none)').matches) return;
        if (selectedCompSubjectName === subName) return;
        clearTimeout(compHoverIntentTimer);
        compHoverIntentTimer = setTimeout(() => {
            window.selectCompSubjectRow(subName);
        }, 75);
    };

    window.selectCompSubjectRow = function(subName) {
        clearTimeout(compHoverIntentTimer);
        const changed = selectedCompSubjectName !== subName;
        if (changed) {
            selectedCompLecSearch = '';
            expandedCompLabKey = null;
        }
        selectedCompSubjectName = subName;
        const rows = document.querySelectorAll('#comp-subject-rows .comp-editorial-row');
        rows.forEach(r => {
            r.classList.toggle('is-active', r.dataset.subName === subName);
        });
        updateCompIndicatorPos();
        renderCompSubjectPreview(window.MED26_DYNAMIC_SUBJECTS || [], subName, changed);
    };

    function syncHomeSubjectsGrid(visibleSubjects) {
        const fallbackGrid = document.getElementById('comp-empty-fallback');
        const rowsWrap = document.getElementById('comp-subject-rows');
        const stageEl = document.getElementById('comp-editorial-stage');
        const counterEl = document.getElementById('comp-subjects-counter');
        if (!Array.isArray(visibleSubjects)) return;

        const qArr = getQuestionsArray().filter(window.isQuestionVisibleInTrack);
        const itemUnit = IS_THEORY ? 'سؤال' : 'محطة';
        const subTagWord = IS_THEORY ? 'محاضرات' : 'معامل';

        if (counterEl) counterEl.innerText = `${visibleSubjects.length} مواد`;

        if (visibleSubjects.length === 0) {
            if (stageEl) stageEl.classList.add('hidden');
            if (fallbackGrid) {
                fallbackGrid.classList.remove('hidden');
                fallbackGrid.classList.add('grid');
                fallbackGrid.innerHTML = `
                    <div class="md:col-span-2 med26-obsidian-card rounded-3xl p-8 sm:p-12 text-center space-y-4">
                        <img data-logo alt="MED26" class="h-16 sm:h-20 mx-auto object-contain">
                        <div class="med26-luxury-badge mx-auto">
                            <span>✦</span><span>${IS_THEORY ? 'قسم تجميعات النظري • MED26' : 'قسم تجميعات العملي • MED26'}</span>
                        </div>
                        <h3 class="text-xl sm:text-2xl font-black text-white">${IS_THEORY ? 'تمت أرشفة أسئلة الميد — القسم جاهز لأسئلة الفاينل ✨' : 'لم يتم إضافة مواد بعد في هذا القسم'}</h3>
                        <p class="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl mx-auto font-bold leading-relaxed">
                            ${IS_THEORY ? 'سيتم رفع تجميعات وأسئلة الفاينل الجديدة هنا قريباً بإذن الله، وبمجرد نشرها ستظهر تلقائياً!' : 'يعمل فريق العملي حالياً على إضافة المواد والمعامل والأسئلة، وبمجرد نشرها ستظهر هنا تلقائياً!'}
                        </p>
                    </div>
                `;
            }
            if (typeof loadTransparentLogo === 'function') loadTransparentLogo();
            return;
        }

        if (stageEl) stageEl.classList.remove('hidden');
        if (fallbackGrid) { fallbackGrid.classList.add('hidden'); fallbackGrid.classList.remove('grid'); }

        if (!selectedCompSubjectName || !visibleSubjects.some(s => s.name === selectedCompSubjectName)) {
            selectedCompSubjectName = visibleSubjects[0].name;
        }

        if (rowsWrap) {
            rowsWrap.innerHTML = visibleSubjects.map((sub, idx) => {
                const subColor = sub.color || '#cfa96b';
                const visibleLabs = (sub.labs || []).filter(l => !l.hidden);
                const subQs = qArr.filter(q => String(q.subject || '').trim().toLowerCase() === sub.name.trim().toLowerCase());
                const compCnt = subQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'compilation').length;
                const pracCnt = subQs.filter(q => String(q.category || 'compilation').trim().toLowerCase() === 'practice').length;
                const doneSub = subQs.filter(q => (typeof masteredIds !== 'undefined') && masteredIds.includes(q.id)).length;
                const isAct = sub.name === selectedCompSubjectName;
                const safeSub = sub.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                const numStr = String(idx + 1).padStart(2, '0');

                return `
                    <button type="button" data-sub-name="${sub.name.replace(/"/g, '&quot;')}" data-accent="${subColor}"
                        onmouseenter="window.hoverCompSubjectRow('${safeSub}')"
                        onclick="window.selectCompSubjectRow('${safeSub}')"
                        class="comp-editorial-row ${isAct ? 'is-active' : ''}"
                        style="--row-accent:${subColor}; --row-i:${idx};">
                        <div class="flex items-start gap-3.5 min-w-0 flex-1">
                            <span class="comp-row-num pt-1.5">${numStr}</span>
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-2.5 flex-wrap">
                                    <span class="comp-row-title">${sub.name}</span>
                                    <span class="comp-row-pill">${visibleLabs.length} ${subTagWord}</span>
                                </div>
                                <div class="text-[11.5px] text-[var(--text-muted)] font-bold mt-1 flex flex-wrap items-center gap-2">
                                    <span>${doneSub}/${subQs.length} ${itemUnit}</span>
                                    <span class="opacity-40">•</span>
                                    <span>تجميعات ${compCnt}</span>
                                    <span class="opacity-40">•</span>
                                    <span>تدريبات ${pracCnt}</span>
                                </div>
                            </div>
                        </div>
                        <span class="comp-row-arrow">⬅</span>
                    </button>
                `;
            }).join('');

            requestAnimationFrame(() => updateCompIndicatorPos());
        }

        renderCompSubjectPreview(visibleSubjects, selectedCompSubjectName, false);
        if (typeof loadTransparentLogo === 'function') loadTransparentLogo();
    }

    function syncAtlasSubjectFilters(visibleSubjects) {
        const bar = document.getElementById('atlas-filter-bar');
        if (!bar || !Array.isArray(visibleSubjects)) return;
        const curr = (typeof currentAtlasFilter !== 'undefined') ? currentAtlasFilter : 'ALL';
        bar.innerHTML = `<button onclick="filterAtlas('ALL')" data-sub="ALL" class="pill-btn ${curr === 'ALL' ? 'active' : ''} px-3.5 py-2 rounded-xl text-xs font-bold">الكل</button>` +
            visibleSubjects.map(s => {
                const safeSub = s.name.replace(/'/g, "\\'");
                return `<button onclick="filterAtlas('${safeSub}')" data-sub="${s.name.replace(/"/g, '&quot;')}" class="pill-btn ${curr === s.name ? 'active' : ''} px-3.5 py-2 rounded-xl text-xs font-bold">${s.name}</button>`;
            }).join('');
    }

    // ================= 8. سؤال اليوم السريع + المراجعة السريعة + بطاقة النتيجة الحمراء في النظري =================
    function hookTheorySpecialFeatures() {
        // سؤال اليوم السريع (يعمل مع الأسئلة النظرية حتى لو بدون صور!)
        window.pickRandomSpotOfTheDay = function(forceRandom = false) {
            const visibleQs = getQuestionsArray().filter(window.isQuestionVisibleInTrack);
            const pool = IS_THEORY ? visibleQs : visibleQs.filter(q => !q.noSample);
            const imgEl = document.getElementById('spot-day-img');
            const imgWrap = imgEl?.parentElement;
            const subEl = document.getElementById('spot-day-sub');
            const qEl = document.getElementById('spot-day-q');
            const ansBox = document.getElementById('spot-day-ans');
            const revBtn = document.getElementById('spot-day-reveal-btn');

            if (!pool.length) {
                window.currentSpotStation = null;
                if (imgWrap) imgWrap.classList.add('hidden');
                if (subEl) subEl.innerText = IS_THEORY ? 'بانتظار إضافة أسئلة النظري' : 'لا توجد عينات';
                if (qEl) { qEl.dir = 'rtl'; qEl.style.textAlign = 'center'; qEl.innerText = '⏳ سيتم عرض سؤال اليوم هنا تلقائياً فور إضافة أول سؤال من لوحة الأدمن.'; }
                if (revBtn) revBtn.classList.add('hidden');
                if (ansBox) ansBox.classList.add('hidden');
                return;
            }

            if (!forceRandom) {
                const daySeed = new Date().getDate() + new Date().getMonth() * 31;
                window.currentSpotStation = pool[daySeed % pool.length];
            } else {
                window.currentSpotStation = pool[Math.floor(Math.random() * pool.length)];
            }

            const q = window.currentSpotStation;
            if (!q || !qEl) return;
            const hasImg = !!q.customImage || (!q.noSample && !IS_THEORY);
            if (imgWrap) imgWrap.classList.toggle('hidden', !hasImg);
            if (hasImg && imgEl) window.setSlideSource(imgEl, q.page, q.slot || 0, false);
            if (subEl) subEl.innerText = `${q.subject} • ${q.lab} (${q.year || ''})`;
            qEl.dir = 'ltr'; qEl.style.textAlign = 'left';
            qEl.innerText = q.q;
            if (ansBox) { ansBox.innerHTML = q.a; ansBox.classList.add('hidden'); }
            if (revBtn) revBtn.classList.remove('hidden');
        };

        // المراجعة السريعة (الأطلس) في النظري تعرض جميع أسئلة النظري النصية والمصورة
        if (IS_THEORY) {
            const origRenderAtlas = window.renderAtlasGrid;
            window.renderAtlasGrid = function() {
                const grid = document.getElementById('atlas-grid');
                if (!grid) return;
                const query = (document.getElementById('atlas-search')?.value || '').toLowerCase().trim();
                const filtered = getQuestionsArray().filter(q => {
                    if (!window.isQuestionVisibleInTrack(q)) return false;
                    if (typeof currentAtlasFilter !== 'undefined' && currentAtlasFilter !== 'ALL' && String(q.subject || '').trim().toLowerCase() !== String(currentAtlasFilter).trim().toLowerCase()) return false;
                    if (query && !(q.q || '').toLowerCase().includes(query) && !(q.a || '').toLowerCase().includes(query) && !(q.lab || '').toLowerCase().includes(query)) return false;
                    return true;
                });

                if (!filtered.length) {
                    grid.innerHTML = `<div class="col-span-full text-center py-10 text-sm font-bold text-[var(--text-muted)]">📖 لا توجد أسئلة نظري مضافة بعد للمراجعة السريعة.</div>`;
                    return;
                }

                const sortedAtlas = sortTheoryQuestionsForSession(filtered);
                grid.innerHTML = sortedAtlas.map(q => {
                    const imgHtml = q.customImage
                        ? `<div class="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-2 flex items-center justify-center"><img src="${q.customImage}" loading="lazy" onclick="openZoomModal(this.src)" class="w-full h-40 object-contain rounded-lg cursor-zoom-in"></div>`
                        : '';
                    const tagMeta = q.badgeText || q.year || '';
                    const safeRef = q.refSlide ? String(q.refSlide).replace(/'/g, "\'") : '';
                    const refBtnHtml = q.refSlide
                        ? `<button type="button" onclick="window.openTheoryRefSlide('${safeRef}')" class="pill-btn px-3 py-1.5 rounded-xl text-xs font-extrabold text-sky-300 border-sky-400/40">📄 ${q.refSlideLabel || 'Slide'}</button>`
                        : '';
                    return `
                        <div class="app-card rounded-2xl p-4 flex flex-col justify-between space-y-3">
                            <div class="space-y-2.5">
                                <div class="flex justify-between items-center gap-1">
                                    <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase bg-rose-500/20 text-rose-200 border border-rose-400/40">${q.subject}</span>
                                    <span class="text-[11px] text-[var(--text-muted)] font-bold truncate">${q.lab}${tagMeta ? ' (' + tagMeta + ')' : ''}</span>
                                </div>
                                ${imgHtml}
                                <div class="text-xs sm:text-sm font-extrabold text-white text-left leading-relaxed" dir="ltr">${q.q}</div>
                                <div class="bg-emerald-950/35 border border-emerald-500/40 rounded-xl p-3 text-left text-xs font-bold leading-relaxed" dir="ltr">${q.a}</div>
                            </div>
                            <div class="flex justify-between items-center gap-2 pt-2 border-t border-[var(--border-color)]">
                                <div>${refBtnHtml}</div>
                                <button onclick="openStationFromAtlas(${q.id})" class="gold-btn px-3.5 py-1.5 rounded-xl text-xs font-black">تدرّب على السؤال ⬅️</button>
                            </div>
                        </div>
                    `;
                }).join('');
            };

            // استئناف الجلسة الأخيرة للنظري بشكل منفصل عن العملي
            window.saveLastSessionState = function() {
                if (document.getElementById('view-trainer')?.classList.contains('hidden')) return;
                const q = currentList[currentIndex];
                if (!q) return;
                localStorage.setItem('med26_theory_last_session', JSON.stringify({
                    title: document.getElementById('trainer-title')?.innerText || q.subject,
                    subject: q.subject, lab: q.lab, stationId: q.id, index: currentIndex,
                    ids: currentList.map(i => i.id), savedAt: Date.now()
                }));
                window.updateContinueSessionBtnUI();
            };

            window.updateContinueSessionBtnUI = function() {
                const subTxt = document.getElementById('continue-session-subtext');
                if (!subTxt) return;
                try {
                    const st = JSON.parse(localStorage.getItem('med26_theory_last_session') || 'null');
                    if (st && st.ids?.length) {
                        subTxt.innerText = `${st.subject} • ${st.lab} (السؤال ${(st.index || 0) + 1} من ${st.ids.length})`;
                        return;
                    }
                } catch (e) {}
                subTxt.innerText = 'ابدأ بالأسئلة الأكثر تكراراً في النظري (High-Yield)';
            };

            window.resumeLastSession = function() {
                try {
                    const st = JSON.parse(localStorage.getItem('med26_theory_last_session') || 'null');
                    const list = (st?.ids || []).map(id => getQuestionsArray().find(q => q.id === id && window.isQuestionVisibleInTrack(q))).filter(Boolean);
                    if (list.length) {
                        currentList = list; currentIndex = Math.min(st.index || 0, list.length - 1);
                        isExamSimulator = false; isBlitzMode = false; activeTimerSeconds = 0; sessionResults = {}; sessionStartTime = Date.now();
                        document.getElementById('trainer-title').innerText = st.title || 'استئناف الجلسة السابقة';
                        switchView('trainer'); renderQuestion(); return;
                    }
                } catch (e) {}
                startTraining({ highYield: true });
            };

            // بطاقة النتيجة الفخمة بالهوية الحمراء عند الحفظ كصورة
            window.downloadScoreCardImage = function() {
                const canvas = document.createElement('canvas');
                canvas.width = 1080; canvas.height = 680;
                const ctx = canvas.getContext('2d');
                const grad = ctx.createLinearGradient(0, 0, 1080, 680);
                grad.addColorStop(0, '#5c0c14'); grad.addColorStop(0.5, '#1b070a'); grad.addColorStop(1, '#4a0b13');
                ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 680);
                ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 5; ctx.strokeRect(28, 28, 1024, 624);
                ctx.fillStyle = '#fda4af'; ctx.font = 'bold 28px Cairo, sans-serif'; ctx.textAlign = 'center';
                ctx.fillText('MED26 THEORY QUESTION BANK • OFFICIAL SCORE CARD', 540, 105);
                ctx.fillStyle = '#ffffff'; ctx.font = '900 96px Cairo, Arial, sans-serif';
                ctx.fillText(document.getElementById('report-score-20').innerText, 540, 260);
                ctx.fillStyle = '#6ee7b7'; ctx.font = 'bold 30px Cairo, sans-serif';
                ctx.fillText(document.getElementById('report-score-badge').innerText, 540, 330);
                const boxes = [
                    { label: 'الأسئلة الصحيحة', val: document.getElementById('sc-correct').innerText, x: 220 },
                    { label: 'أعلى سلسلة (Combo)', val: document.getElementById('sc-streak').innerText, x: 540 },
                    { label: 'الوقت المستغرق', val: document.getElementById('sc-time').innerText, x: 860 }
                ];
                boxes.forEach(b => {
                    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(b.x - 135, 390, 270, 130);
                    ctx.strokeStyle = 'rgba(251, 113, 133, 0.5)'; ctx.strokeRect(b.x - 135, 390, 270, 130);
                    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 40px Cairo, sans-serif'; ctx.fillText(b.val, b.x, 455);
                    ctx.fillStyle = '#fecdd3'; ctx.font = 'bold 20px Cairo, sans-serif'; ctx.fillText(b.label, b.x, 498);
                });
                ctx.fillStyle = '#fecdd3'; ctx.font = 'bold 22px Arial, sans-serif';
                ctx.fillText('MED26 JAZAN UNIVERSITY  •  Done by Lester Crest', 540, 595);
                const link = document.createElement('a');
                link.download = 'MED26_Theory_ScoreCard.png';
                link.href = canvas.toDataURL('image/png');
                link.click();
            };
        }
    }

    // ================= 9. إبقاء المناضل AI شغالاً دائماً + حذف الردود الجاهزة عند التحديد =================
    function cleanupAlMunadilUI() {
        // 1. حذف رد المناضل (Viva Follow-up) أسفل الإجابة في الموقعين نهائياً
        document.getElementById('munadil-viva-followup-card')?.remove();

        // 2. حذف زر "اشرح لي يا المناضل" الجاهز داخل صندوق الإجابة
        document.querySelectorAll('#answer-box button').forEach(btn => {
            if ((btn.innerText || '').includes('اشرح لي يا المناضل')) btn.remove();
        });

        // 3. حذف أزرار الردود الجاهزة وعنوانها داخل نافذة المناضل (مع إبقاء مربع الكتابة وزر الإرسال اليدوي)
        const drawer = document.getElementById('ai-tutor-drawer');
        if (drawer) {
            const presetGrid = drawer.querySelector('.grid.grid-cols-2');
            if (presetGrid) {
                const prevTitle = presetGrid.previousElementSibling;
                if (prevTitle && (prevTitle.innerText || '').includes('اطلب من')) {
                    prevTitle.style.display = 'none';
                }
                presetGrid.style.display = 'none';
            }
        }
    }

    function setupAlMunadilAiHooks() {
        cleanupAlMunadilUI();

        // تعطيل إنشاء كرت الـ Viva أسفل الإجابة في الموقعين (العملي والنظري)
        window.injectVivaFollowupBox = function() {
            document.getElementById('munadil-viva-followup-card')?.remove();
        };

        // تعطيل دالة الردود الجاهزة نهائياً (الشات اليدوي عبر sendCustomAiMessage يبقى شغالاً 100%)
        window.askAiPreset = function() {
            if (typeof window.openAiTutor === 'function') window.openAiTutor();
            document.getElementById('ai-custom-input')?.focus();
        };

        // إبقاء مربع "المناضل | متابع للمحطة #..." لتجميعات العملي فقط، وحذفه من النظري وبقية الأقسام
        const attachContextFilter = () => {
            const prevUpdateCtx = window.updateAiTutorStationContext;
            if (typeof prevUpdateCtx === 'function' && !prevUpdateCtx._v9Filtered) {
                window.updateAiTutorStationContext = function() {
                    cleanupAlMunadilUI();
                    const chatBox = document.getElementById('ai-chat-messages');
                    const label = document.getElementById('ai-current-station-label');
                    const isTrainerOpen = !document.getElementById('view-trainer')?.classList.contains('hidden');
                    const q = (isTrainerOpen && Array.isArray(currentList)) ? currentList[currentIndex] : null;

                    const isPracticalCompilation = !IS_THEORY && q && (q.track || 'practical') === 'practical' && q.category === 'compilation';

                    if (isPracticalCompilation) {
                        prevUpdateCtx.apply(this, arguments);
                        // حذف جملة الأزرار الجاهزة من التذييل مع إبقاء مربع المتابعة كما هو
                        chatBox?.querySelectorAll('p').forEach(p => {
                            if ((p.innerText || '').includes('Viva') || (p.innerText || '').includes('اضغط على')) {
                                p.innerText = 'اكتب أي سؤال يدوي في الخانة بالأسفل وسأشرحه لك فوراً!';
                            }
                        });
                        return;
                    }

                    // في النظري والتدريبات (مثل #1003): إزالة مربع "متابع للمحطة" بالكامل وترك الشات نظيفاً للأسئلة اليدوية
                    if (label) {
                        label.innerText = q ? `${q.subject} • ${q.lab}` : 'جاهز لأسئلتك اليدوية';
                    }
                    if (chatBox && chatBox.dataset.lastStationId !== String(q ? q.id : 'none')) {
                        chatBox.dataset.lastStationId = String(q ? q.id : 'none');
                        chatBox.innerHTML = '';
                    }
                };
                window.updateAiTutorStationContext._v9Filtered = true;
            }
        };

        window.addEventListener('DOMContentLoaded', () => {
            cleanupAlMunadilUI();
            setTimeout(() => { cleanupAlMunadilUI(); attachContextFilter(); }, 80);
            setTimeout(() => { cleanupAlMunadilUI(); attachContextFilter(); }, 600);
        });
        setTimeout(() => { cleanupAlMunadilUI(); attachContextFilter(); }, 300);
    }
    // ================= 10. المزامنة السحابية الشاملة =================
    window.MED26_DELETED_IDS = new Set();

    function applyDeletedIdsInPlace(delList) {
        const arr = Array.isArray(delList) ? delList.map(Number).filter(n => !isNaN(n)) : [];
        window.MED26_DELETED_IDS = new Set(arr);
        if (!arr.length) return;
        const qArr = getQuestionsArray();
        for (let i = qArr.length - 1; i >= 0; i--) {
            if (window.MED26_DELETED_IDS.has(Number(qArr[i]?.id))) qArr.splice(i, 1);
        }
    }

    function isRemovedPracticalFungalCompilation(q) {
        if (!q || (q.track && q.track !== 'practical')) return false;
        const subLow = String(q.subject || '').trim().toLowerCase();
        const labLow = String(q.lab || '').trim().toLowerCase();
        const catLow = String(q.category || 'compilation').trim().toLowerCase();
        return subLow === 'microbiology' && catLow === 'compilation' && (labLow.includes('parasit') || labLow.includes('laboratory identification of fungal'));
    }
    function mergeDynamicStationsInPlace(list) {
        const qArr = getQuestionsArray();
        for (let i = qArr.length - 1; i >= 0; i--) {
            if (isRemovedPracticalFungalCompilation(qArr[i])) qArr.splice(i, 1);
        }
        if (!Array.isArray(list) || !list.length) return;
        list.forEach(st => {
            if (!st || !st.id) return;
            if ((st.track || 'practical') === 'theory' && st.era !== THEORY_ACTIVE_ERA) return;
            if (window.MED26_DELETED_IDS.has(Number(st.id))) return;
            if (isRemovedPracticalFungalCompilation(st)) return;
            const idx = qArr.findIndex(q => q.id === st.id);
            if (idx !== -1) qArr[idx] = st;
            else qArr.push(st);
        });
    }

   let liveCountdownInterval = null;
    let activeExamTargetMs = null;
    window.MED26_SITE_SETTINGS_CACHE = null;

    function parseLocalExamDateMs(dateStr) {
        if (!dateStr) return NaN;
        const m = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
        if (m) {
            return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0)).getTime();
        }
        return new Date(dateStr).getTime();
    }

    function takeOverCountdownDom() {
        if (document.getElementById('med26-live-cd-days')) return true;
        const dEl = document.getElementById('cd-days');
        const hEl = document.getElementById('cd-hours');
        const mEl = document.getElementById('cd-mins');
        const sEl = document.getElementById('cd-secs');
        if (!dEl || !hEl || !mEl || !sEl) return false;

        // إعادة تسمية العداد الحقيقي ووضع عناصر مخفية للعداد القديم لمنع تداخل الأرقام
        dEl.id = 'med26-live-cd-days';
        hEl.id = 'med26-live-cd-hours';
        mEl.id = 'med26-live-cd-mins';
        sEl.id = 'med26-live-cd-secs';

        const dummy = document.createElement('div');
        dummy.style.display = 'none';
        dummy.innerHTML = '<span id="cd-days"></span><span id="cd-hours"></span><span id="cd-mins"></span><span id="cd-secs"></span>';
        document.body.appendChild(dummy);
        return true;
    }

    function renderLiveDynamicCountdown() {
        if (!activeExamTargetMs || isNaN(activeExamTargetMs)) return;
        const dEl = document.getElementById('med26-live-cd-days');
        const hEl = document.getElementById('med26-live-cd-hours');
        const mEl = document.getElementById('med26-live-cd-mins');
        const sEl = document.getElementById('med26-live-cd-secs');
        if (!dEl || !hEl || !mEl || !sEl) return;

        const diff = Math.max(0, activeExamTargetMs - Date.now());
        dEl.innerText = String(Math.floor(diff / 86400000)).padStart(2, '0');
        hEl.innerText = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
        mEl.innerText = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
        sEl.innerText = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    }

    function applySiteSettingsFromCloud(cfg) {
        if (!cfg || typeof cfg !== 'object') return;
        window.MED26_SITE_SETTINGS_CACHE = cfg;

        const tCfg = (cfg[CURRENT_TRACK] && typeof cfg[CURRENT_TRACK] === 'object')
            ? cfg[CURRENT_TRACK]
            : (CURRENT_TRACK === 'practical' ? cfg : null);
        if (!tCfg) return;

        // 1. شريط الإعلان العاجل
        if (tCfg.bannerText && tCfg.bannerText.trim()) {
            let banner = document.getElementById('admin-urgent-banner');
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'admin-urgent-banner';
                banner.className = 'w-full px-4 py-2 text-center text-xs sm:text-sm font-black text-amber-200 relative z-40';
                const header = document.getElementById('main-header');
                if (header && header.parentNode) header.parentNode.insertBefore(banner, header);
            }
            banner.dataset.customSiteText = '1';
            banner.innerText = `📢 ${tCfg.bannerText.trim()}`;
            banner.classList.remove('hidden');
        } else {
            document.getElementById('admin-urgent-banner')?.classList.add('hidden');
        }

        // 2. تحديث موعد الاختبار ونص العد التنازلي وإخفاؤه/إظهاره
        const cdAnchor = document.getElementById('med26-live-cd-days') || document.getElementById('cd-days');
        const cdCard = cdAnchor ? cdAnchor.closest('.app-card') : null;
        if (cdCard) {
            cdCard.classList.toggle('hidden', !!tCfg.hideCountdown);
            if (tCfg.countdownTitle && tCfg.countdownTitle.trim()) {
                const titleSpan = Array.from(cdCard.querySelectorAll('span')).find(s => s.className.includes('font-extrabold'));
                if (titleSpan) {
                    titleSpan.dataset.customSiteText = '1';
                    titleSpan.innerText = tCfg.countdownTitle.trim();
                }
            }
        }
        if (tCfg.examDate && tCfg.examDate.trim()) {
            const parsedMs = parseLocalExamDateMs(tCfg.examDate);
            if (!isNaN(parsedMs) && takeOverCountdownDom()) {
                activeExamTargetMs = parsedMs;
                renderLiveDynamicCountdown();
                if (!liveCountdownInterval) {
                    liveCountdownInterval = setInterval(renderLiveDynamicCountdown, 1000);
                }
            }
        }

        // 3. تحديث نصوص الهيدر
        if (tCfg.headerTitle && tCfg.headerTitle.trim()) {
            const h1 = document.querySelector('#main-header h1');
            if (h1) { h1.dataset.customSiteText = '1'; h1.innerText = tCfg.headerTitle.trim(); }
        }
        if (tCfg.headerSubtitle && tCfg.headerSubtitle.trim()) {
            const hSub = document.querySelector('#main-header h1')?.parentElement?.nextElementSibling;
            if (hSub) { hSub.dataset.customSiteText = '1'; hSub.innerText = tCfg.headerSubtitle.trim(); }
        }

        // 4. تحديث نصوص الواجهة الرئيسية (الشارة + العنوان الكبير + الوصف)
        const heroCard = document.getElementById('bento-hero-upgraded') || document.getElementById('stat-total')?.closest('.app-card');
        if (heroCard) {
            if (tCfg.heroBadge && tCfg.heroBadge.trim()) {
                const badgeEl = heroCard.querySelector('.inline-flex.rounded-full');
                if (badgeEl) {
                    badgeEl.dataset.customSiteText = '1';
                    badgeEl.innerHTML = `<span>${tCfg.heroBadge.trim()}</span>`;
                }
            }
            if (tCfg.heroTitle && tCfg.heroTitle.trim()) {
                const h2 = heroCard.querySelector('h2');
                if (h2) {
                    h2.dataset.customSiteText = '1';
                    const safeTitle = tCfg.heroTitle.trim()
                        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                        .replace(/MED26/gi, '<span class="med26-gold-foil-text whitespace-nowrap">MED26</span>');
                    h2.innerHTML = safeTitle;
                }
            }
            if (tCfg.heroDesc && tCfg.heroDesc.trim()) {
                const descP = heroCard.querySelector('p');
                if (descP) { descP.dataset.customSiteText = '1'; descP.innerText = tCfg.heroDesc.trim(); }
            }
        }
    }

    function applyAllSyncedUI(rawSubjectsList) {
        const normalized = normalizeSubjectsList(rawSubjectsList);
        const baseFiltered = normalized.filter(s => (s.track || 'practical') !== 'theory' || s.era === THEORY_ACTIVE_ERA);
        const activeNormalized = mergeWithDefaultTheorySubjects(baseFiltered);
        window.MED26_ALL_SUBJECTS = activeNormalized;
        window.MED26_DYNAMIC_SUBJECTS = activeNormalized.filter(s => (s.track || 'practical') === CURRENT_TRACK && !s.hidden);
        const visibleForTrack = window.MED26_DYNAMIC_SUBJECTS;
        syncChecklistLabs(visibleForTrack);
        syncHomeSubjectsGrid(visibleForTrack);
        syncCustomTrainingSection(visibleForTrack);
        syncAtlasSubjectFilters(visibleForTrack);
        if (typeof window.pickRandomSpotOfTheDay === 'function') window.pickRandomSpotOfTheDay(false);
        if (typeof window.updateStatsUI === 'function') window.updateStatsUI();
        if ((document.body.dataset.defaultView === 'atlas' || !document.getElementById('view-atlas')?.classList.contains('hidden')) && typeof window.renderAtlasGrid === 'function') {
            window.renderAtlasGrid();
        }
        if (IS_THEORY) applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
    }

    let _cloudSyncStarted = false;
    async function syncEverythingFromCloud() {
        if (_cloudSyncStarted) return;
        _cloudSyncStarted = true;

        try { applyDeletedIdsInPlace(JSON.parse(localStorage.getItem('med26_deleted_ids') || '[]')); } catch (e) {}
        try { mergeDynamicStationsInPlace(JSON.parse(localStorage.getItem('med26_dynamic_stations') || '[]')); } catch (e) {}
        try {
            const localSet = JSON.parse(localStorage.getItem('med26_site_settings_cache') || 'null');
            if (localSet) applySiteSettingsFromCloud(localSet);
        } catch (e) {}
        try {
            const localSubs = JSON.parse(localStorage.getItem('med26_subjects_config') || 'null');
            applyAllSyncedUI(Array.isArray(localSubs) && localSubs.length ? localSubs : DEFAULT_SUBJECTS);
        } catch (e) {}

        try {
            // فحص ملف النسخة الخفيف أولاً (~60 بايت) بدلاً من تحميل كل البيانات في كل زيارة
            let cloudVer = null;
            const verRes = await fetch(`${FB_URL}/content/version.json?t=${Date.now()}`, { cache: 'no-store' });
            if (verRes.ok) cloudVer = await verRes.json();

            const hasVer = !!(cloudVer && typeof cloudVer === 'object');
            const needStations = !hasVer || localStorage.getItem('med26_dynamic_stations') === null || String(cloudVer.stations || 0) !== localStorage.getItem('med26_ver_stations');
            const needSubjects = !hasVer || localStorage.getItem('med26_subjects_config') === null || String(cloudVer.subjects || 0) !== localStorage.getItem('med26_ver_subjects');
            const needSettings = !hasVer || localStorage.getItem('med26_site_settings_cache') === null || String(cloudVer.settings || 0) !== localStorage.getItem('med26_ver_settings');

            if (!needStations && !needSubjects && !needSettings) return;

            const [stRes, delRes, subRes, setRes] = await Promise.all([
                needStations ? fetch(`${FB_URL}/content/stations.json?t=${Date.now()}`, { cache: 'no-store' }) : Promise.resolve(null),
                needStations ? fetch(`${FB_URL}/content/deletedIds.json?t=${Date.now()}`, { cache: 'no-store' }) : Promise.resolve(null),
                needSubjects ? fetch(`${FB_URL}/content/subjects.json?t=${Date.now()}`, { cache: 'no-store' }) : Promise.resolve(null),
                needSettings ? fetch(`${FB_URL}/settings.json?t=${Date.now()}`, { cache: 'no-store' }) : Promise.resolve(null)
            ]);

            let shouldRefreshUI = false;
            if (delRes && delRes.ok) {
                const cloudDel = await delRes.json();
                const delArr = Array.isArray(cloudDel) ? cloudDel : [];
                localStorage.setItem('med26_deleted_ids', JSON.stringify(delArr));
                applyDeletedIdsInPlace(delArr);
                shouldRefreshUI = true;
            }
            if (stRes && stRes.ok) {
                const cloudDyn = await stRes.json();
                const dynArr = Array.isArray(cloudDyn) ? cloudDyn : [];
                localStorage.setItem('med26_dynamic_stations', JSON.stringify(dynArr));
                mergeDynamicStationsInPlace(dynArr);
                shouldRefreshUI = true;
                if (hasVer) localStorage.setItem('med26_ver_stations', String(cloudVer.stations || 0));
            }
            if (subRes && subRes.ok) {
                const cloudSubs = await subRes.json();
                if (Array.isArray(cloudSubs) && cloudSubs.length > 0) {
                    localStorage.setItem('med26_subjects_config', JSON.stringify(cloudSubs));
                    applyAllSyncedUI(cloudSubs);
                    shouldRefreshUI = false;
                } else {
                    shouldRefreshUI = true;
                }
                if (hasVer) localStorage.setItem('med26_ver_subjects', String(cloudVer.subjects || 0));
            }
            if (shouldRefreshUI) applyAllSyncedUI(window.MED26_ALL_SUBJECTS);

            if (setRes && setRes.ok) {
                const cloudSet = await setRes.json();
                if (cloudSet) {
                    localStorage.setItem('med26_site_settings_cache', JSON.stringify(cloudSet));
                    applySiteSettingsFromCloud(cloudSet);
                }
                if (hasVer) localStorage.setItem('med26_ver_settings', String(cloudVer.settings || 0));
            }
        } catch (e) {}
    }

    function hookCoreTrainingFunctions() {
        const origSetSlide = window.setSlideSource;
        window.setSlideSource = function(imgEl, page, slot, isFull) {
            const qArr = getQuestionsArray();
            const q = (Array.isArray(currentList) && currentList[currentIndex]) ? currentList[currentIndex] : qArr.find(x => x.page === page);
            if (q && q.customImage) { imgEl.onerror = null; imgEl.src = isFull ? (q.fullSlideImage || q.customImage) : q.customImage; return; }
            if (typeof origSetSlide === 'function') origSetSlide(imgEl, page, slot, isFull);
        };

        const origRenderQ = window.renderQuestion;
        window.renderQuestion = function() {
            if (typeof origRenderQ === 'function') origRenderQ();
            setupStudentReportUI();
            const q = currentList && currentList[currentIndex];
            if (!q) return;

            const imgCol = document.getElementById('q-img-col');
            const textCol = document.getElementById('q-text-col');
            const hasNoSample = (!!q.noSample || IS_THEORY) && !q.customImage;
            if (imgCol && textCol) {
                imgCol.style.display = hasNoSample ? 'none' : '';
                imgCol.classList.toggle('hidden', hasNoSample);
                textCol.classList.toggle('lg:col-span-7', !hasNoSample);
                textCol.classList.toggle('lg:col-span-12', hasNoSample);
            }

            const subCfg = window.MED26_ALL_SUBJECTS.find(s => s.name.trim().toLowerCase() === String(q.subject || '').trim().toLowerCase());
            const subEl = document.getElementById('q-subject');
            if (subEl) {
                subEl.classList.add('inline-flex', 'items-center', 'gap-1.5');
                const safeQSub = String(q.subject || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                subEl.innerHTML = `${window.getMed26SubjectIconSvg(q.subject, 13)}<span>${safeQSub}</span>`;
                if (subCfg && subCfg.color) {
                    const rgb = hexToRgbTuple(subCfg.color);
                    subEl.style.background = `rgba(${rgb}, 0.18)`;
                    subEl.style.color = subCfg.color;
                    subEl.style.border = `1px solid rgba(${rgb}, 0.45)`;
                }
            }

            const yrEl = document.getElementById('q-year');
            if (yrEl) {
                const rawLabel = (typeof q.badgeText === 'string') ? q.badgeText.trim() : String(q.year || '').trim();
                if (!rawLabel) yrEl.classList.add('hidden');
                else { yrEl.classList.remove('hidden'); yrEl.innerText = /^\d{4}$/.test(rawLabel) ? ('دفعة ' + rawLabel) : rawLabel; }
            }

            const compTagEl = document.getElementById('q-compilation-tag');
            if (compTagEl) {
                const qCat = String(q.category || 'compilation').trim().toLowerCase();
                compTagEl.innerText = qCat === 'compilation'
                    ? '📌 تجميعات سابقة موثقة'
                    : (qCat === 'comprehensive' ? '🌟 تدريبات شاملة' : (IS_THEORY ? '🧪 تدريب نظري' : '🧪 تدريب عملي'));
            }

            const aiBtn = document.getElementById('ai-floating-btn');
            if (aiBtn) aiBtn.classList.remove('hidden');

            // زر عرض السلايد المرجعي داخل صندوق الإجابة النموذجية (يظهر بعد الإجابة دون حرق السؤال)
            const ansBoxEl = document.getElementById('answer-box');
            const ansHeaderRow = ansBoxEl ? ansBoxEl.firstElementChild : null;
            if (ansHeaderRow) {
                let refBtn = document.getElementById('theory-slide-ref-btn');
                if (!refBtn) {
                    refBtn = document.createElement('button');
                    refBtn.id = 'theory-slide-ref-btn';
                    refBtn.type = 'button';
                    refBtn.className = 'hidden pill-btn px-3 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 text-sky-300 border-sky-400/40';
                    const speakBtn = ansHeaderRow.querySelector('button[onclick*="speakCurrentAnswer"]');
                    if (speakBtn) {
                        const actionsWrap = document.createElement('div');
                        actionsWrap.className = 'flex flex-wrap items-center gap-2';
                        speakBtn.parentNode.insertBefore(actionsWrap, speakBtn);
                        actionsWrap.appendChild(refBtn);
                        actionsWrap.appendChild(speakBtn);
                    } else {
                        ansHeaderRow.appendChild(refBtn);
                    }
                }
                if (q.refSlide) {
                    const lbl = q.refSlideLabel || 'Slide';
                    const safeSrc = String(q.refSlide).replace(/'/g, "\'");
                    refBtn.setAttribute('onclick', `window.openTheoryRefSlide('${safeSrc}')`);
                    refBtn.innerHTML = `<span>📄</span><span>عرض السلايد المرجعي (${lbl})</span>`;
                    refBtn.classList.remove('hidden');
                } else {
                    refBtn.classList.add('hidden');
                }
            }
            preloadTheoryRefSlides(currentIndex);

            setTimeout(() => {
                const ansBox = document.getElementById('answer-box');
                if (ansBox) {
                    Array.from(ansBox.children).forEach(child => {
                        if ((child.innerText || '').includes('سؤال "المناضل" الإضافي') || (child.innerText || '').includes('Viva Follow-up')) {
                            child.style.display = (q.hideAiViva || IS_THEORY) ? 'none' : '';
                        }
                    });
                }
                if (IS_THEORY) applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
            }, 25);
        };

        const origStartTrain = window.startTraining;
        window.startTraining = function(opts = {}) {
            try { mergeDynamicStationsInPlace(JSON.parse(localStorage.getItem('med26_dynamic_stations') || '[]')); } catch (e) {}
            const trackQs = getQuestionsArray().filter(window.isQuestionVisibleInTrack);
            if (!trackQs.length) {
                med26Toast(IS_THEORY ? '📖 لا توجد أسئلة نظري منشورة بعد — سيضيفها فريق التجميعات قريباً!' : 'لا توجد محطات مطابقة حالياً.');
                return;
            }
            if (opts.category === 'practice' || opts.category === 'compilation' || opts.category === 'comprehensive') {
                const wantCat = opts.category;
                const subLow = opts.subject ? String(opts.subject).trim().toLowerCase() : '';
                const labLow = opts.lab ? String(opts.lab).trim().toLowerCase() : '';
                const matches = trackQs.filter(q => {
                    const qCat = String(q.category || 'compilation').trim().toLowerCase();
                    if (qCat !== wantCat) return false;
                    if (subLow && String(q.subject || '').trim().toLowerCase() !== subLow) return false;
                    if (labLow && !matchQuestionToLab(q, opts.lab)) return false;
                    if (opts.year && String(q.year || '') !== String(opts.year)) return false;
                    if (opts.highYield && !q.highYield) return false;
                    return true;
                });

                if (matches.length > 0) {
                    clearInterval(timerInterval);
                    if (typeof activeVsOpponent !== 'undefined') activeVsOpponent = null;
                    if (typeof is1v1CreatorMode !== 'undefined') is1v1CreatorMode = false;
                    isExamSimulator = false; isBlitzMode = false;
                    if (typeof activeTimerSeconds !== 'undefined') activeTimerSeconds = opts.timer || 0;
                    sessionResults = {}; sessionStartTime = Date.now();
                    if (typeof maxSessionStreak !== 'undefined' && typeof currentStreak !== 'undefined') maxSessionStreak = currentStreak;
                    if (typeof updateStreakUI === 'function') updateStreakUI();
                    currentList = IS_THEORY ? sortTheoryQuestionsForSession(matches) : matches; currentIndex = 0;
                    const unit = IS_THEORY ? 'سؤال' : 'محطة';
                    const titleEl = document.getElementById('trainer-title');
                    if (titleEl) {
                        const scopeLbl = opts.lab ? `${opts.subject || ''} • ${opts.lab}` : (opts.subject || 'شاملة');
                        titleEl.innerText = wantCat === 'comprehensive'
                            ? `🌟 التدريبات الشاملة • ${scopeLbl} (${matches.length} ${unit})`
                            : (wantCat === 'practice'
                                ? `🧪 تدريبات ${scopeLbl} (${matches.length} ${unit})`
                                : `📌 تجميعات ${scopeLbl} (${matches.length} ${unit})`);
                    }
                    switchView('trainer');
                    if (typeof updateVsLiveBanner === 'function') updateVsLiveBanner();
                    if (typeof playExamStartSound === 'function') playExamStartSound();
                    renderQuestion();
                    if (IS_THEORY) setTimeout(applyTheoryVisualAndTerminologyPass, 40);
                    return;
                }

                if (wantCat === 'comprehensive') {
                    med26Toast('🌟 لا توجد تدريبات شاملة مضافة لهذه المحاضرة بعد — ستُضاف قريباً!');
                    return;
                }
                if (wantCat === 'practice') {
                    const noPracSub = document.getElementById('no-practice-subject');
                    if (noPracSub) {
                        const lbl = IS_THEORY ? 'قسم التدريبات النظرية' : 'قسم التدريبات العملية';
                        noPracSub.innerText = opts.subject ? `${lbl} • ${opts.subject}` : `${lbl} • MED26`;
                    }
                    switchView('no-practice');
                    if (IS_THEORY) setTimeout(applyTheoryVisualAndTerminologyPass, 40);
                    return;
                }

                med26Toast(IS_THEORY ? 'لا توجد تجميعات نظري مطابقة لهذا الخيار حالياً.' : 'لا توجد تجميعات مطابقة لهذا الخيار حالياً.');
                return;
            }
            if (typeof origStartTrain === 'function') {
                origStartTrain(opts);
                if (Array.isArray(currentList)) {
                    const filtered = currentList.filter(q => window.isQuestionVisibleInTrack(q) && (!opts.category || opts.category === 'all' || String(q.category || 'compilation').trim().toLowerCase() === String(opts.category).trim().toLowerCase()));
                    if (!filtered.length) {
                        switchView('home');
                        med26Toast(IS_THEORY ? 'لا توجد أسئلة نظري مطابقة لهذا الخيار حالياً.' : 'لا توجد محطات مطابقة لهذا الخيار حالياً.');
                        return;
                    }
                    const finalSorted = IS_THEORY ? sortTheoryQuestionsForSession(filtered) : filtered;
                    if (IS_THEORY || finalSorted.length !== currentList.length) {
                        currentList = finalSorted; currentIndex = 0; renderQuestion();
                    }
                }
            }
            if (IS_THEORY) setTimeout(applyTheoryVisualAndTerminologyPass, 40);
        };

        const origSim = window.startExamSimulator;
        if (typeof origSim === 'function' && !origSim._v8Synced) {
            window.startExamSimulator = function(customList = null, customTitle = null, vsOpts = null) {
             try { mergeDynamicStationsInPlace(JSON.parse(localStorage.getItem('med26_dynamic_stations') || '[]')); } catch (e) {}
             if (IS_THEORY && !customList && !vsOpts && typeof window.startTheoryMock40Simulator === 'function') {
                 const r40 = window.startTheoryMock40Simulator();
                 setTimeout(applyTheoryVisualAndTerminologyPass, 40);
                 return r40;
             }
             const pool = customList || getQuestionsArray().filter(window.isQuestionVisibleInTrack).sort(() => Math.random() - 0.5).slice(0, 18);
             if (!pool.length) { med26Toast('لا توجد أسئلة منشورة في هذا القسم لبدء المحاكي بعد!'); return; }
             const title = customTitle || (IS_THEORY ? `⏱️ محاكي الاختبار النظري (${pool.length} سؤال • من 20 درجة)` : null);
             const r = origSim.apply(this, [pool, title, vsOpts]);
                if (IS_THEORY) setTimeout(applyTheoryVisualAndTerminologyPass, 40);
                return r;
            };
            window.startExamSimulator._v8Synced = true;
        }

        const origBlitz = window.startBlitzMode;
        if (typeof origBlitz === 'function' && !origBlitz._v8Synced) {
            window.startBlitzMode = function() {
                try { mergeDynamicStationsInPlace(JSON.parse(localStorage.getItem('med26_dynamic_stations') || '[]')); } catch (e) {}
                const visibleMcqs = getQuestionsArray().filter(q => q.type === 'mcq' && window.isQuestionVisibleInTrack(q)).sort(() => Math.random() - 0.5).slice(0, 25);
                if (!visibleMcqs.length) { med26Toast('لا توجد أسئلة اختيارات (MCQ) في هذا القسم بعد لبدء تحدي الـ 60 ثانية!'); return; }
                const r = origBlitz.apply(this);
                currentList = visibleMcqs; currentIndex = 0; renderQuestion();
                if (IS_THEORY) setTimeout(applyTheoryVisualAndTerminologyPass, 40);
                return r;
            };
            window.startBlitzMode._v8Synced = true;
        }

        const origUpdateStats = window.updateStatsUI;
        window.updateStatsUI = function(...args) {
            const r = typeof origUpdateStats === 'function' ? origUpdateStats.apply(this, args) : undefined;
            const visibleQs = getQuestionsArray().filter(window.isQuestionVisibleInTrack);
            const visIds = new Set(visibleQs.map(q => q.id));

            const mCount = (typeof masteredIds !== 'undefined' ? masteredIds : []).filter(id => visIds.has(id)).length;
            const kCount = (typeof mistakeIds !== 'undefined' ? mistakeIds : []).filter(id => visIds.has(id)).length;
            const bCount = (typeof bookmarkIds !== 'undefined' ? bookmarkIds : []).filter(id => visIds.has(id)).length;

            const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
            setTxt('stat-total', visibleQs.length);
            setTxt('stat-mastered', mCount);
            setTxt('stat-mistakes', kCount);
            setTxt('stat-bookmarks', bCount);
            setTxt('mistake-count-btn', kCount);
            setTxt('fav-count-btn', bCount);
            setTxt('mob-fav-count', bCount);

            syncHomeSubjectsGrid(window.MED26_DYNAMIC_SUBJECTS);
            if (typeof window.updateChecklistProgressUI === 'function') window.updateChecklistProgressUI();
            if (IS_THEORY) applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
            return r;
        };

        const origSaveCl = window.saveChecklistItem;
        if (typeof origSaveCl === 'function' && !origSaveCl._v8Wrapped) {
            window.saveChecklistItem = function(...args) {
                const r = origSaveCl.apply(this, args);
                syncHomeSubjectsGrid(window.MED26_DYNAMIC_SUBJECTS);
                return r;
            };
            window.saveChecklistItem._v8Wrapped = true;
        }
    }

    function setupAdminAndTrackSwitchLinks() {
        const footerEl = document.querySelector('footer');
        if (footerEl && !document.getElementById('stealth-footer-link')) {
            footerEl.style.position = 'relative';
            const a2 = document.createElement('a');
            a2.id = 'stealth-footer-link'; a2.href = 'admin.html'; a2.className = 'stealth-admin-link'; a2.innerText = '🔒';
            footerEl.appendChild(a2);
        }

        // زر سريع مصغّر وحيد للتنقل: العودة إلى البوابة الرئيسية المستقلة (index.html)
        const actionsGroup = document.getElementById('header-actions-group') || document.querySelector('#main-header-inner');
        document.getElementById('switch-portal-track-btn')?.remove();
        if (actionsGroup && !document.getElementById('back-main-portal-btn')) {
            const portalBtn = document.createElement('a');
            portalBtn.id = 'back-main-portal-btn';
            portalBtn.href = 'index.html';
            portalBtn.className = 'med26-slim-pill flex items-center gap-1';
            portalBtn.title = 'العودة إلى البوابة الرئيسية';
            portalBtn.innerHTML = '<span>🏛️</span><span class="hidden sm:inline">البوابة</span>';
            actionsGroup.insertBefore(portalBtn, actionsGroup.firstChild);
        }

        if (sessionStorage.getItem('med26_admin_unlocked') === '1') {
            if (actionsGroup && !document.getElementById('admin-top-access-btn')) {
                const topBtn = document.createElement('a');
                topBtn.id = 'admin-top-access-btn'; topBtn.href = 'admin.html';
                topBtn.className = 'gold-btn px-2.5 py-1 rounded-full text-[11px] font-black flex items-center gap-1 shadow';
                topBtn.innerHTML = '<span>⚡</span><span class="hidden sm:inline">Admin</span>';
                actionsGroup.insertBefore(topBtn, actionsGroup.firstChild);
            }
        }
    }

    window.addEventListener('keydown', function(e) {
        if (e.altKey && e.key.toLowerCase() === 'a') { e.preventDefault(); window.location.href = 'admin.html'; return; }
        const activeEl = document.activeElement;
        if (activeEl && (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) || activeEl.isContentEditable)) { e.stopImmediatePropagation(); return; }
        const trainerHidden = document.getElementById('view-trainer')?.classList.contains('hidden');
        if (!trainerHidden && !e.ctrlKey && (e.code === 'Space' || e.key.toLowerCase() === 'b' || ['1','2','3','4'].includes(e.key))) {
            e.stopImmediatePropagation();
        } else if (!trainerHidden && e.ctrlKey && e.key.toLowerCase() === 'b') {
            e.preventDefault(); e.stopImmediatePropagation(); if (typeof toggleBookmarkCurrent === 'function') toggleBookmarkCurrent();
        } else if (!trainerHidden && e.ctrlKey && e.code === 'Space') {
            e.preventDefault(); e.stopImmediatePropagation(); if (typeof revealAnswer === 'function') revealAnswer();
        }
    }, true);

    window.addEventListener('resize', () => { updateCompIndicatorPos(); }, { passive: true });
    injectSharedStyles();
    setupNeutralDisclaimerAndPortal();
    setupStudentReportUI();
    hookChecklistModalTitle();
    hookTheorySpecialFeatures();
    setupAlMunadilAiHooks();
    hookCoreTrainingFunctions();


    // ================= 11. مزامنة لوحة المتصدرين الموحّدة (متوافقة 100% مع قواعد Firebase token عبر PATCH) =================
    function buildSafeScoreboardKey(userName) {
        const tok = typeof getMyDeviceToken === 'function' ? getMyDeviceToken() : (localStorage.getItem('med26_device_token') || String(Math.floor(1000 + Math.random() * 9000)));
        if (!localStorage.getItem('med26_device_token')) localStorage.setItem('med26_device_token', tok);
        let safeName = String(userName || 'student').replace(/[.#$\[\]\/\s]+/g, '_').replace(/^_+/, '').slice(0, 32);
        if (!safeName) safeName = 'student';
        return `${safeName}_${tok}`;
    }
    window.buildSafeScoreboardKey = buildSafeScoreboardKey;

    function getUnifiedScoreboardKey(userName) {
        const cachedKey = (localStorage.getItem('med26_score_fb_key') || '').trim();
        if (cachedKey && !cachedKey.startsWith('_')) return cachedKey;
        return buildSafeScoreboardKey(userName);
    }
    window.getUnifiedScoreboardKey = getUnifiedScoreboardKey;

    function clampScoreNum(v, maxVal) {
        const n = Math.floor(Number(v) || 0);
        return Math.max(0, Math.min(maxVal, n));
    }

    function installCleanScoreboardSync() {
        window.syncLiveScoreboard = async function(pushMyScore = false, forceFetch = false) {
            try {
                const cfg = {
                    fbNode: 'scores',
                    solvedKey: 'med26_total_solved_count',
                    streakKey: 'med26_best_streak',
                    cacheKey: 'med26_scoreboard_cache_v1',
                    cacheTsKey: 'med26_scoreboard_cache_ts',
                    fbKeyStorage: 'med26_score_fb_key'
                };
                const rawUser = (localStorage.getItem('med26_username') || '').trim().slice(0, 60);
                const hasRealUser = !!(rawUser && rawUser !== 'طالب MED26');
                let allObj = null;

                let fbKeyCached = (localStorage.getItem(cfg.fbKeyStorage) || '').trim();
                if (fbKeyCached.startsWith('_')) fbKeyCached = '';

                const needFullFetch = forceFetch
                    || (!fbKeyCached && pushMyScore && hasRealUser)
                    || (!pushMyScore && (!Array.isArray(window.globalLivePlayers) || !window.globalLivePlayers.length));

                if (needFullFetch) {
                    const res = await fetch(`${FB_URL}/${cfg.fbNode}.json?t=${Date.now()}`, { cache: 'no-store' });
                    if (res.ok) {
                        window._med26LastSbError = '';
                        allObj = (await res.json()) || {};
                        const playersList = Object.entries(allObj)
                            .filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object' && v.name)
                            .map(([k, v]) => ({
                                _key: k,
                                name: String(v.name),
                                solved: Number(v.solved) || 0,
                                bestStreak: Number(v.bestStreak) || 0,
                                hidden: !!v.hidden
                            }));
                        window.globalLivePlayers = playersList;
                        if (typeof globalLivePlayers !== 'undefined') globalLivePlayers = playersList;
                        localStorage.setItem(cfg.cacheKey, JSON.stringify(playersList));
                        // تحديث طابع وقت الكاش فقط عند سحب القائمة الكاملة بنجاح
                        localStorage.setItem(cfg.cacheTsKey, String(Date.now()));
                    } else {
                        window._med26LastSbError = `HTTP ${res.status}`;
                    }
                }

                if (pushMyScore && hasRealUser && localStorage.getItem('med26_lb_hidden') !== '1') {
                    let mySolved = typeof getTotalSolvedCount === 'function'
                        ? getTotalSolvedCount()
                        : parseInt(localStorage.getItem(cfg.solvedKey) || '0', 10);
                    let myBestStreak = Math.max(
                        parseInt(localStorage.getItem('med26_best_streak') || '0', 10),
                        parseInt(localStorage.getItem('med26_theory_best_streak') || '0', 10),
                        parseInt(localStorage.getItem('med26_mq_best_streak') || '0', 10),
                        parseInt(localStorage.getItem('med26_isl2_best_streak') || '0', 10),
                        parseInt(localStorage.getItem('med26_ai_best_streak') || '0', 10),
                        typeof currentStreak !== 'undefined' ? (Number(currentStreak) || 0) : 0
                    );

                    const myToken = typeof getMyDeviceToken === 'function'
                        ? getMyDeviceToken()
                        : (localStorage.getItem('med26_device_token') || String(Math.floor(1000 + Math.random() * 9000)));
                    let fbKey = fbKeyCached;
                    let existingRecord = null;
                    const lowName = rawUser.toLowerCase();

                    if (allObj && typeof allObj === 'object') {
                        const byKey = fbKey && allObj[fbKey] ? [fbKey, allObj[fbKey]] : null;
                        const byName = Object.entries(allObj).find(([k, v]) => !k.startsWith('_') && v && String(v.name || '').trim().toLowerCase() === lowName);
                        const matchEntry = byKey || byName;
                        if (matchEntry) {
                            fbKey = matchEntry[0];
                            existingRecord = matchEntry[1];
                            mySolved = Math.max(mySolved, Number(existingRecord.solved) || 0);
                            myBestStreak = Math.max(myBestStreak, Number(existingRecord.bestStreak) || 0);
                        }
                    } else if (fbKey) {
                        try {
                            const rMe = await fetch(`${FB_URL}/${cfg.fbNode}/${encodeURIComponent(fbKey)}.json?t=${Date.now()}`, { cache: 'no-store' });
                            if (rMe.ok) {
                                const cur = await rMe.json();
                                if (cur && typeof cur === 'object') {
                                    existingRecord = cur;
                                    mySolved = Math.max(mySolved, Number(cur.solved) || 0);
                                    myBestStreak = Math.max(myBestStreak, Number(cur.bestStreak) || 0);
                                }
                            }
                        } catch (e) {}
                    }

                    if (!fbKey || fbKey.startsWith('_')) fbKey = buildSafeScoreboardKey(rawUser);
                    mySolved = clampScoreNum(mySolved, 50000);
                    myBestStreak = clampScoreNum(myBestStreak, 5000);

                    localStorage.setItem(cfg.fbKeyStorage, fbKey);
                    localStorage.setItem(cfg.solvedKey, String(mySolved));
                    localStorage.setItem(cfg.streakKey, String(myBestStreak));

                    if (mySolved > 0 || myBestStreak > 0) {
                        // استخدام PATCH لحفظ الحقل token القديم داخل Firebase تلقائياً وعدم مخالفة قاعدة الأمان
                        const patchPayload = {
                            name: rawUser,
                            solved: mySolved,
                            bestStreak: myBestStreak,
                            hidden: false,
                            updatedAt: Date.now()
                        };
                        if (!existingRecord || !existingRecord.token) {
                            patchPayload.token = myToken;
                        }

                        let putRes = await fetch(`${FB_URL}/${cfg.fbNode}/${encodeURIComponent(fbKey)}.json`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(patchPayload)
                        });

                        // خطة إنقاذ: لو كان المفتاح القديم محجوزاً بتوكن مختلف أو تعذر الكتابة عليه، ننشئ مفتاحاً جديداً آمناً للجهاز
                        if (!putRes || !putRes.ok) {
                            const fallbackKey = buildSafeScoreboardKey(rawUser);
                            if (fallbackKey !== fbKey) {
                                fbKey = fallbackKey;
                                localStorage.setItem(cfg.fbKeyStorage, fbKey);
                                patchPayload.token = myToken;
                                putRes = await fetch(`${FB_URL}/${cfg.fbNode}/${encodeURIComponent(fbKey)}.json`, {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify(patchPayload)
                                });
                            }
                        }

                        if (putRes && putRes.ok) {
                            localStorage.removeItem('med26_sb_dirty');
                            window._med26LastSbError = '';
                        } else {
                            window._med26LastSbError = putRes ? `HTTP ${putRes.status}` : 'NETWORK';
                        }

                        let list = Array.isArray(window.globalLivePlayers) && window.globalLivePlayers.length ? [...window.globalLivePlayers] : [];
                        if (!list.length) {
                            try { list = JSON.parse(localStorage.getItem(cfg.cacheKey) || '[]') || []; } catch (e) { list = []; }
                        }
                        const idx = list.findIndex(p => p && (p._key === fbKey || String(p.name || '').trim().toLowerCase() === lowName));
                        const localItem = { _key: fbKey, name: rawUser, solved: mySolved, bestStreak: myBestStreak, hidden: false, updatedAt: patchPayload.updatedAt };
                        if (idx !== -1) list[idx] = localItem;
                        else list.push(localItem);
                        window.globalLivePlayers = list;
                        if (typeof globalLivePlayers !== 'undefined') globalLivePlayers = list;
                        localStorage.setItem(cfg.cacheKey, JSON.stringify(list));
                        // ملاحظة مهمة: لا نحدّث cacheTsKey هنا حتى لا يمنع سحب تحديثات باقي الطلاب!
                    }
                }
            } catch (e) {
                window._med26LastSbError = 'NETWORK';
            }
        };
    }
    installCleanScoreboardSync();
    if (!window._med26SbLeaveFlushBound) {
        window._med26SbLeaveFlushBound = true;
        const flushCoreSbOnLeave = () => {
            if (localStorage.getItem('med26_lb_hidden') === '1' || localStorage.getItem('med26_sb_dirty') !== '1') return;
            const rawUser = (localStorage.getItem('med26_username') || '').trim().slice(0, 60);
            const fbKey = (localStorage.getItem('med26_score_fb_key') || '').trim();
            if (!rawUser || rawUser === 'طالب MED26' || !fbKey || fbKey.startsWith('_')) return;
            const mySolved = clampScoreNum(typeof getTotalSolvedCount === 'function'
                ? getTotalSolvedCount()
                : parseInt(localStorage.getItem('med26_total_solved_count') || '0', 10), 50000);
            const myBestStreak = clampScoreNum(typeof getUnifiedBestStreak === 'function'
                ? getUnifiedBestStreak()
                : parseInt(localStorage.getItem('med26_best_streak') || '0', 10), 5000);
            if (mySolved <= 0 && myBestStreak <= 0) return;
            try {
                fetch(`${FB_URL}/scores/${encodeURIComponent(fbKey)}.json`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: rawUser, solved: mySolved, bestStreak: myBestStreak, hidden: false, updatedAt: Date.now() }),
                    keepalive: true
                });
                localStorage.removeItem('med26_sb_dirty');
            } catch (e) {}
        };
        window.addEventListener('pagehide', flushCoreSbOnLeave);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') flushCoreSbOnLeave();
        });
    }

   function applyLesterCrestCredits() {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const pTag = node.parentElement?.tagName;
            if (!pTag || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT'].includes(pTag)) continue;
            const raw = node.nodeValue || '';
            if (/Done by\s+(Practical Team|Theory Team)/i.test(raw)) {
                node.nodeValue = raw.replace(/Done by\s+(Practical Team|Theory Team)/gi, 'Done by Lester Crest');
            } else if (/^\s*(Practical Team|Theory Team)\s*$/i.test(raw)) {
                const parentTxt = node.parentElement?.parentElement?.textContent || '';
                if (/Done by/i.test(parentTxt)) {
                    node.nodeValue = raw.replace(/(Practical Team|Theory Team)/gi, 'Lester Crest');
                }
            }
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        setupNeutralDisclaimerAndPortal();
        setupStudentReportUI();
        setupAdminAndTrackSwitchLinks();
        syncEverythingFromCloud();
        if (IS_THEORY) applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
        installCleanScoreboardSync();
        applyLesterCrestCredits();
    });
    setTimeout(() => {
        setupStudentReportUI();
        setupAdminAndTrackSwitchLinks();
        syncEverythingFromCloud();
        if (IS_THEORY) applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
        applyLesterCrestCredits();
    }, 350);
    setTimeout(() => {
        if (IS_THEORY) applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
        applyLesterCrestCredits();
    }, 950);
    setTimeout(() => {
        if (IS_THEORY) applyTheoryVisualAndTerminologyPass(); if (typeof updateMedQuestStatsUI === 'function') updateMedQuestStatsUI();
        applyLesterCrestCredits();
    }, 1800);
})();