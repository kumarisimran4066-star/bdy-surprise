#!/usr/bin/env node
/* =====================================================================
   IMPORT BACKUP → STATIC WEBSITE ASSETS (for GitHub Pages)
   Usage: node tools/import-backup.js [path/to/scrapbook-backup.json]

   1. Keeps an untouched timestamped copy inside ./backups/
   2. Extracts all photos into ./assets/photos/ (preserving exact order)
   3. Extracts Memory Lane photos into ./assets/memories/
   4. Extracts the birthday song into ./assets/audio/
   5. Generates ./js/bundled-data.js so EVERY visitor sees the exact
      same photos, captions, memories, notes, letter, and song.
   ===================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const INPUT_FILE = path.resolve(process.argv[2] || path.join(ROOT, 'scrapbook-backup.json'));

function extFromMime(mime, fallback) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('wav')) return 'wav';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
  if (m.includes('flac')) return 'flac';
  if (m.includes('webm')) return 'webm';
  return fallback;
}

function decodeDataUrl(dataUrl) {
  const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/s.exec(dataUrl || '');
  if (!match) return null;
  const mime = match[1] || '';
  const buffer = Buffer.from(match[2], 'base64');
  return { mime, buffer };
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeSlug(str, fallback) {
  const s = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return s || fallback;
}

function main() {
  if (!fs.existsSync(INPUT_FILE)) {
    console.error(`Backup file not found: ${INPUT_FILE}`);
    console.error('First open backup-tool.html in the browser where your photos are saved,');
    console.error('download scrapbook-backup.json into this folder, then run:');
    console.error('  node tools/import-backup.js');
    process.exit(1);
  }

  const raw = fs.readFileSync(INPUT_FILE, 'utf8');
  const data = JSON.parse(raw);

  // 1. Preserve an untouched timestamped copy inside ./backups/
  const backupDir = path.join(ROOT, 'backups');
  ensureDir(backupDir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupCopy = path.join(backupDir, `scrapbook-backup-${stamp}.json`);
  fs.writeFileSync(backupCopy, raw, 'utf8');
  console.log(`Saved untouched backup copy: backups/${path.basename(backupCopy)}`);

  const photosDir = path.join(ROOT, 'assets', 'photos');
  const memoriesDir = path.join(ROOT, 'assets', 'memories');
  const audioDir = path.join(ROOT, 'assets', 'audio');
  ensureDir(photosDir);
  ensureDir(memoriesDir);
  ensureDir(audioDir);

  // 2. Extract Gallery Photos (preserving exact order & metadata)
  const inPhotos = Array.isArray(data.photos)
    ? [...data.photos].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : [];

  const outPhotos = [];
  inPhotos.forEach((p, idx) => {
    let relSrc = p.src || '';
    if (p.dataUrl) {
      const decoded = decodeDataUrl(p.dataUrl);
      if (decoded) {
        const ext = extFromMime(decoded.mime || p.mimeType, 'jpg');
        const filename = `photo_${String(idx + 1).padStart(2, '0')}.${ext}`;
        fs.writeFileSync(path.join(photosDir, filename), decoded.buffer);
        relSrc = `assets/photos/${filename}`;
      }
    }
    if (!relSrc) return;
    outPhotos.push({
      id: p.id || `bundled_photo_${idx + 1}`,
      src: relSrc,
      caption: p.caption || '',
      originalName: p.originalName || '',
      width: p.width || null,
      height: p.height || null,
      tilt: typeof p.tilt === 'number' ? p.tilt : 0,
      tapeTilt: typeof p.tapeTilt === 'number' ? p.tapeTilt : 0,
      frameClass: p.frameClass || '',
      tapeClass: p.tapeClass || 'tape-pink',
      order: p.order ?? idx,
      createdAt: p.createdAt || Date.now()
    });
  });
  console.log(`Extracted ${outPhotos.length} gallery photos into assets/photos/`);

  // 3. Extract Memory Lane Cards & Photos
  const inMemories = Array.isArray(data.memories)
    ? [...data.memories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : [];

  const outMemories = [];
  inMemories.forEach((m, idx) => {
    let relSrc = m.src || null;
    if (m.dataUrl) {
      const decoded = decodeDataUrl(m.dataUrl);
      if (decoded) {
        const ext = extFromMime(decoded.mime || m.mimeType, 'jpg');
        const filename = `memory_${String(idx + 1).padStart(2, '0')}.${ext}`;
        fs.writeFileSync(path.join(memoriesDir, filename), decoded.buffer);
        relSrc = `assets/memories/${filename}`;
      }
    }
    outMemories.push({
      id: m.id || `bundled_mem_${idx + 1}`,
      title: m.title || '',
      date: m.date || '',
      description: m.description || '',
      src: relSrc,
      order: m.order ?? idx,
      createdAt: m.createdAt || Date.now()
    });
  });
  console.log(`Prepared ${outMemories.length} Memory Lane cards (photos in assets/memories/)`);

  // 4. Extract Birthday Song
  let outAudio = null;
  if (data.audio && data.audio.dataUrl) {
    const decoded = decodeDataUrl(data.audio.dataUrl);
    if (decoded) {
      const ext = extFromMime(decoded.mime || data.audio.mimeType, 'mp3');
      const base = safeSlug(data.audio.title, 'birthday_song');
      const filename = `${base}.${ext}`;
      fs.writeFileSync(path.join(audioDir, filename), decoded.buffer);
      outAudio = {
        src: `assets/audio/${filename}`,
        title: data.audio.title || 'Birthday Song'
      };
      console.log(`Extracted birthday song into assets/audio/${filename}`);
    }
  } else if (data.audio && data.audio.src) {
    outAudio = {
      src: data.audio.src,
      title: data.audio.title || 'Birthday Song'
    };
  }

  // 5. Write js/bundled-data.js
  const manifest = {
    profile: data.profile || null,
    photos: outPhotos,
    audio: outAudio,
    memories: outMemories,
    notes: Array.isArray(data.notes) ? data.notes : null,
    letter: data.letter || null
  };

  const outJs =
    `/* =====================================================================\n` +
    `   BUNDLED WEBSITE ASSETS MANIFEST (for GitHub Pages & all visitors)\n` +
    `   Generated automatically on ${new Date().toISOString()}\n` +
    `   Existing browser-stored IndexedDB data is NEVER deleted.\n` +
    `   ===================================================================== */\n` +
    `window.SCRAPBOOK_BUNDLED = ${JSON.stringify(manifest, null, 2)};\n`;

  fs.writeFileSync(path.join(ROOT, 'bundled-data.js'), outJs, 'utf8');

  // Ensure index.html loads ./bundled-data.js before ./effects.js
  const indexPath = path.join(ROOT, 'index.html');
  if (fs.existsSync(indexPath)) {
    const html = fs.readFileSync(indexPath, 'utf8');
    if (!html.includes('./bundled-data.js')) {
      const updated = html.replace(
        '<script src="./effects.js"></script>',
        '<script src="./bundled-data.js"></script>\n  <script src="./effects.js"></script>'
      );
      if (updated !== html) fs.writeFileSync(indexPath, updated, 'utf8');
    }
  }

  console.log('Updated ./bundled-data.js successfully!');
  console.log('\nReady for GitHub Pages! Commit and push assets/, bundled-data.js, and your site files.');
}

main();
