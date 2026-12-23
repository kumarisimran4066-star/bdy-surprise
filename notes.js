/* =====================================================================
   NOTES MODULE — "My Little Notes" pastel sticky note board
   Ships with 8 editable friendship messages, inline autosave, add modal
   with pastel color selection, organic tilt angles, and deletion.
   ===================================================================== */
(function (global) {
  'use strict';

  const Storage = global.ScrapbookStorage;
  const Effects = global.ScrapbookEffects;

  const DEFAULT_NOTES = [
    {
      id: 'note_1',
      text: 'Thank you for turning ordinary coffee runs and random errands into my favorite memories of the whole year.',
      color: 'pink',
      tilt: -2.2
    },
    {
      id: 'note_2',
      text: 'You have the rarest gift: making everyone around you feel heard, safe, and completely themselves.',
      color: 'cream',
      tilt: 1.8
    },
    {
      id: 'note_3',
      text: 'Reminder for tough days: you are stronger, kinder, and more deeply loved than you ever realize.',
      color: 'lavender',
      tilt: -1.6
    },
    {
      id: 'note_4',
      text: 'I still smile every time I remember how hard we laughed until our stomachs hurt and we lost our voices.',
      color: 'peach',
      tilt: 2.3
    },
    {
      id: 'note_5',
      text: 'Here is to late-night voice notes, honest advice, shared playlists, and zero judgment — always.',
      color: 'sage',
      tilt: -2.0
    },
    {
      id: 'note_6',
      text: 'No matter how busy life gets, you are the first person I want to tell when something good happens.',
      color: 'beige',
      tilt: 1.5
    },
    {
      id: 'note_7',
      text: 'Never shrink your warmth or your dreams for anyone. The world is so much brighter with you blooming in it.',
      color: 'pink',
      tilt: -1.3
    },
    {
      id: 'note_8',
      text: 'Happy Birthday, bestie! May this year return every single ounce of kindness you so freely give away.',
      color: 'lavender',
      tilt: 2.1
    }
  ];

  let notes = [];
  let boardEl, countLabel, openModalBtn, modal, form, textInput;

  const persistNotes = Storage.debounce(async () => {
    try {
      await Storage.setState('notes', notes);
    } catch (_) {
      Effects.showToast('Could not save notes locally.', 'error');
    }
  }, 240);

  function updateCountLabel() {
    if (!countLabel) return;
    countLabel.textContent = `${notes.length} note${notes.length === 1 ? '' : 's'} pinned`;
  }

  function createNoteElement(note, idx, isNew = false) {
    const card = document.createElement('article');
    card.className = `sticky-note note-${note.color || 'cream'}${isNew ? ' is-new' : ''}`;
    card.dataset.noteId = note.id;
    card.style.setProperty('--note-tilt', `${note.tilt ?? 0}deg`);

    const pin = document.createElement('span');
    pin.className = 'note-pin';
    pin.setAttribute('aria-hidden', 'true');

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'note-delete-btn edit-only';
    delBtn.title = 'Delete note';
    delBtn.setAttribute('aria-label', `Delete note ${idx + 1}`);
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => handleDeleteNote(note.id));

    const content = document.createElement('div');
    content.className = 'note-content';
    content.contentEditable = 'true';
    content.spellcheck = true;
    content.setAttribute('role', 'textbox');
    content.setAttribute('aria-multiline', 'true');
    content.setAttribute('aria-label', `Friendship note ${idx + 1}`);
    content.textContent = note.text;

    content.addEventListener('input', () => {
      const target = notes.find((n) => n.id === note.id);
      if (target) {
        target.text = content.textContent || '';
        persistNotes();
      }
    });

    const footer = document.createElement('div');
    footer.className = 'note-footer';
    footer.innerHTML = `<span>note #${String(idx + 1).padStart(2, '0')}</span><span aria-hidden="true">♡</span>`;

    card.appendChild(pin);
    card.appendChild(delBtn);
    card.appendChild(content);
    card.appendChild(footer);

    return card;
  }

  function renderBoard(newId = null) {
    if (!boardEl) return;
    boardEl.innerHTML = '';

    if (notes.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'preview-empty-note';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = 'No sticky notes pinned yet — click "Add a Little Note" to write one!';
      boardEl.appendChild(empty);
      updateCountLabel();
      return;
    }

    const fragment = document.createDocumentFragment();
    notes.forEach((note, idx) => {
      fragment.appendChild(createNoteElement(note, idx, note.id === newId));
    });
    boardEl.appendChild(fragment);
    updateCountLabel();
  }

  function openAddModal() {
    if (!modal || !textInput) return;
    form.reset();
    modal.hidden = false;
    document.body.classList.add('modal-open');
    textInput.focus();
  }

  function closeAddModal() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  async function handleAddNote(e) {
    e.preventDefault();
    const message = (textInput.value || '').trim();
    if (!message) return;

    const checked = form.querySelector('input[name="noteColor"]:checked');
    const color = checked ? checked.value : 'pink';
    const newNote = {
      id: Storage.uid('note'),
      text: message,
      color,
      tilt: Number(((Math.random() - 0.5) * 5.2).toFixed(2))
    };

    notes.push(newNote);
    await Storage.setState('notes', notes).catch(() => {});
    renderBoard(newNote.id);
    closeAddModal();
    Effects.showToast('New sticky note pinned ♡', 'success');
  }

  async function handleDeleteNote(noteId) {
    const ok = await Effects.confirmAction({
      title: 'Remove this note?',
      message: 'This sticky note will be taken off the board.',
      confirmText: 'Remove',
      cancelText: 'Keep it'
    });
    if (!ok) return;

    const card = boardEl ? boardEl.querySelector(`[data-note-id="${noteId}"]`) : null;
    if (card) {
      card.classList.add('is-removing');
      await new Promise((r) => setTimeout(r, 240));
    }

    notes = notes.filter((n) => n.id !== noteId);
    await Storage.setState('notes', notes).catch(() => {});
    renderBoard();
    Effects.showToast('Note removed.', 'info');
  }

  async function init() {
    boardEl = document.getElementById('notesBoard');
    countLabel = document.getElementById('notesCountLabel');
    openModalBtn = document.getElementById('openNoteModalBtn');
    modal = document.getElementById('noteModal');
    form = document.getElementById('noteForm');
    textInput = document.getElementById('newNoteText');

    if (!boardEl) return;

    try {
      const saved = await Storage.getState('notes', null);
      const bundledNotes =
        global.SCRAPBOOK_BUNDLED && Array.isArray(global.SCRAPBOOK_BUNDLED.notes)
          ? global.SCRAPBOOK_BUNDLED.notes
          : null;
      notes = Array.isArray(saved)
        ? saved
        : (bundledNotes || DEFAULT_NOTES).map((n) => ({ ...n }));
      if (!Array.isArray(saved)) {
        await Storage.setState('notes', notes);
      }
    } catch (_) {
      const bundledNotes =
        global.SCRAPBOOK_BUNDLED && Array.isArray(global.SCRAPBOOK_BUNDLED.notes)
          ? global.SCRAPBOOK_BUNDLED.notes
          : null;
      notes = (bundledNotes || DEFAULT_NOTES).map((n) => ({ ...n }));
    }

    renderBoard();

    if (openModalBtn) openModalBtn.addEventListener('click', openAddModal);
    if (form) form.addEventListener('submit', handleAddNote);

    if (modal) {
      modal.querySelectorAll('[data-close-modal="noteModal"]').forEach((btn) => {
        btn.addEventListener('click', closeAddModal);
      });
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeAddModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.hidden) closeAddModal();
      });
    }
  }

  async function reset() {
    notes = DEFAULT_NOTES.map((n) => ({ ...n }));
    await Storage.setState('notes', notes).catch(() => {});
    renderBoard();
  }

  global.ScrapbookNotes = { init, reset };
})(window);
