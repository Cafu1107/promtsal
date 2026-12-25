# Changelog

All notable changes to Promtsal. The live site is always the latest `main`: https://cankaragoz11.github.io/promtsal/

## Unreleased

## 1.6.0 - 2026-12-25

### Added
- **Browser extension** for Chrome, Edge and other Chromium browsers. A **Fix prompt** button sits above the message box of ChatGPT, Claude and Gemini; on other sites it is in the right-click menu and on Alt+Shift+P.
  - The result, the list of changes and the questions open in a small panel. Nothing is written to the box until you press **Use it**, and Ctrl+Z brings the old text back.
  - It uses your Gemini key or the model built into Chrome, and is in English, Turkish, German and Spanish.
  - The site you are on can't see the key, the panel or its buttons.

### Fixed
- The model built into Chrome answered in the interface language instead of the prompt's own: a German prompt came back in English when the page was in English. With the fix, all nine prompts we tried on the real model kept their language; before it, none did.

## 1.5.0 - 2026-12-25

### Added
- **Use it without a key** (website only). In Settings, choose **This computer** and Promtsal uses the model built into Chrome 148 and newer. It is free and the text never leaves the computer. Chrome downloads the model once, about 4 GB, and only after you press the button.
  - It works with English, German and Spanish prompts. Chrome's model does not support Turkish yet, so Turkish text is refused with an explanation instead of being sent to a model that doesn't know it.
  - It only cleans up. In our trials the small model invented requirements as soon as it was asked to strengthen a prompt, so **Strengthen** stays with Gemini.

### Security
- Some error messages from Google name the key they are about. The page showed such a message as it came; the key is now replaced with dots.
- Requests to Google refuse redirects, so the key can't be carried along to another address. The page's security policy already blocked this; now the request does too.
- The key is cleared from the Settings field the moment the dialog closes.
- Twelve attack tests run in a real browser on every push: hostile answers, history files, links, errors, redirects and frames.

### Fixed
- When a model forgot to close the prompt section, the list of changes ended up inside the prompt.

## 1.4.0 - 2026-12-24

### Accessibility
- **Keyboard:** each group of options and the result tabs are one Tab stop; the arrow keys, Home and End move inside them.
- **Screen readers** are told when the result is ready and how many questions it has, when text was copied, and when a delete button wants a second press.
- **Keyboard focus is no longer lost** after fixing a prompt, deleting an entry or template, or opening one from the history.
- Prompts are read in the voice of their own language, the input box carries its health check result, and every delete button says what it deletes.
- Added words are underlined as well as green, input boxes have a clearer border, buttons are taller on touch screens, and the page follows "increase contrast" and Windows contrast themes.
- The Changes tab names removed and added words in German and Spanish too; it said "deleted" and "added" in English.

## 1.3.0 - 2026-12-24

### Added
- **German and Spanish interface**, with templates, the first-visit example and the model's notes in the same language. The first visit picks the browser's language.
- **German and Spanish output**: a prompt in any language can be rewritten in them.
- **Prompt health in German and Spanish.** The check recognises the language of the text and looks for that language's own filler, vague and polite words, so German "also" is flagged but English "also" is not.

### Fixed
- History search found nothing when the text had a capital "I" ("i want" did not match "I want").
- Prompt health listed "I was wondering" as "ı was wondering".
- The prompt health bar no longer sticks out of its box on narrow phones.

## 1.2.0 - 2026-12-23

### Added
- **Compare two versions.** After a fix, one button writes the same prompt in the other mode (Clean up or Strengthen) and shows both side by side. The one you pick goes to the history.
- **Share a prompt as a link** (website only). The text is compressed into the part of the address after `#`, which browsers never send to a server. Opening such a link puts the prompt in the input box, with Undo, and clears it from the address bar. Links are limited to 8,000 characters.
- **Installable.** Promtsal can be added to the home screen or desktop as an app. It has no service worker and no Android share target on purpose: the first would mean loosening Trusted Types, the second would send the shared text to the host as part of the address.

## 1.1.0 - 2026-12-23

### Added
- **Three new targets:** Video (Veo, Sora, Kling, Runway), Music (Suno, Udio) and System prompt (custom GPTs, Claude projects, agents). Each has its own rules and a ready template. Video and music prompts are no longer asked for an output format.
- **History search** once there are four or more entries (Turkish-aware, matches input and result).
- **History export and import** as a JSON file (website only). Imported entries are validated like stored ones; duplicates are skipped.

### Improved
- Screen readers now hear where each change in the diff starts and ends ("deleted: …", "added: …", in the UI language).

### Maintenance
- Gemini prices rechecked on 2026-12-23 (unchanged). The checks warn when prices are more than 90 days old.
- Engine tests moved to `node:test` (`tests/`), with new cases for replies cut off by the token limit and malformed question lines. `scripts/check.mjs` keeps the i18n, CSP and secret checks.
- actions/setup-node 7.2.0.

## 1.0.1 - 2026-10-15

Security update.

- Keys restricted to this website now work: requests to Google carry the site's origin (never the path) as `Referer`.
- Text that is not key-shaped is rejected instead of saved.
- No third parties: fonts are self-hosted with their SIL OFL licenses.
- Stricter CSP (`style-src`/`font-src 'self'`, `trusted-types 'none'`), a clickjacking guard, optional history, model id validation, a 16,384 output-token cap.
- CI: SHA-pinned actions, least privilege, Dependabot, CodeQL; 30 checks.

## 1.0.0 - 2026-10-15

First release: clean up or strengthen a prompt with your own Gemini key, word diff, local health check, questions instead of guesses, templates, history, token and cost estimate.
