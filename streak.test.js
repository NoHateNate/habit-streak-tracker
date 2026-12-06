'use strict';

// Run with: node --test
// No packages to install. These checks cover the rules in streak.js.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const streak = require('./streak.js');

describe('date keys', function () {
  it('uses the local calendar day, not the UTC day', function () {
    var early = new Date(2026, 5, 15, 0, 30, 0);
    var late = new Date(2026, 5, 15, 23, 30, 0);
    assert.equal(streak.dateKey(early), '2026-06-15');
    assert.equal(streak.dateKey(late), '2026-06-15');

    // Where local time and UTC fall on different calendar days, the key
    // must stay on the local day. (Ahead of UTC, local morning is still
    // yesterday in UTC. Behind UTC, local evening is already tomorrow.)
    if (early.getTimezoneOffset() < 0) {
      assert.notEqual(early.toISOString().slice(0, 10), '2026-06-15');
    }
    if (late.getTimezoneOffset() > 0) {
      assert.notEqual(late.toISOString().slice(0, 10), '2026-06-15');
    }
  });

  it('accepts real calendar dates only', function () {
    assert.equal(streak.isValidDateKey('2026-12-06'), true);
    assert.equal(streak.isValidDateKey('2024-02-29'), true);
    assert.equal(streak.isValidDateKey('2026-02-29'), false);
    assert.equal(streak.isValidDateKey('2026-13-01'), false);
    assert.equal(streak.isValidDateKey('2026-00-10'), false);
    assert.equal(streak.isValidDateKey('2026-12-6'), false);
    assert.equal(streak.isValidDateKey('2026-12-06T00:00:00'), false);
    assert.equal(streak.isValidDateKey(''), false);
    assert.equal(streak.isValidDateKey(null), false);
  });

  it('shifts across months, leap days, and new year', function () {
    assert.equal(streak.shiftDateKey('2026-03-08', 0), '2026-03-08');
    assert.equal(streak.shiftDateKey('2026-03-08', 1), '2026-03-09');
    assert.equal(streak.shiftDateKey('2026-03-01', -1), '2026-02-28');
    assert.equal(streak.shiftDateKey('2024-03-01', -1), '2024-02-29');
    assert.equal(streak.shiftDateKey('2024-02-28', 1), '2024-02-29');
    assert.equal(streak.shiftDateKey('2025-12-31', 1), '2026-01-01');
    assert.equal(streak.shiftDateKey('2026-01-01', -1), '2025-12-31');
    assert.equal(streak.shiftDateKey('2026-11-01', -1), '2026-10-31');
  });
});

describe('current streak', function () {
  var today = '2026-12-06';

  it('is zero with nothing checked', function () {
    assert.equal(streak.currentStreak([], today), 0);
  });

  it('counts today', function () {
    assert.equal(streak.currentStreak(['2026-12-06'], today), 1);
  });

  it('keeps yesterday alive after midnight until today is missed', function () {
    assert.equal(streak.currentStreak(['2026-12-05'], today), 1);
    assert.equal(streak.currentStreak(['2026-12-04', '2026-12-05'], today), 2);
    assert.equal(streak.currentStreak(['2026-12-04'], today), 0);
  });

  it('stops at a gap', function () {
    assert.equal(streak.currentStreak(['2026-12-04', '2026-12-06'], today), 1);
    assert.equal(streak.currentStreak(['2026-12-03', '2026-12-04'], today), 0);
  });

  it('crosses month and year boundaries', function () {
    assert.equal(streak.currentStreak(['2026-02-27', '2026-02-28', '2026-03-01'], '2026-03-01'), 3);
    assert.equal(streak.currentStreak(['2026-02-28'], '2026-03-01'), 1);
    assert.equal(streak.currentStreak(['2026-02-27'], '2026-03-01'), 0);
    assert.equal(streak.currentStreak(['2025-12-30', '2025-12-31', '2026-01-01'], '2026-01-01'), 3);
    assert.equal(streak.currentStreak(['2025-12-31'], '2026-01-01'), 1);
    assert.equal(streak.currentStreak(['2025-12-30'], '2026-01-01'), 0);
  });

  it('ignores duplicates, invalid values, and future days', function () {
    assert.equal(streak.currentStreak(['2026-12-06', '2026-12-06'], today), 1);
    assert.equal(streak.currentStreak(['nope', '2026-13-40', '2026-12-06'], today), 1);
    assert.equal(streak.currentStreak(['2026-12-07'], today), 0);
    assert.equal(streak.currentStreak(['2026-12-07', '2026-12-05'], today), 1);
  });

  it('counts a long run and stops at one missing day', function () {
    var end = '2026-06-15';
    var days = [];
    for (var i = 0; i < 40; i += 1) days.push(streak.shiftDateKey(end, -i));
    assert.equal(streak.currentStreak(days, end), 40);

    var missing = streak.shiftDateKey(end, -10);
    var broken = days.filter(function (day) { return day !== missing; });
    assert.equal(streak.currentStreak(broken, end), 10);
  });
});

describe('best streak', function () {
  var today = '2026-12-06';

  it('is the longest run, even if it is not the current one', function () {
    var days = [
      '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04',
      '2026-12-05', '2026-12-06'
    ];
    assert.equal(streak.bestStreak(days, today), 4);
    assert.equal(streak.currentStreak(days, today), 2);
  });

  it('includes a run that crosses a month', function () {
    assert.equal(streak.bestStreak(['2026-11-30', '2026-12-01', '2026-12-02'], today), 3);
  });

  it('ignores future days and duplicates', function () {
    assert.equal(streak.bestStreak(['2026-12-07', '2026-12-08', '2026-12-06'], today), 1);
    assert.equal(streak.bestStreak(['2026-12-06', '2026-12-06'], today), 1);
    assert.equal(streak.bestStreak([], today), 0);
  });

  it('keeps the older run when a recent gap is shorter', function () {
    var end = '2026-06-15';
    var days = [];
    for (var i = 0; i < 40; i += 1) days.push(streak.shiftDateKey(end, -i));
    var missing = streak.shiftDateKey(end, -10);
    var broken = days.filter(function (day) { return day !== missing; });
    assert.equal(streak.bestStreak(broken, end), 29);
  });
});

describe('recent days', function () {
  it('lists oldest to newest and ends today', function () {
    var days = streak.recentDateKeys('2026-03-01', 7);
    assert.equal(days.length, 7);
    assert.deepEqual(days, [
      '2026-02-23',
      '2026-02-24',
      '2026-02-25',
      '2026-02-26',
      '2026-02-27',
      '2026-02-28',
      '2026-03-01'
    ]);
  });

  it('includes leap day', function () {
    assert.deepEqual(streak.recentDateKeys('2024-03-01', 3), [
      '2024-02-28',
      '2024-02-29',
      '2024-03-01'
    ]);
  });

  it('can list 30 days', function () {
    var days = streak.recentDateKeys('2026-12-06', 30);
    assert.equal(days.length, 30);
    assert.equal(days[0], '2026-11-07');
    assert.equal(days[29], '2026-12-06');
  });
});
