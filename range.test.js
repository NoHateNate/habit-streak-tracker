'use strict';

// Run with: node --test
// Checks the 7/30 day toggle and the new habit shortcut.
// No packages to install. A small DOM stand-in loads app.js.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const streak = require('./streak.js');

const root = __dirname;

function read(name) {
  return fs.readFileSync(path.join(root, name), 'utf8');
}

function matches(node, selector) {
  if (!node || node.nodeType !== 1) return false;
  if (selector.charAt(0) === '#') return node.id === selector.slice(1);
  if (selector.charAt(0) === '[') {
    const body = selector.slice(1, -1);
    if (body.indexOf('data-') === 0) {
      const key = body.slice(5).replace(/-([a-z])/g, function (_, letter) {
        return letter.toUpperCase();
      });
      return node.dataset[key] != null;
    }
    return Object.prototype.hasOwnProperty.call(node.attrs, body);
  }
  return node.tagName === selector.toUpperCase();
}

function walk(rootNode, selector) {
  const found = [];
  function visit(node) {
    const children = node.childNodes || [];
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (matches(child, selector)) found.push(child);
      if (child.nodeType === 1) visit(child);
    }
  }
  visit(rootNode);
  return found;
}

function createElement(tag) {
  const el = {
    nodeType: 1,
    tagName: String(tag).toUpperCase(),
    id: '',
    className: '',
    hidden: false,
    textContent: '',
    parentNode: null,
    childNodes: [],
    attrs: Object.create(null),
    dataset: Object.create(null),
    listeners: Object.create(null),
    classSet: new Set()
  };

  el.classList = {
    toggle: function (name, force) {
      const has = el.classSet.has(name);
      const on = force === undefined ? !has : Boolean(force);
      if (on) el.classSet.add(name);
      else el.classSet.delete(name);
      el.className = Array.from(el.classSet).join(' ');
      return on;
    },
    contains: function (name) {
      return el.classSet.has(name);
    }
  };

  el.setAttribute = function (name, value) {
    el.attrs[name] = String(value);
    if (name === 'id') el.id = String(value);
    if (name.indexOf('data-') === 0) {
      const key = name.slice(5).replace(/-([a-z])/g, function (_, letter) {
        return letter.toUpperCase();
      });
      el.dataset[key] = String(value);
    }
  };

  el.getAttribute = function (name) {
    return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null;
  };

  el.removeAttribute = function (name) {
    delete el.attrs[name];
  };

  el.addEventListener = function (type, fn) {
    if (!el.listeners[type]) el.listeners[type] = [];
    el.listeners[type].push(fn);
  };

  el.querySelector = function (selector) {
    return walk(el, selector)[0] || null;
  };

  el.querySelectorAll = function (selector) {
    return walk(el, selector);
  };

  el.closest = function (selector) {
    let node = el;
    while (node) {
      if (matches(node, selector)) return node;
      node = node.parentNode;
    }
    return null;
  };

  el.contains = function (node) {
    let current = node;
    while (current) {
      if (current === el) return true;
      current = current.parentNode;
    }
    return false;
  };

  el.replaceChildren = function () {
    for (let i = 0; i < el.childNodes.length; i += 1) el.childNodes[i].parentNode = null;
    el.childNodes = [];
  };

  el.append = function () {
    for (let i = 0; i < arguments.length; i += 1) {
      const child = arguments[i];
      if (child == null || child === false) continue;
      if (typeof child !== 'object') continue;
      if (child.parentNode && child.parentNode.childNodes) {
        child.parentNode.childNodes = child.parentNode.childNodes.filter(function (item) {
          return item !== child;
        });
      }
      child.parentNode = el;
      el.childNodes.push(child);
    }
  };

  return el;
}

function click(target) {
  const event = { target: target, preventDefault: function () {} };
  let node = target;
  while (node) {
    const list = node.listeners && node.listeners.click;
    if (list) {
      for (let i = 0; i < list.length; i += 1) list[i](event);
    }
    node = node.parentNode;
  }
}

// Loads the real page script against the buttons and a saved state.
function boot(saved, store = new Map()) {
  const document = {
    listeners: Object.create(null),
    activeElement: null,
    createElement: createElement
  };
  const html = createElement('html');
  const body = createElement('body');
  html.append(body);
  document.documentElement = html;
  document.body = body;
  document.activeElement = body;

  document.querySelector = function (selector) {
    return walk(html, selector)[0] || null;
  };
  document.querySelectorAll = function (selector) {
    return walk(html, selector);
  };
  document.getElementById = function (id) {
    return document.querySelector('#' + id);
  };
  document.addEventListener = function (type, fn) {
    if (!document.listeners[type]) document.listeners[type] = [];
    document.listeners[type].push(fn);
  };

  function control(id, tag) {
    const el = createElement(tag);
    el.id = id;
    el.attrs.id = id;
    el.focus = function () {
      document.activeElement = el;
    };
    return el;
  }

  const seven = control('', 'button');
  seven.setAttribute('type', 'button');
  seven.setAttribute('data-range', '7');
  seven.setAttribute('aria-pressed', 'true');
  seven.textContent = '7 days';

  const thirty = control('', 'button');
  thirty.setAttribute('type', 'button');
  thirty.setAttribute('data-range', '30');
  thirty.setAttribute('aria-pressed', 'false');
  thirty.textContent = '30 days';

  const group = control('range-group', 'div');
  group.append(seven, thirty);

  body.append(
    control('add-form', 'form'),
    control('habit-name', 'input'),
    control('habit-shortcut', 'input'),
    group,
    control('export-btn', 'button'),
    control('import-btn', 'button'),
    control('import-file', 'input'),
    control('import-banner', 'div'),
    control('status', 'p'),
    control('legend', 'p'),
    control('empty', 'p'),
    control('habits', 'ul')
  );

  if (saved) store.set('habit-streak-tracker', JSON.stringify(saved));
  const localStorage = {
    getItem: function (key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem: function (key, value) {
      store.set(key, String(value));
    }
  };

  const context = vm.createContext({
    window: { HabitStreak: streak },
    document: document,
    navigator: {},
    location: { protocol: 'file:' },
    localStorage: localStorage,
    setInterval: function () { return 0; },
    clearInterval: function () {},
    console: console
  });

  vm.runInContext(read('app.js'), context, { filename: 'app.js' });

  return { seven: seven, thirty: thirty, store: store, document: document };
}

function pressed(button) {
  return button.getAttribute('aria-pressed');
}

function label(button) {
  return button.getAttribute('aria-label');
}

describe('range toggle markup', function () {
  const html = read('index.html');

  it('names each button and marks 7 days pressed before the script runs', function () {
    assert.match(html, /id="range-group"[^>]*aria-label="Days to show"/);
    assert.match(html, /data-range="7"[^>]*aria-pressed="true"[^>]*aria-label="Show last 7 days"/);
    assert.match(html, /data-range="30"[^>]*aria-pressed="false"[^>]*aria-label="Show last 30 days"/);
  });
});

describe('range toggle state', function () {
  it('marks 7 days pressed on a fresh load and names both buttons', function () {
    const page = boot(null);
    assert.equal(pressed(page.seven), 'true');
    assert.equal(pressed(page.thirty), 'false');
    assert.equal(label(page.seven), 'Show last 7 days');
    assert.equal(label(page.thirty), 'Show last 30 days');
  });

  it('marks 30 days pressed when that range was saved', function () {
    const page = boot({ version: 1, range: 30, habits: [] });
    assert.equal(pressed(page.seven), 'false');
    assert.equal(pressed(page.thirty), 'true');
    assert.equal(label(page.seven), 'Show last 7 days');
    assert.equal(label(page.thirty), 'Show last 30 days');
  });

  it('switches the pressed button between 7 and 30 days', function () {
    const page = boot(null);

    click(page.thirty);
    assert.equal(pressed(page.seven), 'false');
    assert.equal(pressed(page.thirty), 'true');
    assert.equal(label(page.seven), 'Show last 7 days');
    assert.equal(label(page.thirty), 'Show last 30 days');
    assert.equal(JSON.parse(page.store.get('habit-streak-tracker')).range, 30);

    click(page.seven);
    assert.equal(pressed(page.seven), 'true');
    assert.equal(pressed(page.thirty), 'false');
    assert.equal(JSON.parse(page.store.get('habit-streak-tracker')).range, 7);

    click(page.thirty);
    click(page.thirty);
    assert.equal(pressed(page.seven), 'false');
    assert.equal(pressed(page.thirty), 'true');
    assert.equal(label(page.thirty), 'Show last 30 days');
  });
});

describe('new habit shortcut', function () {
  function press(page, key, options) {
    const event = {
      key: key,
      target: page.document.activeElement,
      defaultPrevented: false,
      preventDefault: function () { this.defaultPrevented = true; },
      ...options
    };
    page.document.listeners.keydown.forEach(function (listener) { listener(event); });
    return event.defaultPrevented;
  }

  it('focuses New habit without typing the shortcut, submitting, or clearing a draft', function () {
    const page = boot(null);
    const input = page.document.getElementById('habit-name');
    input.value = 'Read';
    for (const key of ['n', 'N']) {
      page.seven.focus();
      assert.equal(press(page, key), true);
      assert.equal(page.document.activeElement, input);
      assert.equal(input.value, 'Read');
      assert.equal(page.store.has('habit-streak-tracker'), false);
    }
  });

  it('leaves ordinary typing, other shortcuts, and composition alone', function () {
    const page = boot(null);
    for (const target of [page.document.getElementById('habit-name'), createElement('input'),
      createElement('textarea'), createElement('select'), { isContentEditable: true }]) {
      page.document.activeElement = target;
      assert.equal(press(page, 'n'), false);
      assert.equal(page.document.activeElement, target);
    }
    page.thirty.focus();
    for (const flag of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey', 'isComposing', 'repeat']) {
      assert.equal(press(page, 'n', { [flag]: true }), false, flag);
    }
    press(page, 'n', { defaultPrevented: true });
    assert.equal(press(page, 'x'), false);
    assert.equal(page.document.activeElement, page.thirty);
  });

  it('can be switched off across visits and switched back on', function () {
    const page = boot(null);
    function toggle(view, enabled) {
      const control = view.document.getElementById('habit-shortcut');
      control.checked = enabled;
      control.listeners.change.forEach(function (listener) { listener(); });
    }
    toggle(page, false);
    const next = boot(null, page.store);
    const input = next.document.getElementById('habit-name');
    assert.equal(input.getAttribute('aria-keyshortcuts'), null);
    assert.equal(press(next, 'n'), false);
    assert.equal(next.document.activeElement, next.document.body);
    toggle(next, true);
    assert.equal(input.getAttribute('aria-keyshortcuts'), 'N');
    assert.equal(press(next, 'n'), true);
    assert.equal(next.document.activeElement, input);
  });
});
