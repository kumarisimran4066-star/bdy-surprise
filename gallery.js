/* =====================================================================
   GALLERY MODULE — Up to 50 Polaroid & scrapbook photographs
   Multi-select upload, drag-and-drop, image optimization, editable
   captions, Prev/Next navigation, full-screen Lightbox, Slideshow mode,
   individual delete, and IndexedDB persistence.
   ===================================================================== */
(function (global) {
  'use strict';

  const MAX_PHOTOS = 50;
  const SLIDESHOW_INTERVAL_MS = 3800;
  const FRAME_CLASSES = ['', 'frame-sage', 'frame-peach', 'frame-lavender'];
  const TAPE_CLASSES = ['tape-pink', 'tape-sage', 'tape-lavender', 'tape-peach'];

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  let photos = [];
  const objectUrlMap = new Map();

  let currentIndex = -1;
  let galleryFocusIndex = 0;
  let slideshowTimer = null;
  let isSlideshowPlaying = false;

  // DOM refs
  let uploadInput, uploadBtn, dropZone, photoGrid, counterEl, capacityFill;
  let slideshowBtn, prevGalleryBtn, nextGalleryBtn, previewEmptyEl;
  let progressWrap, progressLabel, progressBar;
  let lightbox, lightboxImg, lightboxCounter, lightboxCaption;
  let lightboxPrev, lightboxNext, lightboxClose, lightboxDelete;
  let lightboxSlideToggle, lightboxSlideLabel, slideProgressWrap, slideProgressFill;

  function getPhotoUrl(photo) {
    if (!photo) return '';
    if (objectUrlMap.has(photo.id)) return objectUrlMap.get(photo.id);
    if (photo.blob instanceof Blob) {
      const url = URL.createObjectURL(photo.blob);
      objectUrlMap.set(photo.id, url);
      return url;
    }
    return photo.src || photo.dataUrl || '';
  }

  function getBundledPhotos() {
    const bundled = global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.photos;
    return Array.isArray(bundled) ? bundled.map((p) => ({ ...p })) : [];
  }

  function revokePhotoUrl(id) {
    const url = objectUrlMap.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      objectUrlMap.delete(id);
    }
  }

  function clearAllUrls() {
    objectUrlMap.forEach((url) => URL.revokeObjectURL(url));
    objectUrlMap.clear();
  }

  function updateToolbar() {
    const count = photos.length;
    if (counterEl) counterEl.textContent = `${count} / ${MAX_PHOTOS} photos`;
    if (capacityFill) capacityFill.style.width = `${Math.min(100, (count / MAX_PHOTOS) * 100)}%`;

    const hasPhotos = count > 0;
    const hasMultiple = count > 1;

    if (slideshowBtn) slideshowBtn.disabled = !hasPhotos;
    if (prevGalleryBtn) prevGalleryBtn.disabled = !hasMultiple;
    if (nextGalleryBtn) nextGalleryBtn.disabled = !hasMultiple;

    if (dropZone) {
      dropZone.classList.toggle('is-compact', hasPhotos);
      const title = dropZone.querySelector('.dropzone-title');
      if (title) {
        title.textContent =
          count >= MAX_PHOTOS
            ? 'Scrapbook album is full (50 / 50 photos) ♡'
            : hasPhotos
              ? `Add more photos (${MAX_PHOTOS - count} slots left)`
              : 'Drop your favorite snapshots here';
      }
    }

    if (previewEmptyEl) {
      previewEmptyEl.hidden = !(document.body.classList.contains('preview-mode') && !hasPhotos);
    }

    if (uploadBtn) {
      uploadBtn.disabled = count >= MAX_PHOTOS;
    }
  }

  const persistCaption = Storage.debounce(async (photoId, value) => {
    const target = photos.find((p) => p.id === photoId);
    if (!target) return;
    target.caption = value;
    try {
      await Storage.savePhoto(target);
    } catch (_) {
      Effects.showToast('Could not save caption locally.', 'error');
    }
  }, 260);

  function createPolaroidElement(photo, index, isNew = false) {
    const card = document.createElement('article');
    card.className = `polaroid-card ${photo.frameClass || ''}${isNew ? ' is-new' : ''}`;
    card.dataset.photoId = photo.id;
    card.style.setProperty('--tilt', `${photo.tilt ?? 0}deg`);

    const tape = document.createElement('span');
    tape.className = `polaroid-tape ${photo.tapeClass || 'tape-pink'}`;
    tape.style.setProperty('--tape-tilt', `${photo.tapeTilt ?? -2}deg`);
    tape.setAttribute('aria-hidden', 'true');

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'polaroid-delete-btn edit-only';
    delBtn.title = 'Delete photo';
    delBtn.setAttribute('aria-label', `Delete photo ${index + 1}`);
    delBtn.textContent = '×';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleDeletePhoto(photo.id);
    });

    const imgBtn = document.createElement('button');
    imgBtn.type = 'button';
    imgBtn.className = 'polaroid-img-btn';
    imgBtn.setAttribute('aria-label', `View photo ${index + 1} full screen`);
    imgBtn.addEventListener('click', () => {
      const latestIdx = photos.findIndex((p) => p.id === photo.id);
      if (latestIdx !== -1) openLightbox(latestIdx, false);
    });

    const img = document.createElement('img');
    img.src = getPhotoUrl(photo);
    img.alt = photo.caption || `Scrapbook photograph ${index + 1}`;
    img.loading = 'lazy';
    img.decoding = 'async';

    const zoomBadge = document.createElement('span');
    zoomBadge.className = 'polaroid-zoom-badge';
    zoomBadge.setAttribute('aria-hidden', 'true');
    zoomBadge.textContent = '⤢';

    imgBtn.appendChild(img);
    imgBtn.appendChild(zoomBadge);

    const captionInput = document.createElement('input');
    captionInput.type = 'text';
    captionInput.className = 'polaroid-caption-input';
    captionInput.value = photo.caption || '';
    captionInput.placeholder = 'Write a caption…';
    captionInput.maxLength = 140;
    captionInput.setAttribute('aria-label', `Caption for photo ${index + 1}`);
    captionInput.addEventListener('input', () => {
      img.alt = captionInput.value || `Scrapbook photograph ${index + 1}`;
      persistCaption(photo.id, captionInput.value);
    });

    const idxTag = document.createElement('span');
    idxTag.className = 'polaroid-index';
    idxTag.textContent = `#${String(index + 1).padStart(2, '0')}`;

    card.appendChild(tape);
    card.appendChild(delBtn);
    card.appendChild(imgBtn);
    card.appendChild(captionInput);
    card.appendChild(idxTag);

    return card;
  }

  function renderGrid(newIds = new Set()) {
    if (!photoGrid) return;
    photoGrid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    photos.forEach((photo, idx) => {
      fragment.appendChild(createPolaroidElement(photo, idx, newIds.has(photo.id)));
    });
    photoGrid.appendChild(fragment);
    updateToolbar();
  }

  function reindexLabels() {
    if (!photoGrid) return;
    const cards = photoGrid.querySelectorAll('.polaroid-card');
    cards.forEach((card, idx) => {
      const idxTag = card.querySelector('.polaroid-index');
      if (idxTag) idxTag.textContent = `#${String(idx + 1).padStart(2, '0')}`;
    });
  }

  async function handleFiles(fileList) {
    if (!fileList || fileList.length === 0) return;

    const imageFiles = Array.from(fileList).filter((f) => f.type && f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      Effects.showToast('Please choose valid image files (JPG, PNG, WebP).', 'error');
      return;
    }

    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      Effects.showToast('You already have 50 photos! Delete one to add another.', 'error');
      return;
    }

    const queue = imageFiles.slice(0, remaining);
    if (imageFiles.length > remaining) {
      Effects.showToast(
        `Only ${remaining} slot${remaining === 1 ? '' : 's'} left — adding the first ${remaining} photo${remaining === 1 ? '' : 's'}.`,
        'info',
        3600
      );
    }

    if (progressWrap) progressWrap.hidden = false;
    if (progressBar) progressBar.style.width = '0%';

    const addedIds = new Set();
    let failedCount = 0;

    for (let i = 0; i < queue.length; i++) {
      const file = queue[i];
      if (progressLabel) {
        progressLabel.textContent = `Optimizing & saving photo ${i + 1} of ${queue.length}…`;
      }

      try {
        const compressed = await Storage.compressImageFile(file, {
          maxDim: 1280,
          quality: 0.78
        });

        const nextOrder = photos.length > 0 ? Math.max(...photos.map((p) => p.order || 0)) + 1 : 0;
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const record = {
          id: Storage.uid('photo'),
          blob: compressed.blob,
          width: compressed.width,
          height: compressed.height,
          caption: '',
          originalName: cleanTitle.slice(0, 60),
          tilt: Number(((Math.random() - 0.5) * 5.2).toFixed(2)),
          tapeTilt: Number(((Math.random() - 0.5) * 7).toFixed(2)),
          frameClass: FRAME_CLASSES[(photos.length + i) % FRAME_CLASSES.length],
          tapeClass: TAPE_CLASSES[(photos.length + i) % TAPE_CLASSES.length],
          order: nextOrder,
          createdAt: Date.now()
        };

        await Storage.savePhoto(record);
        photos.push(record);
        addedIds.add(record.id);
      } catch (err) {
        failedCount++;
        console.error('Photo upload error:', err);
      }

      if (progressBar) {
        progressBar.style.width = `${Math.round(((i + 1) / queue.length) * 100)}%`;
      }
    }

    if (progressWrap) {
      setTimeout(() => { progressWrap.hidden = true; }, 450);
    }

    if (uploadInput) uploadInput.value = '';

    renderGrid(addedIds);

    if (addedIds.size > 0) {
      Effects.showToast(
        `Added ${addedIds.size} photo${addedIds.size === 1 ? '' : 's'} to your scrapbook!`,
        'success'
      );
    }
    if (failedCount > 0) {
      Effects.showToast(`${failedCount} file(s) could not be processed.`, 'error');
    }
  }

  async function handleDeletePhoto(photoId) {
    const idx = photos.findIndex((p) => p.id === photoId);
    if (idx === -1) return;

    const ok = await Effects.confirmAction({
      title: 'Delete this photograph?',
      message: 'This photo will be removed from your Polaroid gallery.',
      confirmText: 'Delete',
      cancelText: 'Keep it'
    });
    if (!ok) return;

    const wasLightboxOpen = lightbox && !lightbox.hidden;
    const card = photoGrid ? photoGrid.querySelector(`[data-photo-id="${photoId}"]`) : null;

    if (card && !wasLightboxOpen) {
      card.classList.add('is-removing');
      await new Promise((r) => setTimeout(r, 260));
    }

    const targetPhoto = photos[idx];
    try {
      await Storage.deletePhoto(photoId);
      if (targetPhoto && targetPhoto.isBundled) {
        const deletedIds = (await Storage.getState('deletedBundledPhotos', [])) || [];
        if (!deletedIds.includes(photoId)) {
          deletedIds.push(photoId);
          await Storage.setState('deletedBundledPhotos', deletedIds);
        }
      }
    } catch (_) {
      Effects.showToast('Failed to delete photo from storage.', 'error');
      return;
    }

    revokePhotoUrl(photoId);
    photos.splice(idx, 1);

    if (card) card.remove();
    reindexLabels();
    updateToolbar();

    if (wasLightboxOpen) {
      if (photos.length === 0) {
        closeLightbox();
      } else {
        currentIndex = Math.min(idx, photos.length - 1);
        updateLightboxContent();
      }
    }

    Effects.showToast('Photo removed from gallery.', 'info');
  }

  function highlightAndScrollGallery(direction) {
    if (photos.length === 0 || !photoGrid) return;
    galleryFocusIndex = (galleryFocusIndex + direction + photos.length) % photos.length;
    const cards = photoGrid.querySelectorAll('.polaroid-card');
    cards.forEach((c) => c.classList.remove('is-highlighted'));
    const target = cards[galleryFocusIndex];
    if (target) {
      target.classList.add('is-highlighted');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => target.classList.remove('is-highlighted'), 1200);
    }
  }

  // ---- Lightbox & Slideshow ----
  function openLightbox(index, autoPlay = false) {
    if (photos.length === 0 || !lightbox) return;
    currentIndex = Math.max(0, Math.min(index, photos.length - 1));
    lightbox.hidden = false;
    document.body.classList.add('modal-open');
    updateLightboxContent();
    if (autoPlay && photos.length > 1) {
      startSlideshow();
    } else {
      stopSlideshow();
    }
    if (lightboxClose) lightboxClose.focus();
  }

  function closeLightbox() {
    stopSlideshow();
    if (!lightbox) return;
    lightbox.hidden = true;
    document.body.classList.remove('modal-open');
    currentIndex = -1;
  }

  function updateLightboxContent() {
    const photo = photos[currentIndex];
    if (!photo || !lightboxImg) return;

    lightboxImg.style.opacity = '0.25';
    const nextUrl = getPhotoUrl(photo);
    lightboxImg.src = nextUrl;
    lightboxImg.alt = photo.caption || `Scrapbook photograph ${currentIndex + 1}`;
    requestAnimationFrame(() => {
      lightboxImg.style.opacity = '1';
    });

    if (lightboxCounter) {
      lightboxCounter.textContent = `${currentIndex + 1} / ${photos.length}`;
    }
    if (lightboxCaption) {
      lightboxCaption.value = photo.caption || '';
    }

    const disableNav = photos.length <= 1;
    if (lightboxPrev) lightboxPrev.disabled = disableNav;
    if (lightboxNext) lightboxNext.disabled = disableNav;
    if (lightboxSlideToggle) lightboxSlideToggle.disabled = disableNav;
  }

  function stepLightbox(delta) {
    if (photos.length === 0) return;
    currentIndex = (currentIndex + delta + photos.length) % photos.length;
    galleryFocusIndex = currentIndex;
    updateLightboxContent();
    if (isSlideshowPlaying) {
      restartSlideshowProgress();
      clearInterval(slideshowTimer);
      slideshowTimer = setInterval(() => stepLightbox(1), SLIDESHOW_INTERVAL_MS);
    }
  }

  function restartSlideshowProgress() {
    if (!slideProgressWrap || !slideProgressFill) return;
    slideProgressWrap.hidden = false;
    slideProgressFill.style.setProperty('--slide-ms', `${SLIDESHOW_INTERVAL_MS}ms`);
    slideProgressFill.classList.remove('is-running');
    void slideProgressFill.offsetWidth;
    slideProgressFill.classList.add('is-running');
  }

  function startSlideshow() {
    if (photos.length <= 1) return;
    isSlideshowPlaying = true;
    if (lightboxSlideToggle) {
      lightboxSlideToggle.classList.add('is-playing');
      lightboxSlideToggle.setAttribute('aria-pressed', 'true');
    }
    if (lightboxSlideLabel) lightboxSlideLabel.textContent = 'Pause Slideshow';
    restartSlideshowProgress();
    clearInterval(slideshowTimer);
    slideshowTimer = setInterval(() => stepLightbox(1), SLIDESHOW_INTERVAL_MS);
  }

  function stopSlideshow() {
    isSlideshowPlaying = false;
    clearInterval(slideshowTimer);
    slideshowTimer = null;
    if (lightboxSlideToggle) {
      lightboxSlideToggle.classList.remove('is-playing');
      lightboxSlideToggle.setAttribute('aria-pressed', 'false');
    }
    if (lightboxSlideLabel) lightboxSlideLabel.textContent = 'Play Slideshow';
    if (slideProgressWrap) slideProgressWrap.hidden = true;
    if (slideProgressFill) slideProgressFill.classList.remove('is-running');
  }

  async function init() {
    uploadInput = document.getElementById('photoUploadInput');
    uploadBtn = document.getElementById('uploadPhotosBtn');
    dropZone = document.getElementById('photoDropZone');
    photoGrid = document.getElementById('photoGrid');
    counterEl = document.getElementById('photoCounter');
    capacityFill = document.getElementById('capacityFill');
    slideshowBtn = document.getElementById('startSlideshowBtn');
    prevGalleryBtn = document.getElementById('galleryPrevBtn');
    nextGalleryBtn = document.getElementById('galleryNextBtn');
    previewEmptyEl = document.getElementById('galleryPreviewEmpty');
    progressWrap = document.getElementById('uploadProgressWrap');
    progressLabel = document.getElementById('uploadProgressLabel');
    progressBar = document.getElementById('uploadProgressBar');

    lightbox = document.getElementById('lightboxModal');
    lightboxImg = document.getElementById('lightboxImage');
    lightboxCounter = document.getElementById('lightboxCounter');
    lightboxCaption = document.getElementById('lightboxCaptionInput');
    lightboxPrev = document.getElementById('lightboxPrevBtn');
    lightboxNext = document.getElementById('lightboxNextBtn');
    lightboxClose = document.getElementById('lightboxCloseBtn');
    lightboxDelete = document.getElementById('lightboxDeleteBtn');
    lightboxSlideToggle = document.getElementById('lightboxSlideshowToggle');
    lightboxSlideLabel = document.getElementById('lightboxSlideshowLabel');
    slideProgressWrap = document.getElementById('slideshowProgressWrap');
    slideProgressFill = document.getElementById('slideshowProgressFill');

    if (!photoGrid) return;

    // Load persisted local photos without deleting them; fall back/merge with
    // bundled website assets so every GitHub Pages visitor sees all photos.
    try {
      const localPhotos = await Storage.getAllPhotos();
      const bundledPhotos = getBundledPhotos();
      if (bundledPhotos.length === 0) {
        photos = localPhotos;
      } else {
        const deletedIds = new Set((await Storage.getState('deletedBundledPhotos', [])) || []);
        const localById = new Map(localPhotos.map((p) => [p.id, p]));
        const merged = [];

        bundledPhotos.forEach((bp) => {
          if (deletedIds.has(bp.id)) return;
          if (localById.has(bp.id)) {
            merged.push({ ...bp, ...localById.get(bp.id) });
            localById.delete(bp.id);
          } else {
            merged.push({ ...bp, isBundled: true });
          }
        });

        localById.forEach((lp) => merged.push(lp));
        photos = merged.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      }
    } catch (err) {
      console.error('Failed to load saved photos:', err);
      photos = getBundledPhotos().map((bp) => ({ ...bp, isBundled: true }));
    }
    renderGrid();

    // File picker bindings
    if (uploadBtn && uploadInput) {
      uploadBtn.addEventListener('click', () => {
        if (photos.length >= MAX_PHOTOS) {
          Effects.showToast('Maximum of 50 photos reached.', 'info');
          return;
        }
        uploadInput.click();
      });

      uploadInput.addEventListener('change', (e) => handleFiles(e.target.files));
    }

    // Drag & Drop Zone
    if (dropZone && uploadInput) {
      dropZone.addEventListener('click', () => {
        if (photos.length >= MAX_PHOTOS) {
          Effects.showToast('Maximum of 50 photos reached.', 'info');
          return;
        }
        uploadInput.click();
      });
      dropZone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          uploadInput.click();
        }
      });

      ['dragenter', 'dragover'].forEach((evt) => {
        dropZone.addEventListener(evt, (e) => {
          e.preventDefault();
          dropZone.classList.add('is-dragover');
        });
      });

      ['dragleave', 'drop'].forEach((evt) => {
        dropZone.addEventListener(evt, (e) => {
          e.preventDefault();
          dropZone.classList.remove('is-dragover');
        });
      });

      dropZone.addEventListener('drop', (e) => {
        if (e.dataTransfer && e.dataTransfer.files) {
          handleFiles(e.dataTransfer.files);
        }
      });
    }

    // Toolbar Prev/Next & Slideshow buttons
    if (prevGalleryBtn) prevGalleryBtn.addEventListener('click', () => highlightAndScrollGallery(-1));
    if (nextGalleryBtn) nextGalleryBtn.addEventListener('click', () => highlightAndScrollGallery(1));
    if (slideshowBtn) {
      slideshowBtn.addEventListener('click', () => {
        if (photos.length > 0) openLightbox(0, photos.length > 1);
      });
    }

    // Lightbox events
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightboxPrev) lightboxPrev.addEventListener('click', () => stepLightbox(-1));
    if (lightboxNext) lightboxNext.addEventListener('click', () => stepLightbox(1));
    if (lightboxDelete) {
      lightboxDelete.addEventListener('click', () => {
        const photo = photos[currentIndex];
        if (photo) handleDeletePhoto(photo.id);
      });
    }
    if (lightboxSlideToggle) {
      lightboxSlideToggle.addEventListener('click', () => {
        if (isSlideshowPlaying) stopSlideshow();
        else startSlideshow();
      });
    }
    if (lightboxCaption) {
      lightboxCaption.addEventListener('input', () => {
        const photo = photos[currentIndex];
        if (!photo) return;
        const val = lightboxCaption.value;
        persistCaption(photo.id, val);
        const cardInput = photoGrid.querySelector(
          `[data-photo-id="${photo.id}"] .polaroid-caption-input`
        );
        if (cardInput) cardInput.value = val;
      });
    }
    if (lightbox) {
      lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) closeLightbox();
      });
    }

    // Keyboard navigation when lightbox is open
    document.addEventListener('keydown', (e) => {
      if (!lightbox || lightbox.hidden) return;
      if (document.activeElement === lightboxCaption) {
        if (e.key === 'Escape') lightboxCaption.blur();
        return;
      }
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') stepLightbox(-1);
      else if (e.key === 'ArrowRight') stepLightbox(1);
    });
  }

  function reset() {
    closeLightbox();
    clearAllUrls();
    photos = getBundledPhotos().map((bp) => ({ ...bp, isBundled: true }));
    galleryFocusIndex = 0;
    renderGrid();
  }

  function syncPreviewState() {
    updateToolbar();
  }

  global.ScrapbookGallery = {
    init,
    reset,
    syncPreviewState,
    getCount: () => photos.length
  };
})(window);
