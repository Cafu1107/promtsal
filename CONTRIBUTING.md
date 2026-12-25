# Contributing

Thanks for helping. Promtsal is plain HTML, CSS and JavaScript with no dependencies and no build step for the site.

## Run it locally

```bash
cd web
python -m http.server 8000   # or: npx serve .
```

Open http://localhost:8000 and enter a Gemini API key in Settings.

## Before you open a pull request

```bash
node --test "tests/*.test.mjs"   # engine tests
node scripts/check.mjs          # i18n parity, CSP rules, secret scan
node scripts/build-artifact.mjs # the claude.ai single-file build still works
node scripts/build-extension.mjs # dist/extension, load it with "Load unpacked" in chrome://extensions
```

If you changed the interface, run the browser tests too (accessibility, keyboard, narrow screens). They need a few test tools; the site and the extension still have no dependencies:

```bash
npm ci
npx playwright install chromium   # once
npm run test:browser
```

## Ground rules

- **Never render HTML from strings.** Use `textContent` and DOM nodes. `innerHTML`, `eval` and inline scripts are blocked by the CSP and by the checks.
- **Every interface string goes in `web/js/i18n.js`** in every language (`tr`, `en`, `de`, `es`). The checks fail if a key or a `{placeholder}` is missing.
- **The extension's strings** are in `extension/_locales/`, in the same four languages. The part that runs in web pages (`content.js`) never touches the key, the storage or the network; the checks fail if it does.
- **Adding a language** takes a string table and a row in `PS.UI_LANGS` (`i18n.js`), templates, an example and a name in `LANG_NAMES` (`engine.js`), and a button in both language controls (`index.html`). Word lists for the health check are optional. Corrections from native speakers are very welcome.
- **Don't add network destinations or third-party files** (CDNs, analytics, hosted fonts). Each one needs a CSP change, a note in `SECURITY.md`, and an update to the CSP check.
- **Pin new GitHub Actions to a full commit SHA** with the version in a comment; the checks fail otherwise.
- **The model must not invent facts.** Changes to the instructions in `web/js/engine.js` should keep the "ask instead of guessing" rule.
- **Chrome's built-in model is tried by hand.** The browser tests fake it, because the real one is a 4 GB download. If you change its instructions (`DEVICE_…` in `engine.js`), try a dozen messy prompts in a real Chrome and look for things the author never asked for.
- **Everything must work with a keyboard and a screen reader.** Colour is never the only sign of something, a deleted row passes the focus on, and results are announced through `announce()` in `web/js/app.js`.

## Project layout

| Path | What it is |
| --- | --- |
| `web/index.html` | Page markup and CSP |
| `web/app.css` | Styles (light and dark) |
| `web/fonts/` | Self-hosted fonts and their OFL licenses |
| `web/js/i18n.js` | Interface strings in all languages |
| `web/js/engine.js` | Model instructions, reply parsing, diff, health check, prices, templates |
| `web/js/providers.js` | Gemini (browser to Google), the model built into Chrome, and Claude (claude.ai artifact) calls |
| `web/js/app.js` | Interface |
| `extension/` | Browser extension: `background.js` (key and model), `content.js` (button and panel in the page), `options.*` (settings) |
| `tests/` | Engine tests (`node:test`), and browser tests in `tests/browser/` (Playwright, axe) |
| `scripts/check.mjs` | i18n and security checks |
| `scripts/build-artifact.mjs` | Builds `dist/promtsal.html` for claude.ai |
| `scripts/build-extension.mjs` | Builds `dist/extension` from `extension/` and the website's `engine.js` and `providers.js` |
