/* Quanta AI — Compliance, Cookie Consent, Form Consent Gate, Full GDPR Erasure & Keyboard Focus Trap */
(function () {
    'use strict';

    const CONSENT_KEY = 'quanta_consent_v1';

    function t(key, fallback) {
        if (window.QuantaI18n && typeof window.QuantaI18n.t === 'function') {
            var val = window.QuantaI18n.t(key);
            if (val && val !== key) return val;
        }
        return fallback || key;
    }

    function readConsent() {
        try {
            var raw = localStorage.getItem(CONSENT_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
    }

    function saveConsent(obj) {
        var payload = Object.assign({
            version: 1,
            necessary: true,
            functional: false,
            cloud: false,
            authAccepted: false,
            ageConfirmed: false,
            updatedAt: new Date().toISOString()
        }, readConsent() || {}, obj);
        try {
            localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
        } catch (_) {}
        return payload;
    }

    /* ===== 1. Cookie / Storage Consent Banner (No Dark Patterns) ===== */
    function showCookieBanner() {
        var banner = document.getElementById('cookieBanner');
        if (!banner) return;
        banner.hidden = false;
        banner.setAttribute('aria-hidden', 'false');
    }

    function hideCookieBanner() {
        var banner = document.getElementById('cookieBanner');
        if (!banner) return;
        banner.hidden = true;
        banner.setAttribute('aria-hidden', 'true');
    }

    function openCookieModal() {
        var modal = document.getElementById('cookieModal');
        if (!modal) return;
        var current = readConsent();
        var fnBox = document.getElementById('cookieOptFunctional');
        var clBox = document.getElementById('cookieOptCloud');
        // Never pre-check optional boxes if user hasn't consented yet
        if (fnBox) fnBox.checked = current ? !!current.functional : false;
        if (clBox) clBox.checked = current ? !!current.cloud : false;
        modal.classList.add('open');
        var firstFocus = modal.querySelector('button, input, [tabindex="0"]');
        if (firstFocus) firstFocus.focus();
    }

    function closeCookieModal() {
        var modal = document.getElementById('cookieModal');
        if (modal) modal.classList.remove('open');
    }

    window.openCookiePreferences = function () {
        hideCookieBanner();
        openCookieModal();
    };

    /* ===== 2. Form Consent Gate before Google Sign-In (Terms + Privacy + Age 13+/16+) ===== */
    var _origSignIn = null;

    function openAuthConsentModal() {
        var modal = document.getElementById('authConsentModal');
        if (!modal) {
            if (_origSignIn) _origSignIn();
            return;
        }
        var cTerms = document.getElementById('authConsentTerms');
        var cAge = document.getElementById('authConsentAge');
        var err = document.getElementById('authConsentError');
        if (cTerms) cTerms.checked = false;
        if (cAge) cAge.checked = false;
        if (err) err.hidden = true;
        modal.classList.add('open');
        if (cTerms) cTerms.focus();
    }

    function closeAuthConsentModal() {
        var modal = document.getElementById('authConsentModal');
        if (modal) modal.classList.remove('open');
    }

    function wrapGoogleSignIn() {
        if (typeof window.signInWithGoogle === 'function' && !window.signInWithGoogle.__quantaConsentWrapped) {
            _origSignIn = window.signInWithGoogle;
            var wrapped = function () {
                var c = readConsent();
                if (c && c.authAccepted && c.ageConfirmed) {
                    return _origSignIn.apply(this, arguments);
                }
                openAuthConsentModal();
            };
            wrapped.__quantaConsentWrapped = true;
            window.signInWithGoogle = wrapped;
        }
    }

    /* ===== 3. Full Data & Account Deletion (GDPR Art. 17 / 152-FZ) ===== */
    window.deleteAllUserDataAndAccount = async function () {
        var msg = 'Это действие навсегда удалит:\n• все локальные чаты, память, настройки и API-ключ;\n• кэш приложения;\n• если вы вошли через Google — все облачные чаты, профиль, общие ссылки и учётную запись Firebase Auth.\n\nВосстановить данные будет невозможно.';
        var confirmed = false;
        if (typeof window.quantaConfirm === 'function') {
            confirmed = await window.quantaConfirm({
                title: t('delete_account_btn', 'Удалить аккаунт и все данные навсегда?'),
                text: msg,
                okLabel: t('delete_all', 'Удалить всё'),
                danger: true
            });
        } else {
            confirmed = window.confirm(msg);
        }
        if (!confirmed) return;

        var cloudWarning = '';
        try {
            var fbAuth = (window.firebase && firebase.apps && firebase.apps.length) ? firebase.auth() : null;
            var fbDb = (window.firebase && firebase.apps && firebase.apps.length) ? firebase.firestore() : null;
            var user = fbAuth ? fbAuth.currentUser : window.currentUser;

            if (user && fbDb) {
                var uid = user.uid;
                // Delete chats & subcollection messages
                try {
                    var chatsSnap = await fbDb.collection('users').doc(uid).collection('chats').get();
                    for (var i = 0; i < chatsSnap.docs.length; i++) {
                        var chatDoc = chatsSnap.docs[i];
                        try {
                            var msgsSnap = await chatDoc.ref.collection('messages').get();
                            for (var j = 0; j < msgsSnap.docs.length; j++) {
                                await msgsSnap.docs[j].ref.delete();
                            }
                        } catch (_) {}
                        await chatDoc.ref.delete();
                    }
                } catch (_) {}

                // Delete profile & user root doc
                try { await fbDb.collection('users').doc(uid).collection('settings').doc('profile').delete(); } catch (_) {}
                try { await fbDb.collection('users').doc(uid).delete(); } catch (_) {}

                // Delete user's shared chat links
                try {
                    var sharesSnap = await fbDb.collection('shares').where('ownerUid', '==', uid).get();
                    for (var s = 0; s < sharesSnap.docs.length; s++) {
                        await sharesSnap.docs[s].ref.delete();
                    }
                } catch (_) {}

                // Delete Firebase Auth account
                try {
                    await user.delete();
                } catch (delErr) {
                    if (delErr && delErr.code === 'auth/requires-recent-login') {
                        cloudWarning = 'Облачные чаты и профиль удалены. Чтобы удалить саму учётную запись Firebase Auth, выйдите, войдите заново и нажмите кнопку удаления ещё раз.';
                        try { await fbAuth.signOut(); } catch (_) {}
                    }
                }
            }
        } catch (e) {
            console.warn('Cloud deletion notice:', e);
        }

        // Wipe localStorage & sessionStorage
        try { localStorage.clear(); } catch (_) {}
        try { sessionStorage.clear(); } catch (_) {}

        // Wipe Service Worker caches
        try {
            if ('caches' in window) {
                var keys = await caches.keys();
                await Promise.all(keys.map(function (k) { return caches.delete(k); }));
            }
        } catch (_) {}

        if (cloudWarning) {
            alert(cloudWarning);
        } else if (typeof window.showToast === 'function') {
            window.showToast('Все данные и аккаунт удалены');
        }
        setTimeout(function () { window.location.reload(); }, 600);
    };

    /* ===== 4. Keyboard Accessibility: Focus Trap & Escape Handling for Modals ===== */
    function trapFocus(e) {
        if (e.key !== 'Tab') return;
        var openModal = document.querySelector('.modal-overlay.open');
        if (!openModal) return;
        var focusables = Array.from(openModal.querySelectorAll(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(function (el) {
            return el.offsetParent !== null && !el.closest('[hidden]');
        });
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    }

    function handleEsc(e) {
        if (e.key !== 'Escape') return;
        var cm = document.getElementById('cookieModal');
        if (cm && cm.classList.contains('open')) { closeCookieModal(); return; }
        var am = document.getElementById('authConsentModal');
        if (am && am.classList.contains('open')) { closeAuthConsentModal(); return; }
    }

    /* ===== Init ===== */
    function init() {
        wrapGoogleSignIn();
        // Re-check after app.js finishes initializing
        setTimeout(wrapGoogleSignIn, 300);

        if (!readConsent()) {
            showCookieBanner();
        }

        var btnAccept = document.getElementById('cookieAcceptAllBtn');
        var btnEssential = document.getElementById('cookieEssentialBtn');
        var btnCustomize = document.getElementById('cookieCustomizeBtn');
        var btnSave = document.getElementById('cookieSaveBtn');
        var btnCloseModal = document.getElementById('cookieModalCloseBtn');

        if (btnAccept) btnAccept.addEventListener('click', function () {
            saveConsent({ functional: true, cloud: true });
            hideCookieBanner();
            closeCookieModal();
        });
        if (btnEssential) btnEssential.addEventListener('click', function () {
            saveConsent({ functional: false, cloud: false });
            hideCookieBanner();
            closeCookieModal();
        });
        if (btnCustomize) btnCustomize.addEventListener('click', function () {
            hideCookieBanner();
            openCookieModal();
        });
        if (btnSave) btnSave.addEventListener('click', function () {
            var fnBox = document.getElementById('cookieOptFunctional');
            var clBox = document.getElementById('cookieOptCloud');
            saveConsent({
                functional: fnBox ? fnBox.checked : false,
                cloud: clBox ? clBox.checked : false
            });
            hideCookieBanner();
            closeCookieModal();
        });
        if (btnCloseModal) btnCloseModal.addEventListener('click', closeCookieModal);

        // Auth consent modal handlers
        var authCancel = document.getElementById('authConsentCancelBtn');
        var authClose = document.getElementById('authConsentCloseBtn');
        var authContinue = document.getElementById('authConsentContinueBtn');

        if (authCancel) authCancel.addEventListener('click', closeAuthConsentModal);
        if (authClose) authClose.addEventListener('click', closeAuthConsentModal);
        if (authContinue) authContinue.addEventListener('click', function () {
            var cTerms = document.getElementById('authConsentTerms');
            var cAge = document.getElementById('authConsentAge');
            var err = document.getElementById('authConsentError');
            if (!cTerms || !cTerms.checked || !cAge || !cAge.checked) {
                if (err) err.hidden = false;
                return;
            }
            if (err) err.hidden = true;
            saveConsent({ authAccepted: true, ageConfirmed: true, cloud: true });
            closeAuthConsentModal();
            if (_origSignIn) _origSignIn();
        });

        var delBtn = document.getElementById('deleteAccountAllBtn');
        if (delBtn) delBtn.addEventListener('click', window.deleteAllUserDataAndAccount);

        document.addEventListener('keydown', trapFocus);
        document.addEventListener('keydown', handleEsc);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
