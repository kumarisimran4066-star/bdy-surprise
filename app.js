/* =====================================================================
   APP ORCHESTRATOR — Initializes all scrapbook modules, navigation,
   welcome transition, loading screen, preview mode, editable header,
   back-to-top, and full reset with confirmation.
   ===================================================================== */
(function (global) {
  'use strict';

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  const DEFAULT_PROFILE = {
    recipientName: 'My Bestie',
    subheading:
      'Celebrating your laughter, your kindness, and every unforgettable page we have written together.'
  };

  let loadingScreen, welcomeScreen, openSurpriseBtn, mainApp;
  let mobileMenuBtn, primaryNav, navLinks, backToTopBtn;
  let previewModeBtn, exitPreviewBtn, previewBanner, reopenWelcomeBtn, resetAllBtn;
  let recipientNameEl, subheadingEl;

  function showMainApp(withBurst = false) {
    welcomeScreen.classList.add('is-leaving');
    document.body.classList.remove('is-welcome-active');
    mainApp.classList.add('is-visible');
    mainApp.setAttribute('aria-hidden', 'false');

    setTimeout(() => {
      welcomeScreen.hidden = true;
    }, 860);

    if (withBurst) {
      setTimeout(() => {
        Effects.launchConfetti(85, global.innerWidth * 0.5, global.innerHeight * 0.38);
      }, 280);
    }

    // Re-trigger reveals visible immediately on entry
    setTimeout(() => Effects.observeReveals(document), 220);
    Storage.setState('hasOpenedWelcome', true).catch(() => {});
  }

  function showWelcomeScreen() {
    welcomeScreen.hidden = false;
    // Allow layout paint before removing leaving class
    requestAnimationFrame(() => {
      welcomeScreen.classList.remove('is-leaving');
      document.body.classList.add('is-welcome-active');
    });
    mainApp.setAttribute('aria-hidden', 'true');
  }

  function setPreviewMode(enabled) {
    document.body.classList.toggle('preview-mode', enabled);
    if (previewBanner) previewBanner.hidden = !enabled;
    if (previewModeBtn) {
      previewModeBtn.classList.toggle('is-active', enabled);
      previewModeBtn.setAttribute('aria-pressed', String(enabled));
    }
    if (recipientNameEl) recipientNameEl.contentEditable = enabled ? 'false' : 'true';
    if (subheadingEl) subheadingEl.contentEditable = enabled ? 'false' : 'true';

    document.querySelectorAll('.note-content, #letterGreeting, #letterBody, #letterSignature').forEach((el) => {
      el.contentEditable = enabled ? 'false' : 'true';
    });

    if (global.ScrapbookGallery) global.ScrapbookGallery.syncPreviewState();
    Effects.showToast(
      enabled ? 'Preview Mode enabled — clean reading view.' : 'Edit Mode restored.',
      'info'
    );
  }

  function initNavigation() {
    if (mobileMenuBtn && primaryNav) {
      mobileMenuBtn.addEventListener('click', () => {
        const expanded = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
        mobileMenuBtn.setAttribute('aria-expanded', String(!expanded));
        primaryNav.classList.toggle('is-open', !expanded);
      });
    }

    navLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('#')) return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });

        if (primaryNav && primaryNav.classList.contains('is-open')) {
          primaryNav.classList.remove('is-open');
          if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
        }
      });
    });

    // Active section scroll spy
    const sections = Array.from(document.querySelectorAll('main section[id]'));
    if ('IntersectionObserver' in global && sections.length > 0) {
      const spy = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.id;
              navLinks.forEach((l) => {
                l.classList.toggle('is-active', l.dataset.section === id);
              });
            }
          });
        },
        { rootMargin: '-32% 0px -55% 0px', threshold: 0 }
      );
      sections.forEach((s) => spy.observe(s));
    }

    // Back-to-top visibility
    if (backToTopBtn) {
      const toggleTopBtn = () => {
        backToTopBtn.hidden = global.scrollY < 380;
      };
      global.addEventListener('scroll', toggleTopBtn, { passive: true });
      toggleTopBtn();

      backToTopBtn.addEventListener('click', () => {
        global.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  async function initEditableHeader() {
    if (!recipientNameEl || !subheadingEl) return;

    try {
      const profile = await Storage.getState('profile', null);
      const bundledProfile =
        global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.profile
          ? global.SCRAPBOOK_BUNDLED.profile
          : null;
      const source = profile && typeof profile === 'object' ? profile : bundledProfile;
      if (source && typeof source === 'object') {
        recipientNameEl.textContent = source.recipientName || DEFAULT_PROFILE.recipientName;
        subheadingEl.textContent = source.subheading || DEFAULT_PROFILE.subheading;
      }
    } catch (_) {
      const bundledProfile =
        global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.profile
          ? global.SCRAPBOOK_BUNDLED.profile
          : null;
      if (bundledProfile) {
        recipientNameEl.textContent = bundledProfile.recipientName || DEFAULT_PROFILE.recipientName;
        subheadingEl.textContent = bundledProfile.subheading || DEFAULT_PROFILE.subheading;
      }
    }

    const saveProfile = Storage.debounce(() => {
      Storage.setState('profile', {
        recipientName: (recipientNameEl.textContent || '').trim() || DEFAULT_PROFILE.recipientName,
        subheading: (subheadingEl.textContent || '').trim() || DEFAULT_PROFILE.subheading
      }).catch(() => {});
    }, 250);

    recipientNameEl.addEventListener('input', saveProfile);
    subheadingEl.addEventListener('input', saveProfile);
  }

  async function handleResetAll() {
    const ok = await Effects.confirmAction({
      title: 'Reset entire scrapbook?',
      message:
        'This will permanently remove all uploaded photos, your custom music file, edited notes, memories, wish state, and letter edits from this browser.',
      confirmText: 'Reset Everything',
      cancelText: 'Cancel'
    });
    if (!ok) return;

    try {
      await Storage.clearAll();
    } catch (err) {
      console.error('Reset error:', err);
    }

    if (recipientNameEl) recipientNameEl.textContent = DEFAULT_PROFILE.recipientName;
    if (subheadingEl) subheadingEl.textContent = DEFAULT_PROFILE.subheading;

    setPreviewMode(false);
    global.ScrapbookCake.reset();
    global.ScrapbookGallery.reset();
    await global.ScrapbookNotes.reset();
    await global.ScrapbookTimeline.reset();
    global.ScrapbookMusic.reset();
    await global.ScrapbookLetter.reset();

    Effects.showToast('Scrapbook has been freshly reset.', 'info');
    showWelcomeScreen();
    global.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function boot() {
    loadingScreen = document.getElementById('loadingScreen');
    welcomeScreen = document.getElementById('welcomeScreen');
    openSurpriseBtn = document.getElementById('openSurpriseBtn');
    mainApp = document.getElementById('mainApp');
    mobileMenuBtn = document.getElementById('mobileMenuBtn');
    primaryNav = document.getElementById('primaryNav');
    navLinks = Array.from(document.querySelectorAll('#primaryNav .nav-link'));
    backToTopBtn = document.getElementById('backToTopBtn');
    previewModeBtn = document.getElementById('previewModeBtn');
    exitPreviewBtn = document.getElementById('exitPreviewBtn');
    previewBanner = document.getElementById('previewBanner');
    reopenWelcomeBtn = document.getElementById('reopenWelcomeBtn');
    resetAllBtn = document.getElementById('resetAllBtn');
    recipientNameEl = document.getElementById('recipientName');
    subheadingEl = document.getElementById('journalSubheading');

    // Visual atmosphere & helpers
    Effects.populateWelcomeAmbience();
    Effects.initCustomCursor();
    Effects.initScrollReveals();

    // Guarantee loading screen never gets stuck even if storage is slow/blocked
    let loaderHidden = false;
    const hideLoader = () => {
      if (loaderHidden) return;
      loaderHidden = true;
      if (loadingScreen) loadingScreen.classList.add('is-hidden');
      document.body.classList.remove('is-loading');
    };
    const safetyTimer = setTimeout(hideLoader, 2800);

    // Initialize all feature modules safely in parallel
    await Promise.allSettled([
      initEditableHeader(),
      global.ScrapbookCake.init(),
      global.ScrapbookGallery.init(),
      global.ScrapbookNotes.init(),
      global.ScrapbookTimeline.init(),
      global.ScrapbookMusic.init(),
      global.ScrapbookLetter.init()
    ]);

    initNavigation();

    // Welcome & header buttons
    if (openSurpriseBtn) {
      openSurpriseBtn.addEventListener('click', () => {
        if (global.ScrapbookMusic && typeof global.ScrapbookMusic.playFromStart === 'function') {
          global.ScrapbookMusic.playFromStart();
        }
        showMainApp(true);
      });
    }
    if (reopenWelcomeBtn) {
      reopenWelcomeBtn.addEventListener('click', showWelcomeScreen);
    }
    if (previewModeBtn) {
      previewModeBtn.addEventListener('click', () => {
        setPreviewMode(!document.body.classList.contains('preview-mode'));
      });
    }
    if (exitPreviewBtn) {
      exitPreviewBtn.addEventListener('click', () => setPreviewMode(false));
    }
    if (resetAllBtn) {
      resetAllBtn.addEventListener('click', handleResetAll);
    }

    // Fade out loading screen gracefully
    clearTimeout(safetyTimer);
    setTimeout(hideLoader, 520);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
