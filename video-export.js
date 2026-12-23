/* =====================================================================
   VIDEO EXPORT MODULE — "Download My Birthday Video"
   Renders the completed pastel scrapbook (Welcome, Cake & Wish, all
   Gallery Polaroids uncropped, Little Notes, Memory Lane cards/photos,
   and Final Heartfelt Letter with confetti & floating hearts) onto a
   1280×720 HTML5 Canvas at 30 fps, mixes the selected background song
   via Web Audio API, records via MediaRecorder (MP4 preferred, WebM
   fallback), and auto-downloads the finished video.
   ===================================================================== */
(function (global) {
  'use strict';

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  const WIDTH = 1280;
  const HEIGHT = 720;
  const FPS = 30;
  const FADE_SEC = 0.45;

  const NOTE_COLORS = {
    pink: '#f7dbe1',
    cream: '#fdf5e4',
    lavender: '#e5def2',
    peach: '#fae3d2',
    sage: '#dbe7d9',
    beige: '#efe5d6'
  };

  const TAPE_COLORS = ['#f3cfd6', '#d2dfd0', '#ddd5ec', '#f7dcc8'];
  const CONFETTI_COLORS = ['#f3cfd6', '#e6a5b4', '#ddd5ec', '#bdb0d8', '#f7dcc8', '#ebbf9e', '#d2dfd0', '#a9c4a6', '#f5dca8'];

  let exportBtn, cancelBtn, progressWrap, progressLabel, progressBar, progressPercent, statusEl;
  let activeJob = null;

  function setStatus(msg, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.classList.toggle('is-error', isError);
    statusEl.hidden = !msg;
  }

  function updateProgress(pct, label) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (progressBar) progressBar.style.width = `${clamped}%`;
    if (progressPercent) progressPercent.textContent = `${clamped}%`;
    if (progressLabel && label) progressLabel.textContent = label;
  }

  function pickSupportedMime() {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'MP4' },
      { mime: 'video/mp4;codecs=avc1,mp4a', ext: 'mp4', label: 'MP4' },
      { mime: 'video/mp4', ext: 'mp4', label: 'MP4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM' }
    ];
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      } catch (_) {}
    }
    return { mime: '', ext: 'webm', label: 'WebM' };
  }

  function slugFilename(name) {
    const slug = String(name || 'birthday-video')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return slug || 'birthday-video';
  }

  function loadImageFromBlobOrUrl(source) {
    return new Promise((resolve) => {
      if (!source) { resolve(null); return; }
      const img = new Image();
      let objectUrl = null;
      img.onload = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        resolve(img);
      };
      img.onerror = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      if (source instanceof Blob) {
        objectUrl = URL.createObjectURL(source);
        img.src = objectUrl;
      } else {
        img.src = source;
      }
    });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 10) {
    const paragraphs = String(text || '').split(/\r?\n/);
    const lines = [];
    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
        continue;
      }
      const words = trimmed.split(/\s+/);
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = word;
          if (lines.length >= maxLines) return lines;
        } else {
          line = test;
        }
      }
      if (line) {
        lines.push(line);
        if (lines.length >= maxLines) return lines;
      }
    }
    return lines;
  }

  // Draw image with strict object-fit: contain (zero cropping/stretching!)
  function drawImageContain(ctx, img, boxX, boxY, boxW, boxH) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = boxX + (boxW - dw) / 2;
    const dy = boxY + (boxH - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
    return { x: dx, y: dy, w: dw, h: dh };
  }

  function drawPaperBackground(ctx, t) {
    const grad = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    grad.addColorStop(0, '#fdf6ee');
    grad.addColorStop(0.5, '#f9eef0');
    grad.addColorStop(1, '#f1edf7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Soft pastel corner glows
    const glows = [
      { x: 180, y: 140, r: 300, c: 'rgba(243,207,214,0.38)' },
      { x: 1120, y: 160, r: 320, c: 'rgba(221,213,236,0.36)' },
      { x: 240, y: 600, r: 300, c: 'rgba(210,223,208,0.35)' },
      { x: 1060, y: 580, r: 300, c: 'rgba(247,220,200,0.38)' }
    ];
    for (const g of glows) {
      const rg = ctx.createRadialGradient(g.x, g.y, 10, g.x, g.y, g.r);
      rg.addColorStop(0, g.c);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle dot-grid journal pattern
    ctx.fillStyle = 'rgba(130, 108, 98, 0.14)';
    for (let x = 26; x < WIDTH; x += 32) {
      for (let y = 26; y < HEIGHT; y += 32) {
        ctx.fillRect(x, y, 1.8, 1.8);
      }
    }

    // Gently drifting pastel hearts & sparkles
    const glyphs = ['♡', '✦', '✿', '⋆'];
    const colors = ['rgba(217,154,168,0.45)', 'rgba(168,153,196,0.42)', 'rgba(142,166,138,0.42)', 'rgba(223,177,143,0.45)'];
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < 16; i++) {
      const seed = i * 97.3;
      const x = ((seed * 13) % (WIDTH - 80)) + 40 + Math.sin(t * 0.7 + i) * 18;
      const speed = 18 + (i % 5) * 6;
      const y = HEIGHT + 30 - (((t * speed) + i * 71) % (HEIGHT + 80));
      ctx.font = `${14 + (i % 4) * 5}px Georgia, serif`;
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillText(glyphs[i % glyphs.length], x, y);
    }
    ctx.restore();
  }

  function drawWashiTape(ctx, cx, cy, w, h, angleDeg, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = color;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let sx = -w / 2 + 8; sx < w / 2; sx += 16) {
      ctx.fillRect(sx, -h / 2, 5, h);
    }
    ctx.restore();
  }

  function drawConfettiBurst(ctx, originX, originY, localT, count = 65) {
    if (localT < 0) return;
    for (let i = 0; i < count; i++) {
      const angle = ((i / count) * Math.PI * 1.4) - Math.PI * 1.2 + Math.sin(i * 4.1) * 0.25;
      const speed = 170 + ((i * 37) % 210);
      const x = originX + Math.cos(angle) * speed * localT;
      const y = originY + Math.sin(angle) * speed * localT + 140 * localT * localT;
      const alpha = Math.max(0, 1 - localT * 0.55);
      if (alpha <= 0) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(localT * (2 + (i % 5)) + i);
      ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      if (i % 3 === 0) {
        ctx.fillRect(-5, -3, 10, 6);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawWelcomeScene(ctx, data, p, t) {
    const scale = 0.96 + Math.min(1, p * 2.5) * 0.04;
    ctx.save();
    ctx.translate(WIDTH / 2, HEIGHT / 2);
    ctx.scale(scale, scale);

    // Paper card shadow + body
    ctx.shadowColor = 'rgba(74, 57, 51, 0.14)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 14;
    drawRoundedRect(ctx, -410, -235, 820, 470, 22);
    ctx.fillStyle = '#fffdf8';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(130, 108, 98, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawWashiTape(ctx, -370, -232, 120, 28, -18, '#f3cfd6');
    drawWashiTape(ctx, 370, -232, 120, 28, 17, '#d2dfd0');
    drawWashiTape(ctx, 372, 230, 110, 26, -14, '#ddd5ec');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#93817a';
    ctx.font = '700 13px "Quicksand", sans-serif';
    ctx.fillText('✦  BIRTHDAY SCRAPBOOK EDITION  ✦', 0, -135);

    ctx.fillStyle = '#453733';
    ctx.font = 'italic 600 56px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('A Little Surprise For', 0, -52);
    ctx.fillText('Someone Special', 0, 10);

    ctx.fillStyle = '#a96978';
    ctx.font = '600 44px "Caveat", cursive';
    ctx.fillText(`Happy Birthday, ${data.profile.recipientName} ♡`, 0, 88);

    ctx.fillStyle = '#6e5c56';
    ctx.font = '500 20px "Patrick Hand", "Quicksand", sans-serif';
    const subLines = wrapLines(ctx, data.profile.subheading, 640, 2);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, 0, 140 + idx * 28);
    });

    ctx.restore();
  }

  function drawCakeScene(ctx, data, p, t, duration) {
    const localSec = p * duration;
    const blown = localSec > 1.75;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#453733';
    ctx.font = '600 44px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(blown ? 'Your wish has been sent to the stars!' : 'Close Your Eyes & Make a Wish', WIDTH / 2, 128);

    // Paper backing card
    ctx.shadowColor = 'rgba(74, 57, 51, 0.1)';
    ctx.shadowBlur = 32;
    drawRoundedRect(ctx, 290, 168, 700, 440, 22);
    ctx.fillStyle = '#fffdf9';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(130, 108, 98, 0.14)';
    ctx.stroke();

    drawWashiTape(ctx, WIDTH / 2, 168, 130, 26, -1.5, '#f7dcc8');

    const cx = WIDTH / 2;
    const baseY = 472;

    // Cake pedestal & plate
    ctx.fillStyle = '#e6dacb';
    drawRoundedRect(ctx, cx - 34, baseY + 12, 68, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#dfd1bf';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 46, 82, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff9f0';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 10, 162, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bottom lavender tier
    drawRoundedRect(ctx, cx - 140, baseY - 82, 280, 92, 14);
    ctx.fillStyle = '#ddd5ec';
    ctx.fill();
    // Sage ribbon
    ctx.fillStyle = '#d2dfd0';
    ctx.fillRect(cx - 140, baseY - 26, 280, 12);
    // Pearls
    ctx.fillStyle = '#fffdf9';
    for (let px = cx - 126; px <= cx + 126; px += 18) {
      ctx.beginPath();
      ctx.arc(px, baseY - 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top pink tier
    drawRoundedRect(ctx, cx - 102, baseY - 158, 204, 80, 14);
    ctx.fillStyle = '#f3cfd6';
    ctx.fill();
    // Cream frosting drips
    ctx.fillStyle = '#fffaf3';
    for (let dx = cx - 86; dx <= cx + 86; dx += 28) {
      const dh = dx === cx ? 32 : (Math.abs(dx - cx) < 40 ? 22 : 26);
      drawRoundedRect(ctx, dx - 11, baseY - 160, 22, dh, 10);
      ctx.fill();
    }
    drawRoundedRect(ctx, cx - 104, baseY - 168, 208, 20, 10);
    ctx.fill();

    // 5 candles
    const candleColors = ['#f3cfd6', '#c8bce0', '#fdf8f0', '#b7cab5', '#f7dcc8'];
    const heights = [44, 54, 64, 54, 44];
    for (let i = 0; i < 5; i++) {
      const kx = cx + (i - 2) * 34;
      const ky = baseY - 164;
      const kh = heights[i];
      drawRoundedRect(ctx, kx - 7, ky - kh, 14, kh, 3);
      ctx.fillStyle = candleColors[i];
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,92,86,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Wick
      ctx.fillStyle = '#4e3b35';
      ctx.fillRect(kx - 1, ky - kh - 8, 2, 8);

      const outAt = 1.15 + i * 0.14;
      if (localSec < outAt) {
        const flicker = Math.sin(t * 14 + i * 2.1) * 2.2;
        const glow = ctx.createRadialGradient(kx, ky - kh - 18, 2, kx, ky - kh - 18, 30);
        glow.addColorStop(0, 'rgba(255,222,128,0.68)');
        glow.addColorStop(1, 'rgba(255,222,128,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(kx, ky - kh - 18, 30, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffae52';
        ctx.beginPath();
        ctx.ellipse(kx + flicker * 0.3, ky - kh - 19, 7, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffde6';
        ctx.beginPath();
        ctx.ellipse(kx, ky - kh - 16, 3.2, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Rising smoke puff
        const smokeAge = localSec - outAt;
        if (smokeAge < 1.5) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 0.5 - smokeAge * 0.34);
          ctx.fillStyle = '#a89fa2';
          ctx.beginPath();
          ctx.arc(kx + Math.sin(smokeAge * 4 + i) * 6, ky - kh - 18 - smokeAge * 38, 7 + smokeAge * 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    if (blown) {
      drawConfettiBurst(ctx, cx, baseY - 190, localSec - 1.75, 72);
      ctx.fillStyle = '#a96978';
      ctx.font = '600 32px "Caveat", cursive';
      ctx.fillText('May every dream in your heart come true ♡', cx, 575);
    }

    ctx.restore();
  }

  function drawPhotoScene(ctx, item, p, totalPhotos) {
    const tiltDeg = ((item.tilt || 0) * 0.55) + Math.sin(p * Math.PI) * 0.5;
    const floatY = Math.sin(p * Math.PI) * -6;
    const hasCaption = Boolean((item.caption || '').trim());

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#93817a';
    ctx.font = '700 13px "Quicksand", sans-serif';
    ctx.fillText(`OUR PHOTO GALLERY  •  #${String(item.idx + 1).padStart(2, '0')} OF ${String(totalPhotos).padStart(2, '0')}`, WIDTH / 2, 54);

    // Compute Polaroid frame dimensions dynamically from natural image aspect ratio (zero cropping!)
    const maxImgW = 860;
    const maxImgH = hasCaption ? 465 : 515;
    let frameImgW = 540;
    let frameImgH = 420;
    if (item.img && item.img.naturalWidth && item.img.naturalHeight) {
      const sc = Math.min(maxImgW / item.img.naturalWidth, maxImgH / item.img.naturalHeight);
      frameImgW = Math.max(260, item.img.naturalWidth * sc);
      frameImgH = Math.max(200, item.img.naturalHeight * sc);
    }

    const padX = 22;
    const padTop = 22;
    const padBottom = hasCaption ? 74 : 44;
    const cardW = frameImgW + padX * 2;
    const cardH = frameImgH + padTop + padBottom;

    ctx.translate(WIDTH / 2, HEIGHT / 2 + 12 + floatY);
    ctx.rotate((tiltDeg * Math.PI) / 180);

    ctx.shadowColor = 'rgba(74, 57, 51, 0.16)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 10);
    ctx.fillStyle = '#fffdf9';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(110, 92, 86, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Inner pastel photo well + uncropped image
    const wellX = -cardW / 2 + padX;
    const wellY = -cardH / 2 + padTop;
    ctx.fillStyle = '#f8efe1';
    ctx.fillRect(wellX, wellY, frameImgW, frameImgH);
    drawImageContain(ctx, item.img, wellX, wellY, frameImgW, frameImgH);

    // Washi tape on top of Polaroid
    drawWashiTape(ctx, 0, -cardH / 2, 114, 24, (item.idx % 2 === 0 ? -2.2 : 2.2), TAPE_COLORS[item.idx % TAPE_COLORS.length]);

    if (hasCaption) {
      ctx.fillStyle = '#453733';
      ctx.font = '600 32px "Caveat", cursive';
      const capText = item.caption.length > 68 ? `${item.caption.slice(0, 65)}…` : item.caption;
      ctx.fillText(capText, 0, cardH / 2 - 26);
    }

    ctx.restore();
  }

  function drawNotesScene(ctx, pair, slideIdx, totalSlides) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#93817a';
    ctx.font = '700 13px "Quicksand", sans-serif';
    ctx.fillText(`MY LITTLE NOTES  •  ${slideIdx + 1} / ${totalSlides}`, WIDTH / 2, 68);
    ctx.fillStyle = '#453733';
    ctx.font = '600 44px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Little Reminders For You', WIDTH / 2, 122);

    const count = pair.length;
    const noteW = count === 1 ? 480 : 410;
    const noteH = 380;
    const gap = 58;
    const totalW = count * noteW + (count - 1) * gap;
    const startX = (WIDTH - totalW) / 2;

    pair.forEach((note, i) => {
      const cx = startX + i * (noteW + gap) + noteW / 2;
      const cy = 415;
      const tilt = ((note.tilt || (i === 0 ? -2 : 2)) * Math.PI) / 180;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);

      ctx.shadowColor = 'rgba(74, 57, 51, 0.14)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      drawRoundedRect(ctx, -noteW / 2, -noteH / 2, noteW, noteH, 10);
      ctx.fillStyle = NOTE_COLORS[note.color] || '#fdf5e4';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(110, 92, 86, 0.12)';
      ctx.stroke();

      // Push pin
      ctx.fillStyle = '#d99aa8';
      ctx.beginPath();
      ctx.arc(0, -noteH / 2 + 4, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(-3, -noteH / 2 + 1, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#453733';
      ctx.textAlign = 'center';
      ctx.font = '600 32px "Caveat", cursive';
      const lines = wrapLines(ctx, note.text, noteW - 60, 8);
      const lineH = 40;
      const textStartY = -(lines.length * lineH) / 2 + 24;
      lines.forEach((ln, li) => ctx.fillText(ln, 0, textStartY + li * lineH));

      ctx.restore();
    });

    ctx.restore();
  }

  function drawMemoryScene(ctx, mem, idx, total) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#93817a';
    ctx.font = '700 13px "Quicksand", sans-serif';
    ctx.fillText(`OUR MEMORY LANE  •  ${idx + 1} / ${total}`, WIDTH / 2, 62);

    const cardX = 140;
    const cardY = 98;
    const cardW = WIDTH - 280;
    const cardH = 540;

    ctx.shadowColor = 'rgba(74, 57, 51, 0.12)';
    ctx.shadowBlur = 32;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.fillStyle = '#fffdf9';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(130, 108, 98, 0.15)';
    ctx.stroke();

    drawWashiTape(ctx, cardX + 70, cardY, 110, 26, -15, TAPE_COLORS[idx % TAPE_COLORS.length]);

    if (mem.img) {
      // Split card: left side uncropped memory photo/collage, right side story!
      const photoBoxX = cardX + 38;
      const photoBoxY = cardY + 38;
      const photoBoxW = 420;
      const photoBoxH = cardH - 76;
      drawRoundedRect(ctx, photoBoxX, photoBoxY, photoBoxW, photoBoxH, 10);
      ctx.fillStyle = '#f8efe1';
      ctx.fill();
      drawImageContain(ctx, mem.img, photoBoxX + 10, photoBoxY + 10, photoBoxW - 20, photoBoxH - 20);

      const textX = photoBoxX + photoBoxW + 46;
      const textW = cardW - (textX - cardX) - 42;
      ctx.textAlign = 'left';

      let curY = cardY + 108;
      if (mem.date) {
        ctx.fillStyle = '#a96978';
        ctx.font = '600 24px "Patrick Hand", sans-serif';
        ctx.fillText(mem.date, textX, curY);
        curY += 52;
      }

      ctx.fillStyle = '#453733';
      ctx.font = '600 38px "Cormorant Garamond", Georgia, serif';
      const titleLines = wrapLines(ctx, mem.title, textW, 3);
      titleLines.forEach((ln) => {
        ctx.fillText(ln, textX, curY);
        curY += 46;
      });

      curY += 16;
      ctx.fillStyle = '#6e5c56';
      ctx.font = '500 22px "Quicksand", sans-serif';
      const descLines = wrapLines(ctx, mem.description, textW, 7);
      descLines.forEach((ln) => {
        ctx.fillText(ln, textX, curY);
        curY += 32;
      });
    } else {
      ctx.textAlign = 'center';
      let curY = cardY + 145;
      if (mem.date) {
        ctx.fillStyle = '#a96978';
        ctx.font = '600 26px "Patrick Hand", sans-serif';
        ctx.fillText(mem.date, WIDTH / 2, curY);
        curY += 58;
      }
      ctx.fillStyle = '#453733';
      ctx.font = '600 46px "Cormorant Garamond", Georgia, serif';
      const titleLines = wrapLines(ctx, mem.title, cardW - 140, 2);
      titleLines.forEach((ln) => {
        ctx.fillText(ln, WIDTH / 2, curY);
        curY += 56;
      });
      curY += 20;
      ctx.fillStyle = '#6e5c56';
      ctx.font = '500 24px "Quicksand", sans-serif';
      const descLines = wrapLines(ctx, mem.description, cardW - 180, 6);
      descLines.forEach((ln) => {
        ctx.fillText(ln, WIDTH / 2, curY);
        curY += 36;
      });
    }

    ctx.restore();
  }

  const LETTER_BOX = {
    x: 150,
    y: 52,
    w: WIDTH - 300,
    h: HEIGHT - 104,
    padX: 66,
    padTop: 32,
    padBottom: 34,
    lineH: 34,
    blankH: 20,
    greetingFont: '600 42px "Caveat", cursive',
    bodyFont: '500 23px "Patrick Hand", sans-serif',
    quoteFont: 'italic 600 25px "Cormorant Garamond", Georgia, serif',
    closingFont: 'italic 19px "Cormorant Garamond", Georgia, serif',
    sigFont: '600 36px "Caveat", cursive',
    holdStart: 2.5,
    scrollPxPerSec: 46,
    holdEnd: 3.2
  };

  function layoutLetter(ctx, data) {
    const innerW = LETTER_BOX.w - LETTER_BOX.padX * 2;
    const viewportH = LETTER_BOX.h - LETTER_BOX.padTop - LETTER_BOX.padBottom;

    ctx.save();
    ctx.font = LETTER_BOX.greetingFont;
    const greetingLines = wrapLines(
      ctx,
      data.letter.greeting || 'My dearest friend,',
      innerW,
      Infinity
    );

    ctx.font = LETTER_BOX.bodyFont;
    const bodyLines = wrapLines(ctx, data.letter.body || '', innerW, Infinity);

    ctx.font = LETTER_BOX.quoteFont;
    const quoteText = '“No matter how many birthdays pass, I hope we always create beautiful memories together.”';
    const quoteLines = wrapLines(ctx, quoteText, innerW - 64, Infinity);

    ctx.font = LETTER_BOX.sigFont;
    const sigLines = wrapLines(
      ctx,
      data.letter.signature || 'Always your best friend ♡',
      innerW,
      Infinity
    );
    ctx.restore();

    let y = 34; // Top baseline space inside scrolled stationery
    const greetingY = y;
    y += greetingLines.length * 48 + 18;

    const bodyY = y;
    bodyLines.forEach((ln) => {
      y += ln === '' ? LETTER_BOX.blankH : LETTER_BOX.lineH;
    });
    y += 28;

    const quotePadY = 22;
    const quoteLineH = 34;
    const quoteH = quotePadY * 2 + quoteLines.length * quoteLineH;
    const quoteY = y;
    y += quoteH + 42;

    const closingY = y;
    y += 38;

    const sigY = y;
    y += sigLines.length * 42 + 12;

    const contentH = y;
    const scrollDist = Math.max(0, contentH - viewportH);
    const scrollDur = scrollDist > 0 ? scrollDist / LETTER_BOX.scrollPxPerSec : 0;
    const duration =
      scrollDist > 0
        ? LETTER_BOX.holdStart + scrollDur + LETTER_BOX.holdEnd
        : 7.5;

    return {
      innerW,
      viewportH,
      greetingLines,
      greetingY,
      bodyLines,
      bodyY,
      quoteLines,
      quoteY,
      quoteH,
      quotePadY,
      quoteLineH,
      closingY,
      sigLines,
      sigY,
      contentH,
      scrollDist,
      scrollDur,
      duration
    };
  }

  function drawLetterScene(ctx, data, p, duration, layout) {
    const localSec = p * duration;
    const lt = layout || layoutLetter(ctx, data);
    const { x: lx, y: ly, w: lw, h: lh, padX, padTop, padBottom } = LETTER_BOX;
    const clipX = lx + 12;
    const clipY = ly + padTop - 10;
    const clipW = lw - 24;
    const clipH = lh - padTop - padBottom + 20;

    // Calculate smooth scroll offset: hold top -> steady scroll -> hold bottom
    let scrollY = 0;
    if (lt.scrollDist > 0) {
      if (localSec <= LETTER_BOX.holdStart) {
        scrollY = 0;
      } else if (localSec >= LETTER_BOX.holdStart + lt.scrollDur) {
        scrollY = lt.scrollDist;
      } else {
        const sp = (localSec - LETTER_BOX.holdStart) / lt.scrollDur;
        // Subtle ease-in/out strictly on the very ends so middle reading speed stays calm
        const eased = sp < 0.08
          ? (sp / 0.08) * (sp / 0.08) * 0.08
          : sp > 0.92
            ? 1 - ((1 - sp) / 0.08) * ((1 - sp) / 0.08) * 0.08
            : sp;
        scrollY = Math.max(0, Math.min(lt.scrollDist, eased * lt.scrollDist));
      }
    }

    ctx.save();

    // Outer stationery paper sheet
    ctx.shadowColor = 'rgba(74, 57, 51, 0.14)';
    ctx.shadowBlur = 34;
    drawRoundedRect(ctx, lx, ly, lw, lh, 18);
    ctx.fillStyle = '#fffdf8';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(130, 108, 98, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Clipped scrolling inner viewport (zero text ever cut off outside sheet)
    ctx.save();
    drawRoundedRect(ctx, clipX, clipY, clipW, clipH, 12);
    ctx.clip();

    // Ruled lines scroll organically with the paper text
    const ruleStart = ly + padTop - (scrollY % LETTER_BOX.lineH);
    ctx.strokeStyle = 'rgba(182, 166, 158, 0.18)';
    ctx.lineWidth = 1;
    for (let ry = ruleStart; ry < ly + lh; ry += LETTER_BOX.lineH) {
      ctx.beginPath();
      ctx.moveTo(lx + 40, ry);
      ctx.lineTo(lx + lw - 40, ry);
      ctx.stroke();
    }

    const baseTop = ly + padTop + (lt.scrollDist === 0 ? Math.max(0, (lt.viewportH - lt.contentH) * 0.35) : 0) - scrollY;
    const textLeft = lx + padX;

    // Greeting
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a96978';
    ctx.font = LETTER_BOX.greetingFont;
    lt.greetingLines.forEach((ln, idx) => {
      ctx.fillText(ln, textLeft, baseTop + lt.greetingY + idx * 48);
    });

    // Complete Letter Body (ALL lines, preserving blank paragraph breaks)
    ctx.fillStyle = '#453733';
    ctx.font = LETTER_BOX.bodyFont;
    let curY = baseTop + lt.bodyY;
    lt.bodyLines.forEach((ln) => {
      if (ln === '') {
        curY += LETTER_BOX.blankH;
      } else {
        ctx.fillText(ln, textLeft, curY);
        curY += LETTER_BOX.lineH;
      }
    });

    // Highlighted required promise quote
    const qy = baseTop + lt.quoteY;
    drawRoundedRect(ctx, textLeft - 4, qy, lt.innerW + 8, lt.quoteH, 10);
    ctx.fillStyle = 'rgba(243, 207, 214, 0.34)';
    ctx.fill();
    ctx.fillStyle = '#d99aa8';
    ctx.fillRect(textLeft - 4, qy, 5, lt.quoteH);

    ctx.fillStyle = '#453733';
    ctx.font = LETTER_BOX.quoteFont;
    ctx.textAlign = 'center';
    lt.quoteLines.forEach((ln, idx) => {
      ctx.fillText(ln, WIDTH / 2, qy + lt.quotePadY + 22 + idx * lt.quoteLineH);
    });

    // Closing words & signature
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6e5c56';
    ctx.font = LETTER_BOX.closingFont;
    ctx.fillText('With all my love,', lx + lw - padX, baseTop + lt.closingY);

    ctx.fillStyle = '#a96978';
    ctx.font = LETTER_BOX.sigFont;
    lt.sigLines.forEach((ln, idx) => {
      ctx.fillText(ln, lx + lw - padX, baseTop + lt.sigY + idx * 42);
    });

    // Gentle soft fade masks at top/bottom edge only while scrolling past content
    if (scrollY > 4) {
      const topFade = ctx.createLinearGradient(0, clipY, 0, clipY + 38);
      topFade.addColorStop(0, 'rgba(255, 253, 248, 0.96)');
      topFade.addColorStop(1, 'rgba(255, 253, 248, 0)');
      ctx.fillStyle = topFade;
      ctx.fillRect(clipX, clipY, clipW, 38);
    }
    if (scrollY < lt.scrollDist - 4) {
      const botFade = ctx.createLinearGradient(0, clipY + clipH - 38, 0, clipY + clipH);
      botFade.addColorStop(0, 'rgba(255, 253, 248, 0)');
      botFade.addColorStop(1, 'rgba(255, 253, 248, 0.96)');
      ctx.fillStyle = botFade;
      ctx.fillRect(clipX, clipY + clipH - 38, clipW, 38);
    }

    ctx.restore();

    // Washi tapes sit crisp on top of the outer frame
    drawWashiTape(ctx, lx + 48, ly + 4, 114, 24, -18, '#f3cfd6');
    drawWashiTape(ctx, lx + lw - 48, ly + 4, 114, 24, 18, '#ddd5ec');

    // Subtle scroll indicator dot bar on right margin when letter scrolls
    if (lt.scrollDist > 0) {
      const trackX = lx + lw - 22;
      const trackY = clipY + 24;
      const trackH = clipH - 48;
      ctx.fillStyle = 'rgba(217, 154, 168, 0.25)';
      drawRoundedRect(ctx, trackX, trackY, 4, trackH, 2);
      ctx.fill();
      const thumbH = Math.max(36, (lt.viewportH / lt.contentH) * trackH);
      const thumbY = trackY + (scrollY / lt.scrollDist) * (trackH - thumbH);
      ctx.fillStyle = '#d99aa8';
      drawRoundedRect(ctx, trackX, thumbY, 4, thumbH, 2);
      ctx.fill();
    }

    // Gentle celebratory confetti once viewer reaches the closing lines
    const celebrateAt = lt.scrollDist > 0 ? LETTER_BOX.holdStart + lt.scrollDur - 0.3 : 1.5;
    if (localSec > celebrateAt) {
      drawConfettiBurst(ctx, WIDTH * 0.22, HEIGHT * 0.56, localSec - celebrateAt, 42);
      drawConfettiBurst(ctx, WIDTH * 0.78, HEIGHT * 0.56, localSec - celebrateAt - 0.2, 42);
    }

    ctx.restore();
  }

  async function gatherVideoData() {
    let rawPhotos = [];
    let rawMemories = [];
    let rawAudio = null;
    let savedNotes = null;
    let savedProfile = null;
    let savedLetter = null;

    try { rawPhotos = await Storage.getAllPhotos(); } catch (_) {}
    try { rawMemories = await Storage.getAllMemories(); } catch (_) {}
    try { rawAudio = await Storage.getAudio(); } catch (_) {}
    try { savedNotes = await Storage.getState('notes', null); } catch (_) {}
    try { savedProfile = await Storage.getState('profile', null); } catch (_) {}
    try { savedLetter = await Storage.getState('letter', null); } catch (_) {}

    const profile = {
      recipientName: (document.getElementById('recipientName')?.textContent || '').trim() || savedProfile?.recipientName || 'My Bestie',
      subheading: (document.getElementById('journalSubheading')?.textContent || '').trim() || savedProfile?.subheading || ''
    };

    const letter = {
      greeting: document.getElementById('letterGreeting')?.textContent || savedLetter?.greeting || 'My dearest friend,',
      body: document.getElementById('letterBody')?.textContent || savedLetter?.body || '',
      signature: document.getElementById('letterSignature')?.textContent || savedLetter?.signature || 'Always your best friend ♡'
    };

    const noteEls = Array.from(document.querySelectorAll('#notesBoard .sticky-note'));
    const notes = noteEls.length > 0
      ? noteEls.map((el) => {
          const colorCls = Array.from(el.classList).find((c) => c.startsWith('note-') && c !== 'note-content');
          return {
            text: el.querySelector('.note-content')?.textContent || '',
            color: colorCls ? colorCls.replace('note-', '') : 'cream',
            tilt: parseFloat(el.style.getPropertyValue('--note-tilt')) || 0
          };
        })
      : (Array.isArray(savedNotes) ? savedNotes : []);

    const photos = [];
    for (let i = 0; i < rawPhotos.length; i++) {
      const p = rawPhotos[i];
      const liveCaption = document.querySelector(`#photoGrid [data-photo-id="${p.id}"] .polaroid-caption-input`)?.value;
      const img = await loadImageFromBlobOrUrl(p.blob || p.dataUrl);
      if (!img) continue;
      photos.push({
        img,
        caption: typeof liveCaption === 'string' ? liveCaption : (p.caption || ''),
        tilt: typeof p.tilt === 'number' ? p.tilt : ((i % 2 === 0 ? -1 : 1) * 1.4),
        idx: i
      });
    }

    const memories = [];
    for (let i = 0; i < rawMemories.length; i++) {
      const m = rawMemories[i];
      const img = m.blob ? await loadImageFromBlobOrUrl(m.blob) : null;
      memories.push({
        title: m.title || '',
        date: m.date || '',
        description: m.description || '',
        img
      });
    }

    return { profile, photos, notes, memories, letter, audioBlob: rawAudio?.blob || null, audioTitle: rawAudio?.title || '' };
  }

  function buildScenes(data, ctx) {
    const scenes = [];
    scenes.push({ type: 'welcome', duration: 3.4, label: 'Welcome cover' });
    scenes.push({ type: 'cake', duration: 4.0, label: 'Birthday cake & wish' });

    data.photos.forEach((ph, i) => {
      scenes.push({ type: 'photo', duration: 2.2, item: ph, label: `Photo ${i + 1} of ${data.photos.length}` });
    });

    // Notes in readable pairs of 2
    for (let i = 0; i < data.notes.length; i += 2) {
      const pair = data.notes.slice(i, i + 2);
      const slideIdx = Math.floor(i / 2);
      const totalSlides = Math.ceil(data.notes.length / 2);
      scenes.push({ type: 'notes', duration: 3.2, pair, slideIdx, totalSlides, label: `Little notes (${slideIdx + 1}/${totalSlides})` });
    }

    data.memories.forEach((mem, i) => {
      scenes.push({ type: 'memory', duration: 3.0, mem, idx: i, total: data.memories.length, label: `Memory ${i + 1} of ${data.memories.length}` });
    });

    const letterLayout = ctx ? layoutLetter(ctx, data) : null;
    const letterDuration = letterLayout ? letterLayout.duration : 10.0;
    scenes.push({
      type: 'letter',
      duration: letterDuration,
      layout: letterLayout,
      label: 'Final letter & celebration'
    });
    return scenes;
  }

  function renderFrame(ctx, data, scenes, elapsed, totalDuration) {
    drawPaperBackground(ctx, elapsed);

    let cursor = 0;
    let active = scenes[scenes.length - 1];
    let sceneStart = Math.max(0, totalDuration - active.duration);
    for (const s of scenes) {
      if (elapsed >= cursor && elapsed < cursor + s.duration) {
        active = s;
        sceneStart = cursor;
        break;
      }
      cursor += s.duration;
    }

    const localSec = Math.max(0, elapsed - sceneStart);
    const p = Math.min(1, localSec / active.duration);

    let alpha = 1;
    if (localSec < FADE_SEC) alpha = localSec / FADE_SEC;
    else if (localSec > active.duration - FADE_SEC) alpha = Math.max(0, (active.duration - localSec) / FADE_SEC);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    if (active.type === 'welcome') drawWelcomeScene(ctx, data, p, elapsed);
    else if (active.type === 'cake') drawCakeScene(ctx, data, p, elapsed, active.duration);
    else if (active.type === 'photo') drawPhotoScene(ctx, active.item, p, data.photos.length);
    else if (active.type === 'notes') drawNotesScene(ctx, active.pair, active.slideIdx, active.totalSlides);
    else if (active.type === 'memory') drawMemoryScene(ctx, active.mem, active.idx, active.total);
    else if (active.type === 'letter') drawLetterScene(ctx, data, p, active.duration, active.layout);
    ctx.restore();

    return active.label;
  }

  async function startVideoExport() {
    if (activeJob) return;

    const format = pickSupportedMime();
    if (!format || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
      setStatus('Your browser does not support in-browser video recording. Please try the latest Chrome, Edge, or Safari.', true);
      Effects.showToast('Video export is not supported in this browser.', 'error');
      return;
    }

    exportBtn.disabled = true;
    if (cancelBtn) cancelBtn.hidden = false;
    if (progressWrap) progressWrap.hidden = false;
    setStatus('');
    updateProgress(2, 'Loading your photos, notes, memories & fonts…');

    let audioCtx = null;
    let audioSource = null;
    let recorder = null;
    let timerId = null;
    let cancelled = false;

    const cleanup = () => {
      if (timerId) { clearInterval(timerId); timerId = null; }
      try { if (audioSource) audioSource.stop(); } catch (_) {}
      try { if (audioCtx && audioCtx.state !== 'closed') audioCtx.close(); } catch (_) {}
      activeJob = null;
      exportBtn.disabled = false;
      if (cancelBtn) cancelBtn.hidden = true;
    };

    activeJob = {
      cancel() {
        cancelled = true;
        try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch (_) {}
        cleanup();
        if (progressWrap) progressWrap.hidden = true;
        setStatus('Video export cancelled.');
      }
    };

    try {
      if (document.fonts && document.fonts.ready) {
        try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); } catch (_) {}
      }

      const data = await gatherVideoData();
      if (cancelled) return;

      const canvas = document.createElement('canvas');
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const ctx = canvas.getContext('2d');

      const scenes = buildScenes(data, ctx);
      const totalDuration = scenes.reduce((sum, s) => sum + s.duration, 0);

      const stream = canvas.captureStream(FPS);

      // Mix selected background song into the recorded video stream (no disruption to page player!)
      let audioIncluded = false;
      if (data.audioBlob instanceof Blob) {
        updateProgress(4, 'Preparing your selected birthday song…');
        try {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (AudioCtx) {
            audioCtx = new AudioCtx();
            const arrBuf = await data.audioBlob.arrayBuffer();
            const decoded = await Promise.race([
              audioCtx.decodeAudioData(arrBuf.slice(0)),
              new Promise((_, rej) => setTimeout(() => rej(new Error('Audio decode timed out')), 4000))
            ]);
            const dest = audioCtx.createMediaStreamDestination();
            const gain = audioCtx.createGain();
            gain.gain.setValueAtTime(0.85, audioCtx.currentTime);
            // Smooth fade-out at end of video
            const fadeStart = Math.max(0, totalDuration - 1.8);
            gain.gain.setValueAtTime(0.85, audioCtx.currentTime + fadeStart);
            gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + totalDuration);

            audioSource = audioCtx.createBufferSource();
            audioSource.buffer = decoded;
            audioSource.loop = true;
            audioSource.connect(gain);
            gain.connect(dest);

            dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
            audioIncluded = true;
          }
        } catch (err) {
          console.warn('Could not decode audio for video export; continuing without song:', err);
          try { if (audioCtx && audioCtx.state !== 'closed') audioCtx.close(); } catch (_) {}
          audioCtx = null;
          audioSource = null;
        }
      }

      if (cancelled) { cleanup(); return; }

      const chunks = [];
      const recOpts = { videoBitsPerSecond: 4_500_000 };
      if (format.mime) recOpts.mimeType = format.mime;

      try {
        recorder = new MediaRecorder(stream, recOpts);
      } catch (_) {
        recorder = new MediaRecorder(stream);
      }

      const finalExt = (recorder.mimeType || format.mime || '').includes('mp4') ? 'mp4' : 'webm';
      const finalLabel = finalExt.toUpperCase();

      const donePromise = new Promise((resolve, reject) => {
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.onerror = (e) => reject(e.error || new Error('Recording error'));
        recorder.onstop = () => resolve();
      });

      // Draw initial frame before starting recorder
      renderFrame(ctx, data, scenes, 0, totalDuration);

      if (audioSource && audioCtx) {
        if (audioCtx.state === 'suspended') {
          try {
            await Promise.race([
              audioCtx.resume(),
              new Promise((r) => setTimeout(r, 800))
            ]);
          } catch (_) {}
        }
        try { audioSource.start(0); } catch (_) {}
      }

      recorder.start(250);
      updateProgress(5, `Recording: ${scenes[0].label} (0s / ${Math.round(totalDuration)}s)`);
      const startWall = performance.now();

      await new Promise((resolve) => {
        timerId = setInterval(() => {
          if (cancelled) { resolve(); return; }
          const elapsed = (performance.now() - startWall) / 1000;
          if (elapsed >= totalDuration) {
            renderFrame(ctx, data, scenes, totalDuration, totalDuration);
            updateProgress(99, 'Finalizing video file…');
            clearInterval(timerId);
            timerId = null;
            resolve();
            return;
          }
          const label = renderFrame(ctx, data, scenes, elapsed, totalDuration);
          updateProgress((elapsed / totalDuration) * 98, `Recording: ${label} (${Math.round(elapsed)}s / ${Math.round(totalDuration)}s)`);
        }, Math.round(1000 / FPS));
      });

      if (cancelled) return;

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      await donePromise;

      const outType = finalExt === 'mp4' ? 'video/mp4' : 'video/webm';
      const videoBlob = new Blob(chunks, { type: outType });
      const filename = `${slugFilename(`birthday-video-for-${data.profile.recipientName}`)}.${finalExt}`;
      triggerDownload(videoBlob, filename);

      updateProgress(100, `Done! Downloaded ${filename}`);
      const sizeMb = (videoBlob.size / (1024 * 1024)).toFixed(1);
      setStatus(
        `Saved "${filename}" (${finalLabel}, 1280×720 HD, ${Math.round(totalDuration)}s, ${sizeMb} MB)` +
        `${audioIncluded ? ' with your selected song' : ' (no song selected)'}.` +
        (finalExt === 'webm' ? ' Note: your browser recorded WebM because native MP4 encoding is unavailable in this browser.' : '')
      );
      Effects.showToast(`Birthday video (${finalLabel}) downloaded! ♡`, 'success', 4000);
    } catch (err) {
      if (!cancelled) {
        console.error('Video export failed:', err);
        setStatus('Could not finish exporting the video. Please keep this tab open and try again.', true);
        Effects.showToast('Video export failed — please try again.', 'error');
      }
    } finally {
      if (!cancelled) cleanup();
    }
  }

  function init() {
    exportBtn = document.getElementById('downloadVideoBtn');
    cancelBtn = document.getElementById('cancelVideoBtn');
    progressWrap = document.getElementById('videoProgressWrap');
    progressLabel = document.getElementById('videoProgressLabel');
    progressBar = document.getElementById('videoProgressBar');
    progressPercent = document.getElementById('videoProgressPercent');
    statusEl = document.getElementById('videoStatusText');

    if (exportBtn) exportBtn.addEventListener('click', startVideoExport);
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        if (activeJob) activeJob.cancel();
      });
    }
  }

  global.ScrapbookVideoExport = { init, pickSupportedMime };
})(window);
