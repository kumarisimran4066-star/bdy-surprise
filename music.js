/* =====================================================================
   MUSIC MODULE — Custom background music player (NO forced song!)
   Supports MP3, WAV, OGG, M4A, AAC, FLAC, WebM.
   Play/Pause, progress scrub bar, volume, mute/unmute, song title,
   change song, and IndexedDB persistence. Never autoplays.
   ===================================================================== */
(function (global) {
  'use strict';

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  let audioEl, uploadInput, fabBtn, fabLabel, vinylDisc;
  let drawer, minimizeBtn, titleEl, helperEl;
  let playPauseBtn, playIcon, pauseIcon;
  let progressBar, currentTimeEl, durationEl;
  let muteBtn, volOnIcon, volOffIcon, volumeSlider;
  let uploadBtn, uploadBtnLabel;

  let currentTrackUrl = null;
  let hasTrack = false;
  let lastVolume = 0.75;
  let isSeeking = false;

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function cleanSongTitle(filename) {
    return (filename || 'Custom Song')
      .replace(/\.[^/.]+$/, '')
      .replace(/[_]+/g, ' ')
      .trim();
  }

  function setDrawerOpen(open) {
    if (!drawer || !fabBtn) return;
    drawer.hidden = !open;
    fabBtn.hidden = open;
    fabBtn.setAttribute('aria-expanded', String(open));
  }

  function updatePlayUI(playing) {
    if (playIcon) playIcon.hidden = playing;
    if (pauseIcon) pauseIcon.hidden = !playing;
    if (vinylDisc) vinylDisc.classList.toggle('is-spinning', playing);
    if (playPauseBtn) playPauseBtn.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
  }

  function updateMuteUI() {
    const muted = audioEl.muted || audioEl.volume === 0;
    if (volOnIcon) volOnIcon.hidden = muted;
    if (volOffIcon) volOffIcon.hidden = !muted;
    if (muteBtn) muteBtn.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
  }

  function revokeTrackUrl() {
    if (currentTrackUrl) {
      URL.revokeObjectURL(currentTrackUrl);
      currentTrackUrl = null;
    }
  }

  function loadTrackUrl(url, title, isBundled = false) {
    // Stop and clean up previous track cleanly
    audioEl.pause();
    updatePlayUI(false);
    revokeTrackUrl();

    audioEl.src = url;
    audioEl.loop = true;
    audioEl.load();

    hasTrack = true;
    const prettyTitle = title || 'Your Selected Song';
    if (titleEl) titleEl.textContent = prettyTitle;
    if (fabLabel) fabLabel.textContent = prettyTitle;
    if (uploadBtnLabel) uploadBtnLabel.textContent = 'Change Song';
    if (helperEl) {
      helperEl.textContent = isBundled
        ? 'Tap play anytime or choose a different song from your device ♪'
        : 'Saved in your browser. Tap play whenever you are ready ♪';
    }
    if (playPauseBtn) playPauseBtn.disabled = false;
    if (progressBar) {
      progressBar.disabled = false;
      progressBar.value = 0;
    }
    if (currentTimeEl) currentTimeEl.textContent = '0:00';
    if (durationEl) durationEl.textContent = '0:00';
  }

  function loadTrackBlob(blob, title) {
    const objectUrl = URL.createObjectURL(blob);
    loadTrackUrl(objectUrl, title, false);
    currentTrackUrl = objectUrl;
  }

  async function handleFileSelect(file) {
    if (!file) return;
    const isAudio =
      (file.type && file.type.startsWith('audio/')) ||
      /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name);

    if (!isAudio) {
      Effects.showToast('Please select a valid audio file (MP3, WAV, OGG, M4A).', 'error');
      return;
    }

    const title = cleanSongTitle(file.name);
    loadTrackBlob(file, title);

    try {
      await Storage.saveAudio({
        blob: file,
        title,
        mimeType: file.type || 'audio/mpeg',
        updatedAt: Date.now()
      });
      Effects.showToast(`Loaded "${title}" — press play to listen!`, 'success');
    } catch (err) {
      console.error('Audio persist failed:', err);
      Effects.showToast(`"${title}" is ready to play for this session.`, 'info');
    }

    if (uploadInput) uploadInput.value = '';
  }

  async function togglePlayPause() {
    if (!hasTrack) {
      if (uploadInput) uploadInput.click();
      return;
    }

    if (audioEl.paused) {
      try {
        await audioEl.play();
        updatePlayUI(true);
      } catch (err) {
        console.error('Playback error:', err);
        Effects.showToast('Could not play this audio file format.', 'error');
      }
    } else {
      audioEl.pause();
      updatePlayUI(false);
    }
  }

  async function init() {
    audioEl = document.getElementById('bgAudio');
    uploadInput = document.getElementById('musicUploadInput');
    fabBtn = document.getElementById('musicToggleFab');
    fabLabel = document.getElementById('musicFabLabel');
    vinylDisc = document.getElementById('vinylDisc');
    drawer = document.getElementById('musicDrawer');
    minimizeBtn = document.getElementById('musicMinimizeBtn');
    titleEl = document.getElementById('musicTitle');
    helperEl = document.getElementById('musicHelperText');
    playPauseBtn = document.getElementById('musicPlayPauseBtn');
    playIcon = document.getElementById('playIcon');
    pauseIcon = document.getElementById('pauseIcon');
    progressBar = document.getElementById('musicProgressBar');
    currentTimeEl = document.getElementById('musicCurrentTime');
    durationEl = document.getElementById('musicDuration');
    muteBtn = document.getElementById('musicMuteBtn');
    volOnIcon = document.getElementById('volOnIcon');
    volOffIcon = document.getElementById('volOffIcon');
    volumeSlider = document.getElementById('musicVolumeSlider');
    uploadBtn = document.getElementById('musicUploadBtn');
    uploadBtnLabel = document.getElementById('musicUploadBtnLabel');

    if (!audioEl || !fabBtn || !drawer) return;

    // Restore saved volume (never autoplay!)
    try {
      const savedVol = await Storage.getState('musicVolume', 0.75);
      lastVolume = Number.isFinite(savedVol) ? Math.max(0, Math.min(1, savedVol)) : 0.75;
      audioEl.volume = lastVolume;
      if (volumeSlider) volumeSlider.value = String(lastVolume);
    } catch (_) {
      audioEl.volume = 0.75;
    }
    updateMuteUI();

    // Restore persisted custom song without autoplaying; fall back to bundled song asset for visitors
    let loadedLocal = false;
    try {
      const savedTrack = await Storage.getAudio();
      if (savedTrack && savedTrack.blob instanceof Blob) {
        loadTrackBlob(savedTrack.blob, savedTrack.title);
        loadedLocal = true;
      }
    } catch (_) {}

    if (!loadedLocal && global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.audio && global.SCRAPBOOK_BUNDLED.audio.src) {
      loadTrackUrl(global.SCRAPBOOK_BUNDLED.audio.src, global.SCRAPBOOK_BUNDLED.audio.title, true);
    }

    // Drawer open / minimize
    fabBtn.addEventListener('click', () => setDrawerOpen(true));
    if (minimizeBtn) minimizeBtn.addEventListener('click', () => setDrawerOpen(false));

    // Upload / change song
    if (uploadBtn && uploadInput) {
      uploadBtn.addEventListener('click', () => uploadInput.click());
      uploadInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          handleFileSelect(e.target.files[0]);
        }
      });
    }

    // Play / Pause
    if (playPauseBtn) playPauseBtn.addEventListener('click', togglePlayPause);

    // Volume & Mute
    if (volumeSlider) {
      volumeSlider.addEventListener('input', () => {
        const val = parseFloat(volumeSlider.value);
        audioEl.volume = val;
        if (val > 0) {
          audioEl.muted = false;
          lastVolume = val;
        }
        updateMuteUI();
        Storage.setState('musicVolume', val).catch(() => {});
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        if (audioEl.muted || audioEl.volume === 0) {
          audioEl.muted = false;
          const restore = lastVolume > 0 ? lastVolume : 0.75;
          audioEl.volume = restore;
          if (volumeSlider) volumeSlider.value = String(restore);
        } else {
          lastVolume = audioEl.volume;
          audioEl.muted = true;
          if (volumeSlider) volumeSlider.value = '0';
        }
        updateMuteUI();
      });
    }

    // Progress bar & time sync
    audioEl.addEventListener('loadedmetadata', () => {
      if (durationEl) durationEl.textContent = formatTime(audioEl.duration);
    });

    audioEl.addEventListener('timeupdate', () => {
      if (isSeeking || !Number.isFinite(audioEl.duration) || audioEl.duration <= 0) return;
      if (progressBar) {
        progressBar.value = String((audioEl.currentTime / audioEl.duration) * 100);
      }
      if (currentTimeEl) currentTimeEl.textContent = formatTime(audioEl.currentTime);
    });

    audioEl.addEventListener('play', () => updatePlayUI(true));
    audioEl.addEventListener('pause', () => updatePlayUI(false));
    audioEl.addEventListener('ended', () => updatePlayUI(false));

    if (progressBar) {
      progressBar.addEventListener('input', () => {
        isSeeking = true;
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          const previewSec = (parseFloat(progressBar.value) / 100) * audioEl.duration;
          if (currentTimeEl) currentTimeEl.textContent = formatTime(previewSec);
        }
      });

      progressBar.addEventListener('change', () => {
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          audioEl.currentTime = (parseFloat(progressBar.value) / 100) * audioEl.duration;
        }
        isSeeking = false;
      });
    }
  }

  function reset() {
    if (!audioEl) return;
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
    revokeTrackUrl();
    hasTrack = false;
    updatePlayUI(false);
    if (global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.audio && global.SCRAPBOOK_BUNDLED.audio.src) {
      loadTrackUrl(global.SCRAPBOOK_BUNDLED.audio.src, global.SCRAPBOOK_BUNDLED.audio.title, true);
      return;
    }
    if (titleEl) titleEl.textContent = 'No song selected yet';
    if (fabLabel) fabLabel.textContent = 'Add Your Song';
    if (uploadBtnLabel) uploadBtnLabel.textContent = 'Choose Song';
    if (helperEl) helperEl.textContent = 'Select any MP3, WAV, OGG, or M4A file from your device. Never autoplays without your tap.';
    if (playPauseBtn) playPauseBtn.disabled = true;
    if (progressBar) {
      progressBar.disabled = true;
      progressBar.value = 0;
    }
    if (currentTimeEl) currentTimeEl.textContent = '0:00';
    if (durationEl) durationEl.textContent = '0:00';
  }

  function playFromStart() {
    if (!audioEl || !hasTrack) return;

    try {
      audioEl.currentTime = 0;
    } catch (_) {}

    const playPromise = audioEl.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => updatePlayUI(true))
        .catch((err) => {
          console.error('Playback error:', err);
          updatePlayUI(false);
        });
    } else {
      updatePlayUI(!audioEl.paused);
    }
  }

  global.ScrapbookMusic = { init, reset, playFromStart };
})(window);
