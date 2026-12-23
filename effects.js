/* =====================================================================
   EFFECTS MODULE — Confetti Canvas, Floating Motifs, Desktop Cursor,
   Scroll Reveals, Toasts, and Custom Confirmation Modal
   ===================================================================== */
(function (global) {
  'use strict';

  const CONFETTI_COLORS = [
    '#f3cfd6', '#e6a5b4', '#ddd5ec', '#bdb0d8',
    '#f7dcc8', '#ebbf9e', '#d2dfd0', '#a9c4a6',
    '#eadfce', '#f5dca8', '#fdf8f0'
  ];

  // ---- Confetti Canvas Engine ----
  const canvas = document.getElementById('confettiCanvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  let particles = [];
  let rafId = null;

  function resizeCanvas() {
    if (!canvas) return;
    canvas.width = global.innerWidth;
    canvas.height = global.innerHeight;
  }

  function createParticle(originX, originY, spread) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * spread;
    const speed = 6 + Math.random() * 11;
    const shapes = ['rect', 'circle', 'heart', 'petal'];
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 3,
      vy: Math.sin(angle) * speed - Math.random() * 3,
      size: 6 + Math.random() * 7,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.24,
      gravity: 0.16 + Math.random() * 0.08,
      drag: 0.985,
      alpha: 1,
      decay: 0.0045 + Math.random() * 0.0055,
      shape: shapes[Math.floor(Math.random() * shapes.length)]
    };
  }

  function drawHeart(c, size) {
    const s = size * 0.55;
    c.beginPath();
    c.moveTo(0, s * 0.65);
    c.bezierCurveTo(-s * 1.3, -s * 0.3, -s * 0.8, -s * 1.35, 0, -s * 0.45);
    c.bezierCurveTo(s * 0.8, -s * 1.35, s * 1.3, -s * 0.3, 0, s * 0.65);
    c.fill();
  }

  function animateConfetti() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vRot;
      p.alpha -= p.decay;

      if (p.alpha <= 0 || p.y > canvas.height + 30) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size / 3.2, p.size, p.size * 0.62);
      } else if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.6, p.size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawHeart(ctx, p.size);
      }

      ctx.restore();
    }

    if (particles.length > 0) {
      rafId = requestAnimationFrame(animateConfetti);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      rafId = null;
    }
  }

  function launchConfetti(count = 110, originX = null, originY = null) {
    if (!canvas || !ctx) return;
    resizeCanvas();
    const x = originX ?? canvas.width * 0.5;
    const y = originY ?? canvas.height * 0.52;

    for (let i = 0; i < count; i++) {
      particles.push(createParticle(x, y, 2.2));
    }
    if (!rafId) {
      rafId = requestAnimationFrame(animateConfetti);
    }
  }

  function launchGrandCelebration() {
    if (!canvas) return;
    resizeCanvas();
    launchConfetti(90, canvas.width * 0.25, canvas.height * 0.62);
    launchConfetti(90, canvas.width * 0.75, canvas.height * 0.62);
    setTimeout(() => launchConfetti(110, canvas.width * 0.5, canvas.height * 0.42), 260);
    setTimeout(() => launchConfetti(75, canvas.width * 0.35, canvas.height * 0.55), 600);
    setTimeout(() => launchConfetti(75, canvas.width * 0.65, canvas.height * 0.55), 820);
  }

  // ---- Welcome Floating Hearts, Flowers & Sparkles ----
  function populateWelcomeAmbience() {
    const container = document.getElementById('welcomeAmbience');
    if (!container || container.childElementCount > 0) return;

    const glyphs = ['♡', '✿', '✦', '❀', '♥', '⋆'];
    const colors = ['#d99aa8', '#a899c4', '#8ea68a', '#dfb18f', '#e5b3bd', '#c7badf'];
    const total = global.innerWidth < 560 ? 16 : 26;

    for (let i = 0; i < total; i++) {
      const span = document.createElement('span');
      span.className = 'floating-motif';
      span.textContent = glyphs[i % glyphs.length];
      span.style.left = `${(Math.random() * 96 + 2).toFixed(2)}%`;
      span.style.bottom = `${(-10 - Math.random() * 20).toFixed(2)}px`;
      span.style.fontSize = `${(13 + Math.random() * 17).toFixed(1)}px`;
      span.style.color = colors[i % colors.length];
      span.style.setProperty('--motif-opacity', (0.38 + Math.random() * 0.36).toFixed(2));
      span.style.setProperty('--sway', `${(Math.random() * 44 - 22).toFixed(0)}px`);
      span.style.animationDuration = `${(11 + Math.random() * 12).toFixed(2)}s`;
      span.style.animationDelay = `${(-Math.random() * 18).toFixed(2)}s`;
      container.appendChild(span);
    }
  }

  // ---- Desktop-only Custom Cursor ----
  function initCustomCursor() {
    const isDesktopFine = global.matchMedia('(pointer: fine) and (hover: hover)').matches;
    if (!isDesktopFine) return;

    const dot = document.getElementById('customCursorDot');
    const ring = document.getElementById('customCursorRing');
    if (!dot || !ring) return;

    document.body.classList.add('has-custom-cursor');

    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;

    document.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      dot.style.left = `${mouseX}px`;
      dot.style.top = `${mouseY}px`;
      document.body.classList.remove('cursor-hidden');
    });

    document.addEventListener('mouseleave', () => {
      document.body.classList.add('cursor-hidden');
    });

    document.addEventListener('mouseover', (e) => {
      const interactive = e.target.closest('a, button, label, [role="button"], input[type="range"]');
      document.body.classList.toggle('cursor-hover', Boolean(interactive));
    });

    function followRing() {
      ringX += (mouseX - ringX) * 0.16;
      ringY += (mouseY - ringY) * 0.16;
      ring.style.left = `${ringX}px`;
      ring.style.top = `${ringY}px`;
      requestAnimationFrame(followRing);
    }
    requestAnimationFrame(followRing);
  }

  // ---- Scroll Reveal Observer ----
  let revealObserver = null;

  function initScrollReveals() {
    if (!('IntersectionObserver' in global)) {
      document.querySelectorAll('.reveal-on-scroll').forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' }
    );

    observeReveals(document);
  }

  function observeReveals(root = document) {
    if (!revealObserver) return;
    root.querySelectorAll('.reveal-on-scroll:not(.is-revealed)').forEach((el) => {
      revealObserver.observe(el);
    });
  }

  // ---- Toast Notifications ----
  function showToast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    while (container.children.length >= 2) {
      container.firstElementChild.remove();
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 260);
    }, duration);
  }

  // ---- Accessible Promise-based Confirm Dialog ----
  function confirmAction({ title = 'Are you sure?', message = '', confirmText = 'Confirm', cancelText = 'Cancel' } = {}) {
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmTitle');
    const msgEl = document.getElementById('confirmMessage');
    const acceptBtn = document.getElementById('confirmAcceptBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');

    if (!modal || !titleEl || !msgEl || !acceptBtn || !cancelBtn) {
      return Promise.resolve(global.confirm(message || title));
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    acceptBtn.textContent = confirmText;
    cancelBtn.textContent = cancelText;

    modal.hidden = false;
    document.body.classList.add('modal-open');
    acceptBtn.focus();

    return new Promise((resolve) => {
      const cleanup = (result) => {
        modal.hidden = true;
        document.body.classList.remove('modal-open');
        acceptBtn.removeEventListener('click', onAccept);
        cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(result);
      };

      const onAccept = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBackdrop = (e) => { if (e.target === modal) cleanup(false); };
      const onKey = (e) => { if (e.key === 'Escape') cleanup(false); };

      acceptBtn.addEventListener('click', onAccept);
      cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
    });
  }

  global.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  global.ScrapbookEffects = {
    launchConfetti,
    launchGrandCelebration,
    populateWelcomeAmbience,
    initCustomCursor,
    initScrollReveals,
    observeReveals,
    showToast,
    confirmAction
  };
})(window);
