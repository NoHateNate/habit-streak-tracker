// Streak rules for Habit Streak Tracker.
//
// This file is plain JavaScript on purpose. The page loads it in a script
// tag (window.HabitStreak). The tests load it with require().
//
// Dates are calendar days in the user's local time zone, written YYYY-MM-DD.
// A streak walks those days. It does not use UTC, so midnight at home is the
// moment the day changes.
//
// Current streak: consecutive checked days ending today. If today is not
// checked yet, yesterday still counts. The day is only missed once it is over.
// A gap before that ends the current streak. Best streak is the longest run
// on or before today.

(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.HabitStreak = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Local calendar day, not UTC. toISOString() would be the wrong tool here:
  // in the evening it can already be "tomorrow" in UTC.
  function dateKey(date) {
    var value = date || new Date();
    var year = value.getFullYear();
    var month = String(value.getMonth() + 1).padStart(2, '0');
    var day = String(value.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function isValidDateKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    var year = Number(key.slice(0, 4));
    var month = Number(key.slice(5, 7));
    var day = Number(key.slice(8, 10));
    var date = new Date(year, month - 1, day);
    return date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day;
  }

  // Move a calendar day by a number of days (negative goes backward).
  // Building a Date from year/month/day lets the calendar roll months and
  // leap days, including across daylight-saving changes.
  function shiftDateKey(key, days) {
    var year = Number(key.slice(0, 4));
    var month = Number(key.slice(5, 7));
    var day = Number(key.slice(8, 10));
    return dateKey(new Date(year, month - 1, day + days));
  }

  function datesOnOrBefore(completions, today) {
    var seen = Object.create(null);
    var days = [];
    var list = completions || [];
    for (var i = 0; i < list.length; i += 1) {
      var key = list[i];
      if (!isValidDateKey(key) || key > today || seen[key]) continue;
      seen[key] = true;
      days.push(key);
    }
    days.sort();
    return days;
  }

  function currentStreak(completions, today) {
    var end = today || dateKey();
    var days = datesOnOrBefore(completions, end);
    var checked = Object.create(null);
    for (var i = 0; i < days.length; i += 1) checked[days[i]] = true;

    var cursor = checked[end] ? end : shiftDateKey(end, -1);
    var count = 0;
    while (checked[cursor]) {
      count += 1;
      cursor = shiftDateKey(cursor, -1);
    }
    return count;
  }

  function bestStreak(completions, today) {
    var days = datesOnOrBefore(completions, today || dateKey());
    var best = 0;
    var run = 0;
    var previous = null;
    for (var i = 0; i < days.length; i += 1) {
      var day = days[i];
      if (previous && day === shiftDateKey(previous, 1)) run += 1;
      else run = 1;
      if (run > best) best = run;
      previous = day;
    }
    return best;
  }

  // Oldest first, ending on today. The grid reads left to right.
  function recentDateKeys(today, count) {
    var keys = [];
    var total = count || 0;
    for (var offset = total - 1; offset >= 0; offset -= 1) {
      keys.push(shiftDateKey(today, -offset));
    }
    return keys;
  }

  return {
    dateKey: dateKey,
    isValidDateKey: isValidDateKey,
    shiftDateKey: shiftDateKey,
    currentStreak: currentStreak,
    bestStreak: bestStreak,
    recentDateKeys: recentDateKeys
  };
});
