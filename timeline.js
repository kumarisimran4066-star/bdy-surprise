/* =====================================================================
   TIMELINE MODULE — "Our Memory Lane"
   Add, edit, delete scrapbook memories with optional dates and optional
   compressed photographs persisted in IndexedDB.
   ===================================================================== */
(function (global) {
  'use strict';

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  const DEFAULT_MEMORIES = [
    {
      id: 'mem_1',
      title: 'The Day We Actually Became Best Friends',
      date: 'Our First Chapter',
      description: 'What started as a simple conversation somehow turned into hours of laughing, oversharing, and realizing we had just met our person.',
      order: 0,
      blob: null
    },
    {
      id: 'mem_2',
      title: 'Endless Talks & Cozy Drinks',
      date: 'A Rainy Afternoon',
      description: 'We sat in the corner pretending to be productive, solved half of life’s mysteries, and left with hearts way fuller than when we walked in.',
      order: 1,
      blob: null
    },
    {
      id: 'mem_3',
      title: 'The Uncontrollable Laughter Incident',
      date: 'Forever Funny',
      description: 'Still cannot explain why it was so funny to anyone else — and honestly, that makes it even more ours. Add our favorite photo right here!',
      order: 2,
      blob: null
    },
    {
      id: 'mem_4',
      title: 'Right Here, Celebrating You',
      date: 'Today • Your Birthday',
      description: 'Another year of adventures behind us and a hundred more waiting ahead. Thank you for walking through every season right beside me.',
      order: 3,
      blob: null
    }
  ];

  let memories = [];
  const urlMap = new Map();

  let tempBlob = null;
  let tempRemovePhoto = false;

  // DOM refs
  let timelineEl, addBtn, modal, modalTitle, form;
  let editIdInput, titleInput, dateInput, descInput;
  let photoInput, pickPhotoBtn, clearPhotoBtn, previewWrap, previewImg;

  function getMemoryUrl(mem) {
    if (!mem) return '';
    if (urlMap.has(mem.id)) return urlMap.get(mem.id);
    if (mem.blob instanceof Blob) {
      const url = URL.createObjectURL(mem.blob);
      urlMap.set(mem.id, url);
      return url;
    }
    return mem.src || '';
  }

  function getInitialMemories() {
    const bundled = global.SCRAPBOOK_BUNDLED && global.SCRAPBOOK_BUNDLED.memories;
    if (Array.isArray(bundled) && bundled.length > 0) {
      return bundled.map((m) => ({ ...m }));
    }
    return DEFAULT_MEMORIES.map((m) => ({ ...m }));
  }

  function revokeUrl(id) {
    const u = urlMap.get(id);
    if (u) {
      URL.revokeObjectURL(u);
      urlMap.delete(id);
    }
  }

  function clearTempPreview() {
    if (previewImg && previewImg.dataset.tempUrl) {
      URL.revokeObjectURL(previewImg.dataset.tempUrl);
      delete previewImg.dataset.tempUrl;
    }
  }

  function showPreview(src, isTemp = false) {
    if (!previewWrap || !previewImg || !clearPhotoBtn) return;
    clearTempPreview();
    if (src) {
      previewImg.src = src;
      if (isTemp) previewImg.dataset.tempUrl = src;
      previewWrap.hidden = false;
      clearPhotoBtn.hidden = false;
    } else {
      previewImg.src = '';
      previewWrap.hidden = true;
      clearPhotoBtn.hidden = true;
    }
  }

  function createMemoryElement(mem, index) {
    const item = document.createElement('article');
    item.className = 'memory-item reveal-on-scroll';
    item.dataset.memoryId = mem.id;

    const node = document.createElement('span');
    node.className = 'memory-node';
    node.setAttribute('aria-hidden', 'true');

    const card = document.createElement('div');
    card.className = 'memory-card';

    const tape = document.createElement('span');
    const tapeClasses = ['washi-pink', 'washi-lavender', 'washi-sage', 'washi-peach'];
    tape.className = `washi-tape ${tapeClasses[index % tapeClasses.length]} ${index % 2 === 0 ? 'washi-top-left' : 'washi-top-right'}`;
    tape.setAttribute('aria-hidden', 'true');
    card.appendChild(tape);

    if (mem.date) {
      const dateBadge = document.createElement('span');
      dateBadge.className = 'memory-date-badge';
      dateBadge.textContent = mem.date;
      card.appendChild(dateBadge);
    }

    const title = document.createElement('h3');
    title.className = 'memory-title';
    title.textContent = mem.title;
    card.appendChild(title);

    const imgUrl = getMemoryUrl(mem);
    if (imgUrl) {
      const frame = document.createElement('div');
      frame.className = 'memory-photo-frame';
      const img = document.createElement('img');
      img.src = imgUrl;
      img.alt = mem.title;
      img.loading = 'lazy';
      frame.appendChild(img);
      card.appendChild(frame);
    }

    const desc = document.createElement('p');
    desc.className = 'memory-desc';
    desc.textContent = mem.description;
    card.appendChild(desc);

    const actions = document.createElement('div');
    actions.className = 'memory-card-actions edit-only';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-secondary btn-xs';
    editBtn.textContent = 'Edit Memory';
    editBtn.addEventListener('click', () => openModal(mem));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-ghost btn-xs';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => handleDelete(mem.id));

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);

    item.appendChild(node);
    item.appendChild(card);

    return item;
  }

  function renderTimeline() {
    if (!timelineEl) return;
    timelineEl.innerHTML = '';

    if (memories.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'memory-empty';
      empty.textContent = 'Our timeline is waiting for its first chapter — click "Add a Memory" to start!';
      timelineEl.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    memories.forEach((mem, idx) => {
      fragment.appendChild(createMemoryElement(mem, idx));
    });
    timelineEl.appendChild(fragment);
    Effects.observeReveals(timelineEl);
  }

  function openModal(memory = null) {
    if (!modal || !form) return;
    tempBlob = null;
    tempRemovePhoto = false;
    photoInput.value = '';
    clearTempPreview();

    if (memory) {
      modalTitle.textContent = 'Edit Memory';
      editIdInput.value = memory.id;
      titleInput.value = memory.title || '';
      dateInput.value = memory.date || '';
      descInput.value = memory.description || '';
      const existingUrl = getMemoryUrl(memory);
      showPreview(existingUrl, false);
    } else {
      modalTitle.textContent = 'Add a Memory';
      editIdInput.value = '';
      form.reset();
      showPreview('', false);
    }

    modal.hidden = false;
    document.body.classList.add('modal-open');
    titleInput.focus();
  }

  function closeModal() {
    clearTempPreview();
    tempBlob = null;
    tempRemovePhoto = false;
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  async function handlePhotoSelected(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      Effects.showToast('Please select a valid image file.', 'error');
      return;
    }
    try {
      const compressed = await Storage.compressImageFile(file, { maxDim: 1100, quality: 0.8 });
      tempBlob = compressed.blob;
      tempRemovePhoto = false;
      const previewUrl = URL.createObjectURL(compressed.blob);
      showPreview(previewUrl, true);
    } catch (_) {
      Effects.showToast('Could not read the selected photograph.', 'error');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    const title = titleInput.value.trim();
    const date = dateInput.value.trim();
    const description = descInput.value.trim();
    if (!title || !description) return;

    const editId = editIdInput.value;

    if (editId) {
      const target = memories.find((m) => m.id === editId);
      if (!target) return;

      target.title = title;
      target.date = date;
      target.description = description;

      if (tempBlob) {
        revokeUrl(target.id);
        target.blob = tempBlob;
      } else if (tempRemovePhoto) {
        revokeUrl(target.id);
        target.blob = null;
      }

      try {
        await Storage.saveMemory(target);
        Effects.showToast('Memory updated ♡', 'success');
      } catch (_) {
        Effects.showToast('Could not save changes locally.', 'error');
        return;
      }
    } else {
      const nextOrder = memories.length > 0 ? Math.max(...memories.map((m) => m.order || 0)) + 1 : 0;
      const record = {
        id: Storage.uid('mem'),
        title,
        date,
        description,
        blob: tempBlob || null,
        order: nextOrder,
        createdAt: Date.now()
      };

      try {
        await Storage.saveMemory(record);
        memories.push(record);
        Effects.showToast('Added a new memory to the timeline ✨', 'success');
      } catch (_) {
        Effects.showToast('Could not save memory locally.', 'error');
        return;
      }
    }

    closeModal();
    renderTimeline();
  }

  async function handleDelete(memoryId) {
    const ok = await Effects.confirmAction({
      title: 'Delete this memory?',
      message: 'This timeline card will be removed from Memory Lane.',
      confirmText: 'Delete',
      cancelText: 'Keep it'
    });
    if (!ok) return;

    try {
      await Storage.deleteMemory(memoryId);
    } catch (_) {
      Effects.showToast('Could not delete memory.', 'error');
      return;
    }

    revokeUrl(memoryId);
    memories = memories.filter((m) => m.id !== memoryId);
    renderTimeline();
    Effects.showToast('Memory removed.', 'info');
  }

  async function init() {
    timelineEl = document.getElementById('memoryTimeline');
    addBtn = document.getElementById('addMemoryBtn');
    modal = document.getElementById('memoryModal');
    modalTitle = document.getElementById('memoryModalTitle');
    form = document.getElementById('memoryForm');
    editIdInput = document.getElementById('memoryEditId');
    titleInput = document.getElementById('memoryTitleInput');
    dateInput = document.getElementById('memoryDateInput');
    descInput = document.getElementById('memoryDescInput');
    photoInput = document.getElementById('memoryPhotoInput');
    pickPhotoBtn = document.getElementById('memoryPickPhotoBtn');
    clearPhotoBtn = document.getElementById('memoryClearPhotoBtn');
    previewWrap = document.getElementById('memoryPhotoPreviewWrap');
    previewImg = document.getElementById('memoryPhotoPreview');

    if (!timelineEl) return;

    try {
      const saved = await Storage.getAllMemories();
      const seeded = await Storage.getState('memoriesSeeded', false);
      if (saved.length === 0 && !seeded) {
        memories = getInitialMemories();
        for (const mem of memories) {
          await Storage.saveMemory(mem);
        }
        await Storage.setState('memoriesSeeded', true);
      } else {
        memories = saved;
      }
    } catch (_) {
      memories = getInitialMemories();
    }

    renderTimeline();

    if (addBtn) addBtn.addEventListener('click', () => openModal(null));
    if (form) form.addEventListener('submit', handleSave);
    if (pickPhotoBtn && photoInput) {
      pickPhotoBtn.addEventListener('click', () => photoInput.click());
      photoInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          handlePhotoSelected(e.target.files[0]);
        }
      });
    }
    if (clearPhotoBtn) {
      clearPhotoBtn.addEventListener('click', () => {
        tempBlob = null;
        tempRemovePhoto = true;
        photoInput.value = '';
        showPreview('', false);
      });
    }

    if (modal) {
      modal.querySelectorAll('[data-close-modal="memoryModal"]').forEach((btn) => {
        btn.addEventListener('click', closeModal);
      });
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.hidden) closeModal();
      });
    }
  }

  async function reset() {
    urlMap.forEach((u) => URL.revokeObjectURL(u));
    urlMap.clear();
    memories = getInitialMemories();
    try {
      for (const mem of memories) {
        await Storage.saveMemory(mem);
      }
      await Storage.setState('memoriesSeeded', true);
    } catch (_) {}
    renderTimeline();
  }

  global.ScrapbookTimeline = { init, reset };
})(window);
