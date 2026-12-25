<div align="center">

<img src="docs/banner.svg" alt="Promtsal: messy prompt in, clear prompt out" width="100%">

**Promtsal turns a messy prompt into a clear one. It cuts the filler, fixes the sentences, and asks you about missing details instead of guessing them.**

[![Open Promtsal](https://img.shields.io/badge/Open_Promtsal-2450c0?style=for-the-badge&logo=googlechrome&logoColor=white)](https://cankaragoz11.github.io/promtsal/)

[![Check and deploy](https://github.com/cankaragoz11/promtsal/actions/workflows/pages.yml/badge.svg)](https://github.com/cankaragoz11/promtsal/actions/workflows/pages.yml)
[![Release](https://img.shields.io/github/v/release/cankaragoz11/promtsal)](https://github.com/cankaragoz11/promtsal/releases/latest)
[![License: MIT](https://img.shields.io/github/license/cankaragoz11/promtsal)](LICENSE)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e?logo=javascript&logoColor=black)
![No server](https://img.shields.io/badge/server-none-16674a)

English · [Türkçe](README.tr.md)

</div>

![Promtsal with an example prompt: health check with underlined filler words, the improved prompt, what changed, and three clarifying questions](docs/screenshots/desktop-en.png)

## Quick start

1. Open **[cankaragoz11.github.io/promtsal](https://cankaragoz11.github.io/promtsal/)**.
2. Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) and paste it in **Settings**. No key? In Chrome on a computer, choose **This computer** there instead ([what it can do](#faq)).
3. Paste your prompt and press **Fix it** (or <kbd>Ctrl</kbd> + <kbd>Enter</kbd>).

## Features

| ✂️ Clean up or strengthen | ❓ Asks, doesn't guess | 🩺 Prompt health |
| --- | --- | --- |
| **Clean up** fixes typos, filler and repetition and adds nothing. **Strengthen** also restructures the prompt for the target AI. | Missing details come back as questions with suggested answers. Answer them and the prompt is rewritten with your answers. | A local check, with no API call, underlines filler, vague and repeated words as you type and gives a 0–100 score. |
| 🎯 **Targets** | 🔍 **Every change visible** | 🔐 **Your key stays with you** |
| General, chat assistants, coding agents (Claude Code, Cursor, Codex), system prompts, and image, video and music generators (Midjourney, Veo, Sora, Suno and more). | The Changes tab strikes through removed words and highlights added ones. A short list says what changed and why. | There is no server. The key goes from your browser straight to Google and is kept only for the session unless you choose to remember it. |
| 📋 **Templates and rules** | 💰 **Tokens and cost** | 🌐 **Four languages** |
| Built-in templates (bug, feature, code review, summary, email, comparison, system prompt, image, video, song) plus your own. Standing rules apply to every fix. | An estimate before you send, and the real token usage and cost after. | Interface, templates and prompt health in English, Turkish, German and Spanish. Output in the original language or translated into any of the four. |

**Accessibility:** everything works from the keyboard, results are announced to screen readers, and Windows contrast themes are followed. Automated browser tests check this on every push.

Also: **Compare** writes the prompt in the other mode and shows both versions side by side, **Link** shares a prompt without a server, and the page can be installed as an app.

## Browser extension

The same tool, right where you type. On **ChatGPT, Claude and Gemini** a small **Fix prompt** button sits above the message box. Press it, check the result, answer the questions if there are any, and **Use it** puts the text in the box. On any other site, select the text, right-click and choose Promtsal, or press <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>.

![The Promtsal panel above Gemini's message box: the fixed prompt, what changed, and buttons to try again, copy or use it](docs/screenshots/extension-en.png)

- It reads the text only when you ask, and writes to the box only when you press **Use it**.
- The key stays in the extension's own storage. The site you are on can't see the key or the panel.
- It works with your Gemini key or with the model built into Chrome, in the same four languages.

It isn't in the Chrome Web Store, so it takes a minute to install in Chrome, Edge or another Chromium browser:

1. Download **[promtsal-extension.zip](https://github.com/cankaragoz11/promtsal/releases/latest/download/promtsal-extension.zip)** and extract it to a folder you will keep. The browser runs it from there.
2. Open `chrome://extensions` (`edge://extensions` in Edge) and turn on **Developer mode**.
3. Press **Load unpacked** and choose the folder that has `manifest.json` in it. The settings open; add your key there or choose **This computer**.

It doesn't update itself. For a new version, replace the files in the folder and press the reload arrow on the extensions page.

## Screenshots

| Changes view | Phone, dark theme | Settings |
| --- | --- | --- |
| ![The Changes tab: removed words struck through in red, added words highlighted in green](docs/screenshots/diff-en.png) | ![Promtsal on a phone in dark theme](docs/screenshots/mobile-dark.png) | ![Settings with the Gemini key, model choice and personal rules](docs/screenshots/settings-en.png) |

## Privacy and security

- **No server, no tracking, no third parties.** Promtsal is a static page on GitHub Pages with self-hosted fonts. Prompts and the key go only to `generativelanguage.googleapis.com`, or nowhere at all if you use the model built into Chrome.
- **The key is yours.** It lives in `sessionStorage` and disappears when you close the tab. It moves to `localStorage` only if you tick **Remember on this device**. One click deletes it. Keys restricted to this website work, because Google gets the site's origin (never the path).
- **Locked-down page.** A strict Content Security Policy allows no other network destination, no inline scripts and no `eval`. Trusted Types are enforced and nothing is rendered as HTML. The page refuses to run inside another site's frame.
- **Share links stay off the server.** **Link** packs the prompt into the part of the address after `#`, which browsers do not send. Anyone who has the link can read the prompt, so treat it like the text itself.
- **History is optional.** Turn off **Keep history and the draft** in Settings and nothing you type is stored. To move it to another browser, export it as a file from the History panel.
- **Checked on every push.** CI runs the tests and security checks and scans for leaked keys before deploying. Actions are pinned to commit SHAs; CodeQL and secret scanning watch the repository.

Details and how to report a problem: [SECURITY.md](SECURITY.md).

## FAQ

<details>
<summary><b>Is it free?</b></summary>

Promtsal is free. The Gemini API has a free tier with daily limits, which is usually enough for prompt editing. If you use a paid key, the page shows an estimate before you send and the real cost after, using Google's published prices (they were last checked on 2026-12-23 and may change).
</details>

<details>
<summary><b>Can I use it without a key?</b></summary>

Yes, in Chrome 148 or newer on a computer. Choose **This computer** in Settings and Promtsal uses [the model built into Chrome](https://developer.chrome.com/docs/ai/prompt-api). It is free, and Chrome says nothing you type is sent to Google or anyone else.

- Chrome downloads the model once, about 4 GB. It needs 22 GB of free disk space, and a graphics card with more than 4 GB of memory or 16 GB of RAM.
- It works with English, German and Spanish prompts. It doesn't support Turkish yet.
- It is much smaller than Gemini, so it only cleans up. When we asked it to strengthen prompts, it made up requirements.
</details>

<details>
<summary><b>What does Google do with my prompts?</b></summary>

On the **free tier**, Google says it may use what you send to improve its products. On the paid tier it doesn't. Don't send passwords, personal data or secrets either way.
</details>

<details>
<summary><b>It says my key is invalid or blocked.</b></summary>

Check that you copied the whole key from AI Studio. If you added a **Websites** restriction in Google Cloud Console, it must include `https://cankaragoz11.github.io/*`.
</details>

<details>
<summary><b>Can I use Claude or OpenAI instead?</b></summary>

The website uses Gemini or the model built into Chrome. The same code also builds into a single-file page for claude.ai (`node scripts/build-artifact.mjs`). Opened there, it uses Claude through your claude.ai account and needs no key.
</details>

<details>
<summary><b>For developers</b></summary>

No dependencies and no build step for the site.

```bash
cd web && python -m http.server 8000   # open http://localhost:8000
node --test "tests/*.test.mjs"         # engine tests
node scripts/check.mjs                 # i18n parity, CSP rules, secret scan
node scripts/build-artifact.mjs        # dist/promtsal.html for claude.ai
node scripts/build-extension.mjs       # dist/extension for Chrome
```

The project layout and ground rules are in [CONTRIBUTING.md](CONTRIBUTING.md).
</details>

## Contributing

Bug reports and ideas are welcome in [Issues](https://github.com/cankaragoz11/promtsal/issues). For code, read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

[MIT](LICENSE). Fonts (Bricolage Grotesque, Instrument Sans, IBM Plex Mono) are self-hosted under the [SIL Open Font License 1.1](web/fonts/).
