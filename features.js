/* Quanta AI — Live Code Preview (Artifacts), KaTeX Math, Mermaid Diagrams, Pin & Folders, Private Chat */
(function () {
    'use strict';

    /* ============================================================
       1. PRIVATE CHAT (INCOGNITO / TEMPORARY MODE)
       ============================================================ */
    window.quantaPrivateMode = false;

    function updatePrivateUI() {
        var active = !!window.quantaPrivateMode;
        document.body.classList.toggle('is-private-mode', active);
        var btn = document.getElementById('privateChatBtn');
        if (btn) {
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        var banner = document.getElementById('privateModeBanner');
        if (banner) banner.hidden = !active;
    }

    window.togglePrivateChat = function (forceState) {
        var next = typeof forceState === 'boolean' ? forceState : !window.quantaPrivateMode;
        if (next === window.quantaPrivateMode) return;
        window.quantaPrivateMode = next;
        updatePrivateUI();
        if (typeof window.startNewChat === 'function') {
            window.startNewChat();
        }
        if (typeof window.showToast === 'function') {
            window.showToast(next
                ? 'Приватный чат включён — история и память не сохраняются'
                : 'Приватный чат выключен');
        }
    };

    /* ============================================================
       2. PINNED CHATS & FOLDERS
       ============================================================ */
    const ORG_KEY = 'quanta_chat_org_v1';
    const DEFAULT_FOLDERS = ['Учёба', 'Код', 'Работа'];
    var activeFolderFilter = 'all'; // 'all' | 'pinned' | folderName

    function loadOrg() {
        try {
            var raw = localStorage.getItem(ORG_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                return {
                    pinned: parsed.pinned && typeof parsed.pinned === 'object' ? parsed.pinned : {},
                    folders: Array.isArray(parsed.folders) && parsed.folders.length ? parsed.folders : DEFAULT_FOLDERS.slice(),
                    chatFolder: parsed.chatFolder && typeof parsed.chatFolder === 'object' ? parsed.chatFolder : {}
                };
            }
        } catch (_) {}
        return { pinned: {}, folders: DEFAULT_FOLDERS.slice(), chatFolder: {} };
    }

    function saveOrg(org) {
        try { localStorage.setItem(ORG_KEY, JSON.stringify(org)); } catch (_) {}
    }

    function rerenderHistory() {
        if (typeof window.renderChatHistoryList === 'function' && typeof window.QuantaGetLastChats === 'function') {
            window.renderChatHistoryList(window.QuantaGetLastChats());
        }
    }

    window.QuantaChatOrg = {
        isPinned: function (chatId) {
            return !!loadOrg().pinned[chatId];
        },
        getFolder: function (chatId) {
            return loadOrg().chatFolder[chatId] || '';
        },
        getFolders: function () {
            return loadOrg().folders;
        },
        getActiveFilter: function () {
            return activeFolderFilter;
        },
        togglePin: function (chatId) {
            var org = loadOrg();
            if (org.pinned[chatId]) delete org.pinned[chatId];
            else org.pinned[chatId] = true;
            saveOrg(org);
            this.renderFolderBar();
            rerenderHistory();
            if (typeof window.showToast === 'function') {
                window.showToast(org.pinned[chatId] ? 'Чат закреплён' : 'Чат откреплён');
            }
        },
        assignFolderPrompt: function (chatId) {
            var org = loadOrg();
            var current = org.chatFolder[chatId] || '';
            var listStr = org.folders.map(function (f, i) { return (i + 1) + '. ' + f; }).join('\n');
            var input = window.prompt(
                'Выберите папку (введите номер или название, либо оставьте пустым чтобы убрать из папки):\n' + listStr + (current ? '\n\nТекущая папка: ' + current : ''),
                current
            );
            if (input === null) return;
            var val = input.trim();
            if (!val) {
                delete org.chatFolder[chatId];
            } else {
                var idx = parseInt(val, 10);
                if (!isNaN(idx) && idx >= 1 && idx <= org.folders.length && String(idx) === val) {
                    org.chatFolder[chatId] = org.folders[idx - 1];
                } else {
                    var clean = val.slice(0, 28);
                    if (!org.folders.includes(clean)) org.folders.push(clean);
                    org.chatFolder[chatId] = clean;
                }
            }
            saveOrg(org);
            this.renderFolderBar();
            rerenderHistory();
        },
        createFolderPrompt: function () {
            var name = window.prompt('Название новой папки (до 24 символов):', '');
            if (!name || !name.trim()) return;
            var clean = name.trim().slice(0, 24);
            var org = loadOrg();
            if (!org.folders.includes(clean)) {
                org.folders.push(clean);
                saveOrg(org);
            }
            activeFolderFilter = clean;
            this.renderFolderBar();
            rerenderHistory();
        },
        setFilter: function (filter) {
            activeFolderFilter = filter || 'all';
            this.renderFolderBar();
            rerenderHistory();
        },
        filterAndSort: function (chats) {
            var org = loadOrg();
            var list = chats.filter(function (c) {
                if (activeFolderFilter === 'all') return true;
                if (activeFolderFilter === 'pinned') return !!org.pinned[c.id];
                return org.chatFolder[c.id] === activeFolderFilter;
            });
            return list.slice().sort(function (a, b) {
                var pa = org.pinned[a.id] ? 1 : 0;
                var pb = org.pinned[b.id] ? 1 : 0;
                if (pa !== pb) return pb - pa;
                return (b.updatedAt || 0) - (a.updatedAt || 0);
            });
        },
        renderFolderBar: function () {
            var bar = document.getElementById('chatFolderBar');
            if (!bar) return;
            var org = loadOrg();
            var html = '';
            var tabs = [
                { id: 'all', label: 'Все' },
                { id: 'pinned', label: 'Закреплённые' }
            ].concat(org.folders.map(function (f) { return { id: f, label: f }; }));

            tabs.forEach(function (t) {
                var active = activeFolderFilter === t.id ? ' active' : '';
                var safeId = t.id.replace(/"/g, '&quot;');
                var safeLbl = t.label.replace(/</g, '&lt;').replace(/>/g, '&gt;');
                html += '<button type="button" class="folder-pill' + active + '" data-folder-filter="' + safeId + '">' + safeLbl + '</button>';
            });
            html += '<button type="button" class="folder-pill folder-pill-add" id="addFolderBtn" title="Создать папку" aria-label="Создать папку">+</button>';
            bar.innerHTML = html;

            bar.querySelectorAll('[data-folder-filter]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    window.QuantaChatOrg.setFilter(btn.getAttribute('data-folder-filter'));
                });
            });
            var addBtn = bar.querySelector('#addFolderBtn');
            if (addBtn) addBtn.addEventListener('click', function () { window.QuantaChatOrg.createFolderPrompt(); });
            updateFolderScrollArrows();
        }
    };

    function updateFolderScrollArrows() {
        var bar = document.getElementById('chatFolderBar');
        var leftBtn = document.getElementById('folderScrollLeft');
        var rightBtn = document.getElementById('folderScrollRight');
        if (!bar || !leftBtn || !rightBtn) return;
        var canLeft = bar.scrollLeft > 4;
        var canRight = bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 4;
        leftBtn.hidden = !canLeft;
        rightBtn.hidden = !canRight;
    }

    function bindFolderBarScroll() {
        var bar = document.getElementById('chatFolderBar');
        var leftBtn = document.getElementById('folderScrollLeft');
        var rightBtn = document.getElementById('folderScrollRight');
        if (!bar || bar.dataset.scrollBound) return;
        bar.dataset.scrollBound = '1';

        // Mouse wheel scrolls folder pills horizontally
        bar.addEventListener('wheel', function (e) {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && bar.scrollWidth > bar.clientWidth) {
                e.preventDefault();
                bar.scrollLeft += e.deltaY;
                updateFolderScrollArrows();
            }
        }, { passive: false });

        bar.addEventListener('scroll', updateFolderScrollArrows, { passive: true });
        window.addEventListener('resize', updateFolderScrollArrows, { passive: true });

        if (leftBtn) {
            leftBtn.addEventListener('click', function () {
                bar.scrollBy({ left: -120, behavior: 'smooth' });
            });
        }
        if (rightBtn) {
            rightBtn.addEventListener('click', function () {
                bar.scrollBy({ left: 120, behavior: 'smooth' });
            });
        }
        setTimeout(updateFolderScrollArrows, 120);
    }

    /* ============================================================
       3. LIVE CODE PREVIEW (ARTIFACTS SANDBOX)
       ============================================================ */
    var PREVIEWABLE_LANGS = new Set(['html', 'htm', 'svg', 'xml', 'css', 'js', 'javascript']);
    var _currentPreviewHtml = '';

    function buildPreviewDocument(code, lang) {
        var l = (lang || '').toLowerCase();
        if (l === 'svg' || (l === 'xml' && /<svg[\s>]/i.test(code))) {
            return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;display:flex;align-items:center;justify-content:center;background:#0f0f12;color:#fff;}svg{max-width:95vw;max-height:95vh;}</style></head><body>' + code + '</body></html>';
        }
        if (l === 'css') {
            return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + code + '</style></head><body><div class="demo" style="padding:24px;font-family:system-ui,sans-serif;"><h1>CSS Preview</h1><p>Пример текста и кнопки:</p><button>Кнопка</button></div></body></html>';
        }
        if (l === 'js' || l === 'javascript') {
            return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#0f0f12;color:#e4e4e7;font:14px/1.6 ui-monospace,monospace;}pre{white-space:pre-wrap;}</style></head><body><pre id="out"></pre><script>(function(){var o=document.getElementById("out");var log=function(){o.textContent+=Array.from(arguments).map(function(a){return typeof a==="object"?JSON.stringify(a,null,2):String(a);}).join(" ")+"\\n";};console.log=log;console.warn=log;console.error=log;try{' + code + '}catch(e){log("Error:",e.message);}})();<\/script></body></html>';
        }
        // HTML
        if (/<html[\s>]|<!doctype/i.test(code)) return code;
        return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:16px;font-family:Inter,system-ui,sans-serif;}</style></head><body>' + code + '</body></html>';
    }

    function openCodePreview(code, lang) {
        var modal = document.getElementById('codePreviewModal');
        var frame = document.getElementById('codePreviewFrame');
        var title = document.getElementById('codePreviewTitle');
        if (!modal || !frame) return;
        _currentPreviewHtml = buildPreviewDocument(code, lang);
        if (title) title.textContent = 'Live-превью (' + (lang || 'HTML').toUpperCase() + ')';
        frame.classList.remove('is-mobile');
        frame.setAttribute('srcdoc', _currentPreviewHtml);
        modal.classList.add('open');
    }

    function closeCodePreview() {
        var modal = document.getElementById('codePreviewModal');
        var frame = document.getElementById('codePreviewFrame');
        if (modal) modal.classList.remove('open');
        if (frame) frame.removeAttribute('srcdoc');
    }

    /* ============================================================
       4. ON-DEMAND KATEX (MATH) & MERMAID (DIAGRAMS)
       ============================================================ */
    var _katexPromise = null;
    var _mermaidPromise = null;
    var _mermaidSeq = 0;

    function loadScript(src) {
        return new Promise(function (resolve, reject) {
            var s = document.createElement('script');
            s.src = src;
            s.crossOrigin = 'anonymous';
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
        });
    }

    function loadCss(href) {
        if (document.querySelector('link[href="' + href + '"]')) return;
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = href;
        l.crossOrigin = 'anonymous';
        document.head.appendChild(l);
    }

    function ensureKaTeX() {
        if (window.renderMathInElement) return Promise.resolve();
        if (_katexPromise) return _katexPromise;
        loadCss('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css');
        _katexPromise = loadScript('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js')
            .then(function () {
                return loadScript('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js');
            })
            .catch(function (e) {
                _katexPromise = null;
                console.warn('KaTeX load error:', e);
            });
        return _katexPromise;
    }

    function ensureMermaid() {
        if (window.mermaid) return Promise.resolve();
        if (_mermaidPromise) return _mermaidPromise;
        _mermaidPromise = loadScript('https://cdn.jsdelivr.net/npm/mermaid@10.9.3/dist/mermaid.min.js')
            .then(function () {
                if (window.mermaid) {
                    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
                    window.mermaid.initialize({
                        startOnLoad: false,
                        securityLevel: 'strict',
                        theme: isLight ? 'default' : 'dark'
                    });
                }
            })
            .catch(function (e) {
                _mermaidPromise = null;
                console.warn('Mermaid load error:', e);
            });
        return _mermaidPromise;
    }

    function enhanceCodeBlocks(root) {
        root.querySelectorAll('.code-block-wrapper').forEach(function (wrap) {
            if (wrap.dataset.qEnhanced) return;
            var langEl = wrap.querySelector('.code-block-lang');
            var codeEl = wrap.querySelector('pre code');
            var actions = wrap.querySelector('.code-block-actions');
            if (!langEl || !codeEl || !actions) return;

            var lang = (langEl.textContent || '').trim().toLowerCase();
            wrap.dataset.qEnhanced = '1';

            // 1) Live Preview button for HTML / CSS / JS / SVG
            if (PREVIEWABLE_LANGS.has(lang)) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'code-action-btn code-preview-btn';
                btn.textContent = 'Превью';
                btn.title = 'Открыть интерактивное превью в песочнице';
                btn.addEventListener('click', function () {
                    openCodePreview(codeEl.textContent || '', lang);
                });
                actions.insertBefore(btn, actions.firstChild);
            }

            // 2) Mermaid Diagram rendering
            if (lang === 'mermaid') {
                var src = (codeEl.textContent || '').trim();
                if (!src) return;
                var diagramBox = document.createElement('div');
                diagramBox.className = 'mermaid-diagram-box';
                diagramBox.innerHTML = '<div class="mermaid-loading">Рендеринг диаграммы…</div>';
                wrap.insertBefore(diagramBox, wrap.querySelector('pre'));
                var pre = wrap.querySelector('pre');
                if (pre) pre.hidden = true;

                var toggleBtn = document.createElement('button');
                toggleBtn.type = 'button';
                toggleBtn.className = 'code-action-btn';
                toggleBtn.textContent = 'Код';
                toggleBtn.addEventListener('click', function () {
                    var showingCode = !pre.hidden;
                    pre.hidden = showingCode;
                    diagramBox.hidden = !showingCode;
                    toggleBtn.textContent = showingCode ? 'Код' : 'Диаграмма';
                });
                actions.insertBefore(toggleBtn, actions.firstChild);

                ensureMermaid().then(function () {
                    if (!window.mermaid) return;
                    var id = 'q_mmd_' + (++_mermaidSeq);
                    return window.mermaid.render(id, src).then(function (res) {
                        diagramBox.innerHTML = res.svg;
                    });
                }).catch(function () {
                    diagramBox.innerHTML = '<div class="mermaid-error">Не удалось отрисовать диаграмму (показан исходный код).</div>';
                    if (pre) pre.hidden = false;
                });
            }
        });
    }

    var MATH_HINT_RE = /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(^|[^\\])\$[^$\n]+\$/;

    function enhanceMath(root) {
        // Don't re-render while AI is actively streaming into a bubble
        if (window.genAbort) return;
        root.querySelectorAll('.msg-ai .msg-bubble, .msg-bubble').forEach(function (bubble) {
            if (bubble.dataset.qMathDone) return;
            var txt = bubble.textContent || '';
            if (!MATH_HINT_RE.test(txt)) return;
            bubble.dataset.qMathDone = '1';
            ensureKaTeX().then(function () {
                if (typeof window.renderMathInElement !== 'function') return;
                try {
                    window.renderMathInElement(bubble, {
                        delimiters: [
                            { left: '$$', right: '$$', display: true },
                            { left: '\\[', right: '\\]', display: true },
                            { left: '\\(', right: '\\)', display: false },
                            { left: '$', right: '$', display: false }
                        ],
                        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
                        throwOnError: false
                    });
                } catch (_) {}
            });
        });
    }

    var _obsTimer = null;
    function scheduleEnhance() {
        clearTimeout(_obsTimer);
        _obsTimer = setTimeout(function () {
            var body = document.getElementById('workspaceBody');
            if (!body) return;
            enhanceCodeBlocks(body);
            enhanceMath(body);
        }, 260);
    }

    /* ============================================================
       5. INIT
       ============================================================ */
    function init() {
        // Folder bar + horizontal scroll controls
        window.QuantaChatOrg.renderFolderBar();
        bindFolderBarScroll();

        // Private chat button & exit button
        var privBtn = document.getElementById('privateChatBtn');
        if (privBtn) privBtn.addEventListener('click', function () { window.togglePrivateChat(); });
        var privExit = document.getElementById('privateModeExitBtn');
        if (privExit) privExit.addEventListener('click', function () { window.togglePrivateChat(false); });

        // URL shortcut ?private=1 (from PWA / Android launcher shortcut)
        try {
            var sp = new URLSearchParams(window.location.search);
            if (sp.get('private') === '1') {
                window.quantaPrivateMode = true;
                updatePrivateUI();
            }
        } catch (_) {}

        // Live preview modal controls
        var pClose = document.getElementById('codePreviewCloseBtn');
        var pReload = document.getElementById('codePreviewReloadBtn');
        var pMobile = document.getElementById('codePreviewMobileBtn');
        var pOpenTab = document.getElementById('codePreviewOpenBtn');
        if (pClose) pClose.addEventListener('click', closeCodePreview);
        if (pReload) pReload.addEventListener('click', function () {
            var f = document.getElementById('codePreviewFrame');
            if (f && _currentPreviewHtml) f.setAttribute('srcdoc', _currentPreviewHtml);
        });
        if (pMobile) pMobile.addEventListener('click', function () {
            var f = document.getElementById('codePreviewFrame');
            if (f) {
                f.classList.toggle('is-mobile');
                pMobile.classList.toggle('active', f.classList.contains('is-mobile'));
            }
        });
        if (pOpenTab) pOpenTab.addEventListener('click', function () {
            if (!_currentPreviewHtml) return;
            var blob = new Blob([_currentPreviewHtml], { type: 'text/html;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            window.open(url, '_blank', 'noopener,noreferrer');
            setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                var m = document.getElementById('codePreviewModal');
                if (m && m.classList.contains('open')) closeCodePreview();
            }
        });

        // Observe chat workspace for new code blocks, Mermaid diagrams, and KaTeX formulas
        var wsBody = document.getElementById('workspaceBody');
        if (wsBody && typeof MutationObserver !== 'undefined') {
            var mo = new MutationObserver(scheduleEnhance);
            mo.observe(wsBody, { childList: true, subtree: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
