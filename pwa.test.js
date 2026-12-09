'use strict';

// Run with: node --test
// Checks the installable-app files stay in the shape the page expects.
// No packages to install.

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const root = __dirname;

function read(name) {
  return fs.readFileSync(path.join(root, name));
}

function pngSize(name) {
  const buf = read(name);
  assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG', name + ' is a PNG');
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', name + ' has an IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  };
}

describe('web app manifest', function () {
  const manifest = JSON.parse(read('manifest.webmanifest').toString('utf8'));

  it('uses a relative start URL and scope so GitHub Pages project sites work', function () {
    assert.equal(manifest.name, 'Habit Streak Tracker');
    assert.equal(manifest.short_name, 'Habit Streak');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    assert.equal(manifest.display, 'standalone');
  });

  it('matches the page colors', function () {
    assert.equal(manifest.background_color, '#f4f6fb');
    assert.equal(manifest.theme_color, '#f4f6fb');
  });

  it('points at PNG icons that exist at the declared size', function () {
    assert.ok(Array.isArray(manifest.icons));
    assert.equal(manifest.icons.length, 3);
    manifest.icons.forEach(function (icon) {
      const size = pngSize(icon.src);
      assert.equal(size.width + 'x' + size.height, icon.sizes, icon.src);
      assert.equal(icon.type, 'image/png');
    });
    const purposes = manifest.icons.map(function (icon) { return icon.purpose; });
    assert.ok(purposes.indexOf('any') !== -1);
    assert.ok(purposes.indexOf('maskable') !== -1);
  });
});

describe('icons', function () {
  it('includes a home-screen icon', function () {
    const size = pngSize('apple-touch-icon.png');
    assert.equal(size.width, 180);
    assert.equal(size.height, 180);
  });
});

describe('service worker', function () {
  const source = read('sw.js').toString('utf8');

  it('precaches the app shell and drops old caches when it activates', function () {
    assert.match(source, /habit-streak-tracker-v4/);
    assert.match(source, /addEventListener\('activate'/);
    assert.match(source, /caches\.delete/);
    assert.match(source, /cache\.addAll\(SHELL\)/);
  });

  it('only lists shell files that exist', function () {
    const listed = source.match(/'\.\/[^']+'/g) || [];
    assert.ok(listed.length >= 8);
    listed.forEach(function (quoted) {
      const relative = quoted.slice(3, -1);
      assert.equal(fs.existsSync(path.join(root, relative)), true, relative);
    });
  });
});

describe('install screenshots', function () {
  it('gives desktop and phone images inside the size rules', function () {
    const manifest = JSON.parse(read('manifest.webmanifest').toString('utf8'));
    const shots = manifest.screenshots;
    assert.equal(shots.length, 2);
    shots.forEach(function (shot) {
      const size = pngSize(shot.src);
      assert.equal(size.width + 'x' + size.height, shot.sizes, shot.src);
      const longSide = Math.max(size.width, size.height);
      const shortSide = Math.min(size.width, size.height);
      assert.ok(shortSide >= 320 && longSide <= 3840, shot.src);
      assert.ok(longSide / shortSide <= 2.3, shot.src);
    });
    assert.equal(shots[0].form_factor, 'wide');
    assert.equal(shots[1].form_factor, 'narrow');
  });
});

describe('link preview', function () {
  it('is a 1280 by 640 PNG under 1 MB', function () {
    const file = 'docs/social-preview.png';
    const size = pngSize(file);
    assert.equal(size.width, 1280);
    assert.equal(size.height, 640);
    assert.ok(read(file).length < 1024 * 1024);
  });
});
