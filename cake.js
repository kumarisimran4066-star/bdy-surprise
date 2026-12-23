/* =====================================================================
   CAKE MODULE — Glowing candles, blow-out animation, wish reveal,
   relight option, and confetti burst.
   ===================================================================== */
(function (global) {
  'use strict';

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  let cakeStage;
  let candles;
  let makeWishBtn;
  let relightBtn;
  let wishCard;
  let isAnimating = false;
  let wishMade = false;

  function applyBlownState(instant = false) {
    if (instant) {
      candles.forEach((c) => {
        c.classList.add('is-out');
        c.classList.remove('is-blowing');
      });
      cakeStage.classList.add('is-blown-out');
      wishCard.hidden = false;
      makeWishBtn.hidden = true;
      relightBtn.hidden = false;
      return;
    }

    isAnimating = true;
    makeWishBtn.disabled = true;

    candles.forEach((candle, idx) => {
      setTimeout(() => {
        candle.classList.add('is-out', 'is-blowing');
        setTimeout(() => candle.classList.remove('is-blowing'), 1550);
      }, idx * 140);
    });

    const finishDelay = candles.length * 140 + 220;
    setTimeout(() => {
      cakeStage.classList.add('is-blown-out');
      wishCard.hidden = false;
      wishCard.classList.remove('is-entering');
      void wishCard.offsetWidth;
      wishCard.classList.add('is-entering');

      makeWishBtn.hidden = true;
      makeWishBtn.disabled = false;
      relightBtn.hidden = false;

      const rect = cakeStage.getBoundingClientRect();
      Effects.launchConfetti(140, rect.left + rect.width / 2, rect.top + 80);
      setTimeout(() => {
        Effects.launchConfetti(70, rect.left + rect.width * 0.28, rect.top + 100);
        Effects.launchConfetti(70, rect.left + rect.width * 0.72, rect.top + 100);
      }, 260);

      Effects.showToast('Happy Birthday! Your wish is on its way ✨', 'success');
      isAnimating = false;
    }, finishDelay);
  }

  function relightCandles() {
    if (isAnimating) return;
    candles.forEach((c) => c.classList.remove('is-out', 'is-blowing'));
    cakeStage.classList.remove('is-blown-out');
    wishCard.hidden = true;
    relightBtn.hidden = true;
    makeWishBtn.hidden = false;
    wishMade = false;
    Storage.setState('wishMade', false).catch(() => {});
    Effects.showToast('Candles relit — make another wish anytime!', 'info');
  }

  async function init() {
    cakeStage = document.getElementById('cakeStage');
    candles = Array.from(document.querySelectorAll('#candlesRow .candle'));
    makeWishBtn = document.getElementById('makeWishBtn');
    relightBtn = document.getElementById('relightBtn');
    wishCard = document.getElementById('wishRevealCard');

    if (!cakeStage || !makeWishBtn || !relightBtn || !wishCard) return;

    try {
      wishMade = Boolean(await Storage.getState('wishMade', false));
      if (wishMade) applyBlownState(true);
    } catch (_) {
      wishMade = false;
    }

    makeWishBtn.addEventListener('click', () => {
      if (isAnimating || wishMade) return;
      wishMade = true;
      Storage.setState('wishMade', true).catch(() => {});
      applyBlownState(false);
    });

    relightBtn.addEventListener('click', relightCandles);
  }

  function reset() {
    if (!cakeStage) return;
    wishMade = false;
    isAnimating = false;
    candles.forEach((c) => c.classList.remove('is-out', 'is-blowing'));
    cakeStage.classList.remove('is-blown-out');
    wishCard.hidden = true;
    relightBtn.hidden = true;
    makeWishBtn.hidden = false;
    makeWishBtn.disabled = false;
  }

  global.ScrapbookCake = { init, reset };
})(window);
