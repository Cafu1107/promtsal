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
```

## Ground rules

- **Never render HTML from strings.** Use `textContent` and DOM nodes. `innerHTML`, `eval` and inline scripts are blocked by the CSP and by the checks.
- **Every interface string goes in `web/js/i18n.js`** in every language (`tr`, `en`, `de`, `es`). The checks fail if a key or a `{placeholder}` is missing.
- **Adding a language** takes a string table and a row in `PS.UI_LANGS` (`i18n.js`), templates, an example and a name in `LANG_NAMES` (`engine.js`), and a button in both language controls (`index.html`). Word lists for the health check are optional. Corrections from native speakers are very welcome.
- **Don't add network destinations or third-party files** (CDNs, analytics, hosted fonts). Each one needs a CSP change, a note in `SECURITY.md`, and an update to the CSP check.
- **Pin new GitHub Actions to a full commit SHA** with the version in a comment; the checks fail otherwise.
- **The model must not invent facts.** Changes to the instructions in `web/js/engine.js` should keep the "ask instead of guessing" rule.

## Project layout

| Path | What it is |
| --- | --- |
| `web/index.html` | Page markup and CSP |
| `web/app.css` | Styles (light and dark) |
| `web/fonts/` | Self-hosted fonts and their OFL licenses |
| `web/js/i18n.js` | Interface strings in all languages |
| `web/js/engine.js` | Model instructions, reply parsing, diff, health check, prices, templates |
| `web/js/providers.js` | Gemini (browser to Google) and Claude (claude.ai artifact) calls |
| `web/js/app.js` | Interface |
| `tests/` | Engine tests (`node:test`) |
| `scripts/check.mjs` | i18n and security checks |
| `scripts/build-artifact.mjs` | Builds `dist/promtsal.html` for claude.ai |
