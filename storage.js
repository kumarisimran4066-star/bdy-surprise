/* =====================================================================
   STORAGE MODULE — IndexedDB persistence + Image Compression Helper
   Stores up to 50 optimized photos, memories, custom audio, notes,
   letter edits, and UI state locally inside the browser.
   ===================================================================== */
(function (global) {
  'use strict';

  const DB_NAME = 'BirthdayScrapbookDB';
  const DB_VERSION = 1;

  const STORES = {
    PHOTOS: 'photos',
    MEMORIES: 'memories',
    AUDIO: 'audio',
    STATE: 'state'
  };

  let dbInstance = null;

  function openDatabase() {
    if (dbInstance) return Promise.resolve(dbInstance);

    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        reject(new Error('IndexedDB is not supported in this browser.'));
        return;
      }

      let settled = false;
      const finishResolve = (db) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        resolve(db);
      };
      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        reject(err);
      };

      const timeoutId = setTimeout(() => {
        finishReject(new Error('IndexedDB open timed out.'));
      }, 4000);

      let request;
      try {
        request = global.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        finishReject(err);
        return;
      }

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains(STORES.PHOTOS)) {
          const photoStore = db.createObjectStore(STORES.PHOTOS, { keyPath: 'id' });
          photoStore.createIndex('order', 'order', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.MEMORIES)) {
          const memStore = db.createObjectStore(STORES.MEMORIES, { keyPath: 'id' });
          memStore.createIndex('order', 'order', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.AUDIO)) {
          db.createObjectStore(STORES.AUDIO, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(STORES.STATE)) {
          db.createObjectStore(STORES.STATE, { keyPath: 'key' });
        }
      };

      request.onsuccess = (event) => {
        dbInstance = event.target.result;
        dbInstance.onversionchange = () => {
          dbInstance.close();
          dbInstance = null;
        };
        finishResolve(dbInstance);
      };

      request.onerror = () => {
        finishReject(request.error || new Error('Failed to open IndexedDB.'));
      };

      request.onblocked = () => {
        finishReject(new Error('IndexedDB open was blocked by another tab.'));
      };
    });
  }

  function runTransaction(storeName, mode, operation) {
    return openDatabase().then((db) => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;

        try {
          const req = operation(store);
          if (req && typeof req.onsuccess !== 'undefined') {
            req.onsuccess = () => { result = req.result; };
            req.onerror = () => reject(req.error);
          }
        } catch (err) {
          reject(err);
          return;
        }

        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted.'));
      });
    });
  }

  function uid(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  /**
   * Compress & resize large images efficiently on canvas before persisting.
   * Keeps crisp quality for full-screen viewing while allowing 50 photos comfortably.
   */
  function compressImageFile(file, options = {}) {
    const maxDim = options.maxDim || 1400;
    const quality = options.quality || 0.8;

    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Selected file is not an image.'));
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }

        // White cream backing prevents transparent PNGs from turning black in JPEG
        ctx.fillStyle = '#fffdf9';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const targetType = 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve({ blob, width: canvas.width, height: canvas.height });
            } else {
              // Fallback for very old browsers
              reject(new Error('Could not encode compressed image.'));
            }
          },
          targetType,
          quality
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error(`Unable to read image: ${file.name}`));
      };

      img.src = objectUrl;
    });
  }

  // ---- High-level API ----
  const Storage = {
    STORES,
    uid,
    debounce,
    compressImageFile,

    // Photos
    async getAllPhotos() {
      const items = await runTransaction(STORES.PHOTOS, 'readonly', (s) => s.getAll());
      return (items || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    },

    savePhoto(photoRecord) {
      return runTransaction(STORES.PHOTOS, 'readwrite', (s) => s.put(photoRecord));
    },

    deletePhoto(id) {
      return runTransaction(STORES.PHOTOS, 'readwrite', (s) => s.delete(id));
    },

    // Memories
    async getAllMemories() {
      const items = await runTransaction(STORES.MEMORIES, 'readonly', (s) => s.getAll());
      return (items || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    },

    saveMemory(memoryRecord) {
      return runTransaction(STORES.MEMORIES, 'readwrite', (s) => s.put(memoryRecord));
    },

    deleteMemory(id) {
      return runTransaction(STORES.MEMORIES, 'readwrite', (s) => s.delete(id));
    },

    // Custom Background Audio
    async getAudio() {
      return runTransaction(STORES.AUDIO, 'readonly', (s) => s.get('custom_track'));
    },

    saveAudio(audioRecord) {
      return runTransaction(STORES.AUDIO, 'readwrite', (s) =>
        s.put({ id: 'custom_track', ...audioRecord })
      );
    },

    deleteAudio() {
      return runTransaction(STORES.AUDIO, 'readwrite', (s) => s.delete('custom_track'));
    },

    // Key-value state
    async getState(key, fallback = null) {
      const record = await runTransaction(STORES.STATE, 'readonly', (s) => s.get(key));
      return record ? record.value : fallback;
    },

    setState(key, value) {
      return runTransaction(STORES.STATE, 'readwrite', (s) => s.put({ key, value }));
    },

    // Clear all local scrapbook data
    async clearAll() {
      const db = await openDatabase();
      const storeNames = Object.values(STORES);
      await Promise.all(
        storeNames.map(
          (name) =>
            new Promise((resolve, reject) => {
              const tx = db.transaction(name, 'readwrite');
              tx.objectStore(name).clear();
              tx.oncomplete = () => resolve();
              tx.onerror = () => reject(tx.error);
            })
        )
      );
    }
  };

  global.ScrapbookStorage = Storage;
})(window);
