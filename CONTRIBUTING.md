# Contributing

Thanks for helping with Habit Streak Tracker. The app is plain HTML, CSS, and JavaScript. There is no build step and no packages to install.

## Run it locally

Open `index.html` in a browser.

The installable app needs HTTP. Service workers do not run on a `file://` page. From the project folder:

```bash
python3 -m http.server
```

Then open the URL the server prints (usually `http://localhost:8000/`).

## Tests

```bash
node --test
```

`streak.test.js` checks the date and streak rules. Update it when you change `streak.js`.

## Pull requests

- Keep the change focused, and say what you tested.
- Leave the project dependency-free and easy to read.
- Match the style of the file you edit.
- If you change streak behavior, update `streak.test.js` and make sure `node --test` passes.
- Leave names, email addresses, and other personal details out of the diff.
