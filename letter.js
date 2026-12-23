/* =====================================================================
   LETTER MODULE — Animated wax-sealed envelope, editable heartfelt
   letter with autosave, rising hearts animation, and grand celebration.
   ===================================================================== */
(function (global) {
  'use strict';

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  const DEFAULT_LETTER = {
    greeting: 'My dearest friend,',
    body: `Thank you for being the calm on my loud days, the biggest laugh in my quiet ones, and the kind of rare friendship that feels like coming home. Watching you grow, chase the things you care about, and still stay so deeply gentle with everyone around you is one of my favorite privileges in life.

Today is all about celebrating every little spark that makes you, you — your terrible late-night jokes, your honest advice, your stubborn warmth, and the magic you carry into every room without even trying.

I am endlessly grateful that our paths crossed and that I get to keep collecting stories beside you.`,
    signature: 'Always your best friend ♡'
  };

  let sceneEl, triggerBtn, toggleBtn, letterPaper, closeBtn, heartsLayer, celebrateBtn;
  let greetingEl, bodyEl, signatureEl;
  let isOpen = false;
  let heartsInterval = null;

  function spawnHeart() {
    if (!heartsLayer) return;
    const heart = document.createElement('span');
    heart.className = 'rising-heart';
    const colors = ['#d99aa8', '#e6a8b6', '#b8a5d6', '#dfb18f', '#9fb89b'];
    const glyphs = ['♡', '♥', '❤', '❀'];
    heart.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
    heart.style.left = `${(10 + Math.random() * 80).toFixed(1)}%`;
    heart.style.fontSize = `${(14 + Math.random() * 16).toFixed(0)}px`;
    heart.style.color = colors[Math.floor(Math.random() * colors.length)];
    heart.style.setProperty('--hx', `${(Math.random() * 64 - 32).toFixed(0)}px`);
    heart.style.setProperty('--dur', `${(2.8 + Math.random() * 1.8).toFixed(2)}s`);
    heartsLayer.appendChild(heart);
    setTimeout(() => heart.remove(), 4800);
  }

  function startHeartsBurst() {
    for (let i = 0; i < 12; i++) {
      setTimeout(spawnHeart, i * 110);
    }
    clearInterval(heartsInterval);
    heartsInterval = setInterval(() => {
      if (isOpen) spawnHeart();
    }, 850);
  }

  function stopHearts() {
    clearInterval(heartsInterval);
    heartsInterval = null;
  }

  function setEnvelopeState(open) {
    isOpen = open;
    sceneEl.classList.toggle('is-open', open);
    triggerBtn.setAttribute('aria-expanded', String(open));
    if (toggleBtn) {
      toggleBtn.querySelector('span').textContent = open ? 'Fold Envelope' : 'Open Envelope';
    }

    if (open) {
      startHeartsBurst();
      setTimeout(() => {
        if (!isOpen) return;
        letterPaper.hidden = false;
        letterPaper.classList.remove('is-opening');
        void letterPaper.offsetWidth;
        letterPaper.classList.add('is-opening');
        letterPaper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 420);
    } else {
      stopHearts();
      letterPaper.hidden = true;
    }
  }

  const persistLetter = Storage.debounce(async () => {
    const data = {
      greeting: greetingEl.textContent || '',
      body: bodyEl.textContent || '',
      signature: signatureEl.textContent || ''
    };
    try {
      await Storage.setState('letter', data);
    } catch (_) {
      Effects.showToast('Could not save letter edits locally.', 'error');
    }
  }, 260);

  function applyLetterData(data) {
    if (greetingEl) greetingEl.textContent = data.greeting ?? DEFAULT_LETTER.greeting;
    if (bodyEl) bodyEl.textContent = data.body ?? DEFAULT_LETTER.body;
    if (signatureEl) signatureEl.textContent = data.signature ?? DEFAULT_LETTER.signature;
  }

  async function init() {
    sceneEl = document.getElementById('envelopeScene');
    triggerBtn = document.getElementById('envelopeTrigger');
    toggleBtn = document.getElementById('toggleEnvelopeBtn');
    letterPaper = document.getElementById('letterPaper');
    closeBtn = document.getElementById('closeLetterBtn');
    heartsLayer = document.getElementById('letterHeartsLayer');
    celebrateBtn = document.getElementById('finalCelebrateBtn');
    greetingEl = document.getElementById('letterGreeting');
    bodyEl = document.getElementById('letterBody');
    signatureEl = document.getElementById('letterSignature');

    if (!sceneEl || !triggerBtn || !letterPaper) return;

    try {
      const saved = await Storage.getState('letter', null);
      const bundledLetter =
        global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.letter
          ? global.SCRAPBOOK_BUNDLED.letter
          : null;
      if (saved && typeof saved === 'object') {
        applyLetterData(saved);
      } else if (bundledLetter && typeof bundledLetter === 'object') {
        applyLetterData(bundledLetter);
      }
    } catch (_) {
      if (global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.letter) {
        applyLetterData(global.SCRAPBOOK_BUNDLED.letter);
      }
    }

    triggerBtn.addEventListener('click', () => setEnvelopeState(!isOpen));
    if (toggleBtn) toggleBtn.addEventListener('click', () => setEnvelopeState(!isOpen));
    if (closeBtn) closeBtn.addEventListener('click', () => setEnvelopeState(false));

    [greetingEl, bodyEl, signatureEl].forEach((el) => {
      if (el) el.addEventListener('input', persistLetter);
    });

    if (celebrateBtn) {
      celebrateBtn.addEventListener('click', () => {
        Effects.launchGrandCelebration();
        for (let i = 0; i < 16; i++) {
          setTimeout(spawnHeart, i * 85);
        }
        Effects.showToast('Cheers to our forever friendship! 🎉♡', 'success', 3800);
      });
    }
  }

  async function reset() {
    applyLetterData(DEFAULT_LETTER);
    setEnvelopeState(false);
    await Storage.setState('letter', DEFAULT_LETTER).catch(() => {});
  }

  global.ScrapbookLetter = { init, reset };
})(window);
