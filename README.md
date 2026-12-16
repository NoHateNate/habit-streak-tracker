# Habit Streak Tracker

Check a habit off each day and keep the streak going, right in your browser.

Privacy: runs 100% in your browser. No account, no tracking, and your data never leaves your device. Anything saved is stored only in this browser.

## Live demo

<https://nohatenate.github.io/habit-streak-tracker/>

![Habit Streak Tracker on a desktop, with Read 20 minutes, Drink water, and Walk and their recent check-ins](docs/desktop.png)

![Habit Streak Tracker on a phone, with Read 20 minutes, Drink water, and Walk and their recent check-ins](docs/mobile.png)

## Features

- Add a habit, rename it, or delete it
- Mark today done, and undo it
- See the current streak and the best streak
- Scan the last 7 or 30 days, and fix a day you missed
- Save automatically in this browser
- Export and import a JSON backup
- Works on a phone or a desktop, in light or dark, and remembers which you pick
- Installs on a home screen, and works offline after the first visit

Dates follow your local time zone. Just after midnight is a new day. If today is not checked yet, yesterday still counts. A day you skip, once it is over, ends the current streak. The best streak stays.

## Use it

Open `index.html` in a browser, or use the hosted site:

<https://nohatenate.github.io/habit-streak-tracker/>

To install it on a home screen, open the hosted site and choose **Install app** or **Add to Home Screen** in the browser menu.

1. Type a habit and add it. Press **N** outside a text field to focus **New habit**. Uncheck **N shortcut** to turn it off in this browser.
2. Press **Mark today done** when you follow through. Press it again to undo.
3. Come back tomorrow. The squares show older days too. Select one to check or uncheck it.
4. Switch between **7 days** and **30 days**.
5. **Export** downloads a backup. **Import** replaces the habits in this browser with that file.

A backup looks like this:

```json
{
  "version": 1,
  "habits": [
    {
      "id": "example",
      "name": "Morning walk",
      "completions": ["2026-12-01", "2026-12-02"]
    }
  ]
}
```

Dates are `YYYY-MM-DD` in your local time zone.

## Privacy

Habits stay in your browser (`localStorage`, under the key `habit-streak-tracker`). The app does not send them anywhere. Export a JSON file if you want a copy. Clearing site data, or using a private window, removes habits that were not exported.

## Tech

HTML, CSS, and JavaScript. No framework, no build step, and no dependencies. `streak.js` holds the date and streak rules. `app.js` is the page. `theme.css` and `theme.js` are the shared look: light and dark follow the system, and the header button stores a choice in this browser under the key `theme`. Habits stay under `habit-streak-tracker`.

Inter is a Latin subset, self-hosted as `fonts/inter-latin.woff2`. The SIL Open Font License is in [fonts/OFL.txt](fonts/OFL.txt).

Check the streak rules with Node (nothing to install):

```bash
node --test
```

A push to `main` publishes the site with GitHub Pages.

## Contribute

Issues and pull requests are welcome.

1. Fork the repo and edit the files at the root. There is no build step.
2. Open `index.html` in a browser and try the change.
3. If you change streak behavior, update `streak.test.js` and run `node --test`.

Please keep the project dependency-free and easy to read. More detail is in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
