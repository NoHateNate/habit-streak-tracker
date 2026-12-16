// The page for Habit Streak Tracker.
// Streak math lives in streak.js. This file draws the page and saves habits
// in localStorage on this browser. Nothing is sent to a server.

(function () {
  'use strict';

  // Optional. http and https only, so opening index.html as a file stays quiet.
  // After one successful visit the worker can load the page offline.
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    try {
      navigator.serviceWorker.register('./sw.js', {
        scope: './',
        updateViaCache: 'none'
      }).catch(function () {});
    } catch (error) {
      // A blocked worker must not stop the page from running.
    }
  }

  registerServiceWorker();

  var STORAGE_KEY = 'habit-streak-tracker';
  var SHORTCUT_KEY = 'habit-streak-tracker-shortcut';
  var NAME_LIMIT = 60;
  var IMPORT_LIMIT = 2000000;

  if (!window.HabitStreak) {
    var broken = document.querySelector('#status');
    if (broken) broken.textContent = 'The app could not load. streak.js needs to come before app.js.';
    return;
  }

  var S = window.HabitStreak;

  var state = { version: 1, range: 7, habits: [] };
  var editingId = null;
  var editValue = '';
  var pendingDeleteId = null;
  var pendingImport = null;
  var loadNote = '';
  var shownDay = '';
  // undefined = put focus back where it was. null = leave focus alone.
  var focusPlan;

  var els = {};

  function init() {
    els.form = document.querySelector('#add-form');
    els.nameInput = document.querySelector('#habit-name');
    els.shortcut = document.querySelector('#habit-shortcut');
    els.rangeGroup = document.querySelector('#range-group');
    els.exportBtn = document.querySelector('#export-btn');
    els.importBtn = document.querySelector('#import-btn');
    els.importFile = document.querySelector('#import-file');
    els.banner = document.querySelector('#import-banner');
    els.status = document.querySelector('#status');
    els.legend = document.querySelector('#legend');
    els.empty = document.querySelector('#empty');
    els.list = document.querySelector('#habits');

    state = loadState();
    shownDay = S.dateKey();
    bind();
    render();
    if (loadNote) setStatus(loadNote, true);
    watchDayChange();
  }

  function loadState() {
    var empty = { version: 1, range: 7, habits: [] };
    var raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      loadNote = 'This browser is not storing data. Habits will vanish when you close the page.';
      return empty;
    }
    if (!raw) return empty;
    try {
      return normalizeState(JSON.parse(raw));
    } catch (error) {
      loadNote = 'Saved habits could not be read, so this is a fresh start.';
      return empty;
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      setStatus('Could not save in this browser. Export a backup if you can.', true);
      return false;
    }
  }

  function normalizeState(data) {
    var incoming = data && Array.isArray(data.habits) ? data.habits : [];
    var seen = Object.create(null);
    var habits = [];
    for (var i = 0; i < incoming.length; i += 1) {
      var habit = normalizeHabit(incoming[i], seen);
      if (habit) habits.push(habit);
    }
    if (incoming.length > 0 && habits.length < incoming.length) {
      loadNote = 'Some saved habits were skipped because they were incomplete.';
    }
    return {
      version: 1,
      range: Number(data && data.range) === 30 ? 30 : 7,
      habits: habits
    };
  }

  function normalizeHabit(item, seen) {
    if (!item || typeof item !== 'object') return null;
    if (typeof item.name !== 'string') return null;
    var name = item.name.trim().slice(0, NAME_LIMIT);
    if (!name) return null;
    var id = typeof item.id === 'string' ? item.id.trim().slice(0, 80) : '';
    if (!id || seen[id]) id = newId();
    seen[id] = true;
    var completions = Array.isArray(item.completions) ? uniqueDates(item.completions) : [];
    return { id: id, name: name, completions: completions };
  }

  function uniqueDates(list) {
    var seen = Object.create(null);
    var days = [];
    for (var i = 0; i < list.length; i += 1) {
      var key = list[i];
      if (!S.isValidDateKey(key) || seen[key]) continue;
      seen[key] = true;
      days.push(key);
    }
    days.sort();
    return days;
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'habit-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function bind() {
    els.form.addEventListener('submit', onAdd);
    els.nameInput.addEventListener('input', function () {
      els.nameInput.setCustomValidity('');
    });
    els.rangeGroup.addEventListener('click', onRangeClick);
    els.exportBtn.addEventListener('click', exportHabits);
    els.importBtn.addEventListener('click', function () {
      els.importFile.click();
    });
    els.importFile.addEventListener('change', onImportFile);
    els.banner.addEventListener('click', onBannerClick);
    els.list.addEventListener('click', onListClick);
    els.list.addEventListener('submit', onRenameSubmit);
    els.list.addEventListener('input', onRenameInput);
    bindShortcut();
    document.addEventListener('keydown', onKeyDown);
  }

  function onAdd(event) {
    event.preventDefault();
    var name = els.nameInput.value.trim().slice(0, NAME_LIMIT);
    if (!name) {
      els.nameInput.setCustomValidity('Name the habit before adding it.');
      els.nameInput.reportValidity();
      return;
    }
    els.nameInput.setCustomValidity('');
    state.habits.unshift({ id: newId(), name: name, completions: [] });
    els.nameInput.value = '';
    save();
    focusPlan = { globalId: 'habit-name' };
    render();
    setStatus('Added "' + name + '".');
  }

  function onRangeClick(event) {
    var button = event.target.closest('[data-range]');
    if (!button) return;
    var range = Number(button.dataset.range);
    if (range !== 7 && range !== 30) return;
    if (range === state.range) return;
    state.range = range;
    save();
    render();
  }

  function onListClick(event) {
    var button = event.target.closest('button');
    if (!button || !els.list.contains(button)) return;
    var card = button.closest('[data-id]');
    if (!card) return;
    var habit = findHabit(card.dataset.id);
    if (!habit) return;
    var action = button.dataset.action;

    if (action === 'toggle-today') {
      toggleDay(habit, S.dateKey());
      return;
    }
    if (action === 'toggle-day') {
      toggleDay(habit, button.dataset.date);
      return;
    }
    if (action === 'rename') {
      editingId = habit.id;
      editValue = habit.name;
      pendingDeleteId = null;
      focusPlan = { habitId: habit.id, rename: true, selectText: true };
      render();
      return;
    }
    if (action === 'cancel-rename') {
      editingId = null;
      focusPlan = { habitId: habit.id, action: 'rename' };
      render();
      return;
    }
    if (action === 'ask-delete') {
      pendingDeleteId = habit.id;
      editingId = null;
      focusPlan = { habitId: habit.id, action: 'confirm-delete' };
      render();
      return;
    }
    if (action === 'cancel-delete') {
      pendingDeleteId = null;
      focusPlan = { habitId: habit.id, action: 'ask-delete' };
      render();
      return;
    }
    if (action === 'confirm-delete') deleteHabit(habit.id);
  }

  function onRenameSubmit(event) {
    event.preventDefault();
    var card = event.target.closest('[data-id]');
    if (!card) return;
    var habit = findHabit(card.dataset.id);
    if (!habit) return;
    var input = event.target.querySelector('.rename-input');
    var name = input.value.trim().slice(0, NAME_LIMIT);
    if (!name) {
      input.setCustomValidity('Name the habit before saving.');
      input.reportValidity();
      return;
    }
    input.setCustomValidity('');
    habit.name = name;
    editingId = null;
    save();
    focusPlan = { habitId: habit.id, action: 'rename' };
    render();
    setStatus('Renamed to "' + name + '".');
  }

  function onRenameInput(event) {
    if (!event.target.classList.contains('rename-input')) return;
    editValue = event.target.value;
    event.target.setCustomValidity('');
  }

  function bindShortcut() {
    if (!els.shortcut) return;
    function updateHint() {
      if (els.shortcut.checked) els.nameInput.setAttribute('aria-keyshortcuts', 'N');
      else els.nameInput.removeAttribute('aria-keyshortcuts');
    }
    try {
      els.shortcut.checked = localStorage.getItem(SHORTCUT_KEY) !== 'off';
    } catch (error) {
      // Use the checkbox's initial value when storage is unavailable.
    }
    updateHint();
    els.shortcut.addEventListener('change', function () {
      updateHint();
      try {
        localStorage.setItem(SHORTCUT_KEY, els.shortcut.checked ? 'on' : 'off');
      } catch (error) {
        // The choice still works for this visit.
      }
    });
  }

  function onKeyDown(event) {
    if (event.key === 'n' || event.key === 'N') {
      if (!els.shortcut || !els.shortcut.checked || event.defaultPrevented || event.isComposing || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      var target = event.target;
      if (target.isContentEditable || target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
      event.preventDefault();
      els.nameInput.focus();
      return;
    }
    if (event.key !== 'Escape') return;
    if (editingId) {
      var renameId = editingId;
      editingId = null;
      focusPlan = { habitId: renameId, action: 'rename' };
      render();
      return;
    }
    if (pendingDeleteId) {
      var deleteId = pendingDeleteId;
      pendingDeleteId = null;
      focusPlan = { habitId: deleteId, action: 'ask-delete' };
      render();
      return;
    }
    if (pendingImport) {
      pendingImport = null;
      focusPlan = { globalId: 'import-btn' };
      render();
      setStatus('Import cancelled.');
    }
  }

  function toggleDay(habit, key) {
    var today = S.dateKey();
    if (!S.isValidDateKey(key) || key > today) return;
    var index = habit.completions.indexOf(key);
    var added;
    if (index === -1) {
      habit.completions.push(key);
      added = true;
    } else {
      habit.completions.splice(index, 1);
      added = false;
    }
    habit.completions.sort();
    save();
    render();
    var current = S.currentStreak(habit.completions, today);
    if (key === today) {
      setStatus(habit.name + (added ? ' is done today. ' : ' is not done today. ') +
        'Current streak: ' + plural(current, 'day') + '.');
    } else {
      setStatus((added ? 'Checked ' : 'Cleared ') + formatDate(key) + ' for ' + habit.name + '. ' +
        'Current streak: ' + plural(current, 'day') + '.');
    }
  }

  function deleteHabit(id) {
    var index = -1;
    for (var i = 0; i < state.habits.length; i += 1) {
      if (state.habits[i].id === id) index = i;
    }
    if (index === -1) return;
    var name = state.habits[index].name;
    state.habits.splice(index, 1);
    pendingDeleteId = null;
    editingId = null;
    var next = state.habits[index] || state.habits[index - 1];
    focusPlan = next
      ? { habitId: next.id, action: 'toggle-today' }
      : { globalId: 'habit-name' };
    save();
    render();
    setStatus('Deleted "' + name + '".');
  }

  function findHabit(id) {
    for (var i = 0; i < state.habits.length; i += 1) {
      if (state.habits[i].id === id) return state.habits[i];
    }
    return null;
  }

  function exportHabits() {
    var payload = { version: 1, habits: state.habits };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'habits-' + S.dateKey() + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    setStatus('Downloaded a JSON backup of your habits.');
  }

  function onImportFile() {
    var file = els.importFile.files && els.importFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || '');
      // Clear after the read so choosing the same file again still fires change.
      els.importFile.value = '';
      var parsed = parseImport(text);
      if (parsed.error) {
        setStatus(parsed.error, true);
        return;
      }
      pendingImport = parsed.habits;
      if (state.habits.length === 0) {
        applyImport();
        return;
      }
      focusPlan = { globalId: 'confirm-import' };
      render();
    };
    reader.onerror = function () {
      els.importFile.value = '';
      setStatus('That file could not be read.', true);
    };
    reader.readAsText(file);
  }

  function parseImport(text) {
    if (text.length > IMPORT_LIMIT) return { error: 'That file is too large.' };
    var cleaned = text.replace(/^\uFEFF/, '');
    var data;
    try {
      data = JSON.parse(cleaned);
    } catch (error) {
      return { error: 'That file is not valid JSON.' };
    }
    if (!data || typeof data !== 'object' || !Array.isArray(data.habits)) {
      return { error: 'That file does not look like a habit export.' };
    }
    if (data.habits.length > 500) return { error: 'That file has too many habits.' };
    var seen = Object.create(null);
    var habits = [];
    for (var i = 0; i < data.habits.length; i += 1) {
      var habit = normalizeHabit(data.habits[i], seen);
      if (habit) habits.push(habit);
    }
    if (data.habits.length > 0 && habits.length === 0) {
      return { error: 'No usable habits were found in that file.' };
    }
    return { habits: habits };
  }

  function applyImport() {
    var habits = pendingImport || [];
    var count = habits.length;
    state.habits = habits;
    pendingImport = null;
    editingId = null;
    pendingDeleteId = null;
    focusPlan = { globalId: 'import-btn' };
    save();
    render();
    setStatus(count === 1 ? 'Imported 1 habit.' : 'Imported ' + count + ' habits.');
  }

  function onBannerClick(event) {
    var button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'confirm-import') applyImport();
    if (button.id === 'cancel-import') {
      pendingImport = null;
      focusPlan = { globalId: 'import-btn' };
      render();
      setStatus('Import cancelled.');
    }
  }

  function render() {
    var plan = focusPlan === undefined ? captureFocus() : focusPlan;
    focusPlan = undefined;
    var today = S.dateKey();

    var rangeButtons = els.rangeGroup.querySelectorAll('[data-range]');
    for (var i = 0; i < rangeButtons.length; i += 1) {
      var button = rangeButtons[i];
      var range = Number(button.dataset.range);
      button.setAttribute('aria-pressed', range === state.range ? 'true' : 'false');
      if (range === 7 || range === 30) {
        button.setAttribute('aria-label', 'Show last ' + range + ' days');
      }
    }

    renderBanner();

    var hasHabits = state.habits.length > 0;
    els.empty.hidden = hasHabits;
    els.legend.hidden = !hasHabits;
    els.list.hidden = !hasHabits;
    els.list.replaceChildren();
    for (var h = 0; h < state.habits.length; h += 1) {
      els.list.appendChild(habitCard(state.habits[h], today));
    }

    applyFocus(plan);
  }

  function renderBanner() {
    els.banner.replaceChildren();
    if (!pendingImport) {
      els.banner.hidden = true;
      return;
    }
    els.banner.hidden = false;
    var current = state.habits.length;
    var incoming = pendingImport.length;
    els.banner.append(
      el('p', {}, 'Replace your ' + plural(current, 'habit') + ' with ' + plural(incoming, 'habit') + ' from this file?'),
      el('div', { class: 'banner-actions' },
        el('button', { type: 'button', id: 'confirm-import', class: 'primary' }, 'Replace'),
        el('button', { type: 'button', id: 'cancel-import', class: 'secondary' }, 'Cancel')
      )
    );
  }

  function habitCard(habit, today) {
    var doneToday = habit.completions.indexOf(today) !== -1;
    var current = S.currentStreak(habit.completions, today);
    var best = S.bestStreak(habit.completions, today);
    return el('li', { class: 'habit', 'data-id': habit.id },
      habitHead(habit),
      todayButton(habit, doneToday),
      stats(current, best),
      hint(doneToday, current),
      el('p', { class: 'grid-caption' }, rangeCaption(today)),
      dayGrid(habit, today)
    );
  }

  function habitHead(habit) {
    if (editingId === habit.id) {
      return el('form', { class: 'rename-form' },
        el('label', { class: 'sr-only', for: 'rename-input' }, 'Habit name'),
        el('input', {
          class: 'rename-input',
          id: 'rename-input',
          type: 'text',
          value: editValue,
          maxlength: String(NAME_LIMIT),
          required: true,
          autocomplete: 'off'
        }),
        el('button', { type: 'submit', class: 'primary' }, 'Save'),
        el('button', { type: 'button', class: 'secondary', 'data-action': 'cancel-rename' }, 'Cancel')
      );
    }

    var actions = pendingDeleteId === habit.id
      ? el('div', { class: 'confirm' },
          el('p', { class: 'confirm-text' }, 'Delete this habit?'),
          el('button', { type: 'button', class: 'danger', 'data-action': 'confirm-delete' },
            'Delete',
            el('span', { class: 'sr-only' }, ' ' + habit.name)
          ),
          el('button', { type: 'button', class: 'secondary', 'data-action': 'cancel-delete' }, 'Cancel')
        )
      : el('div', { class: 'habit-actions' },
          el('button', { type: 'button', class: 'text-btn', 'data-action': 'rename' },
            'Rename',
            el('span', { class: 'sr-only' }, ' ' + habit.name)
          ),
          el('button', { type: 'button', class: 'text-btn danger-text', 'data-action': 'ask-delete' },
            'Delete',
            el('span', { class: 'sr-only' }, ' ' + habit.name)
          )
        );

    var confirming = pendingDeleteId === habit.id;
    return el('div', { class: confirming ? 'habit-head is-confirming' : 'habit-head' },
      el('h2', { class: 'habit-name' }, habit.name),
      actions
    );
  }

  function todayButton(habit, doneToday) {
    return el('button', {
      type: 'button',
      class: 'today',
      'data-action': 'toggle-today',
      'aria-pressed': doneToday ? 'true' : 'false'
    },
      el('span', { class: 'check', 'aria-hidden': 'true' }),
      doneToday ? 'Undo today' : 'Mark today done',
      el('span', { class: 'sr-only' }, ' for ' + habit.name)
    );
  }

  function stats(current, best) {
    return el('div', { class: 'stats' },
      stat(current, 'current streak', current > 0),
      stat(best, 'best streak', false)
    );
  }

  function stat(value, label, hot) {
    return el('p', { class: hot ? 'stat is-hot' : 'stat' },
      el('span', { class: 'stat-num' },
        String(value),
        el('span', { class: 'sr-only' }, value === 1 ? ' day' : ' days')
      ),
      el('span', { class: 'stat-label' }, label)
    );
  }

  function hint(doneToday, current) {
    if (doneToday) return null;
    var text = current > 0
      ? 'Today is still open. Missing the whole day resets this streak.'
      : 'No live streak. Checking in today starts a new one.';
    return el('p', { class: 'hint' }, text);
  }

  function rangeCaption(today) {
    var days = S.recentDateKeys(today, state.range);
    return 'Last ' + state.range + ' days, ' + shortDate(days[0]) + ' to ' + shortDate(days[days.length - 1]);
  }

  function dayGrid(habit, today) {
    var days = S.recentDateKeys(today, state.range);
    var group = el('div', {
      class: 'days',
      role: 'group',
      'aria-label': rangeCaption(today) + ' for ' + habit.name
    });
    for (var i = 0; i < days.length; i += 1) {
      var key = days[i];
      var on = habit.completions.indexOf(key) !== -1;
      var isToday = key === today;
      var label = formatDate(key) + (isToday ? ', today' : '');
      group.appendChild(el('button', {
        type: 'button',
        class: isToday ? 'day is-today' : 'day',
        'data-action': 'toggle-day',
        'data-date': key,
        'aria-pressed': on ? 'true' : 'false',
        'aria-label': label
      }, dayNumber(key)));
    }
    return group;
  }

  function formatDate(key) {
    return dateFromKey(key).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function shortDate(key) {
    return dateFromKey(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function dateFromKey(key) {
    return new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
  }

  function dayNumber(key) {
    return String(Number(key.slice(8, 10)));
  }

  function plural(count, word) {
    return count + ' ' + word + (count === 1 ? '' : 's');
  }

  function setStatus(message, isError) {
    els.status.textContent = message;
    els.status.classList.toggle('is-error', Boolean(isError));
  }

  function captureFocus() {
    var node = document.activeElement;
    if (!node || node === document.body || node === document.documentElement) return null;
    if (node.dataset && node.dataset.range) return { range: node.dataset.range };
    var card = node.closest ? node.closest('#habits [data-id]') : null;
    if (card) {
      return {
        habitId: card.dataset.id,
        action: node.dataset.action || '',
        date: node.dataset.date || '',
        rename: node.classList.contains('rename-input')
      };
    }
    if (node.id) return { globalId: node.id };
    return null;
  }

  function applyFocus(plan) {
    if (!plan) return;
    var node = null;
    if (plan.globalId) node = document.getElementById(plan.globalId);
    else if (plan.range) node = findRangeButton(plan.range);
    else if (plan.habitId) node = findHabitControl(plan);
    if (!node || typeof node.focus !== 'function') return;
    node.focus();
    if (plan.selectText && typeof node.select === 'function') node.select();
  }

  function findRangeButton(range) {
    var buttons = document.querySelectorAll('[data-range]');
    for (var i = 0; i < buttons.length; i += 1) {
      if (buttons[i].dataset.range === String(range)) return buttons[i];
    }
    return null;
  }

  function findHabitControl(plan) {
    var cards = document.querySelectorAll('#habits [data-id]');
    for (var i = 0; i < cards.length; i += 1) {
      if (cards[i].dataset.id !== plan.habitId) continue;
      if (plan.rename) return cards[i].querySelector('.rename-input');
      var controls = cards[i].querySelectorAll('button');
      for (var c = 0; c < controls.length; c += 1) {
        if (plan.date && controls[c].dataset.date === plan.date) return controls[c];
        if (!plan.date && plan.action && controls[c].dataset.action === plan.action) return controls[c];
      }
    }
    return null;
  }

  function watchDayChange() {
    function refreshIfNewDay() {
      var today = S.dateKey();
      if (today === shownDay) return;
      shownDay = today;
      render();
    }
    setInterval(refreshIfNewDay, 30000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') refreshIfNewDay();
    });
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    var props = attrs || {};
    Object.keys(props).forEach(function (key) {
      var value = props[key];
      if (value == null || value === false) return;
      if (key === 'class') {
        node.className = String(value);
        return;
      }
      node.setAttribute(key, value === true ? '' : String(value));
    });
    for (var i = 2; i < arguments.length; i += 1) append(node, arguments[i]);
    return node;
  }

  function append(node, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) {
      child.forEach(function (part) { append(node, part); });
      return;
    }
    node.append(child);
  }

  init();
})();
