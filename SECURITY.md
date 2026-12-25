# Security

## How Promtsal handles your API key

Promtsal is a static site with no server of its own.

- Your Gemini API key is sent only to `generativelanguage.googleapis.com`, straight from your browser, in the `x-goog-api-key` header. It never goes in a URL, and requests carry no cookies.
- By default the key lives in `sessionStorage` and is gone when you close the tab. It goes to `localStorage` only if you tick **Remember on this device**. **Delete key** and **Delete all local data** in Settings remove it. Text that doesn't look like a key (spaces, line breaks, wrong length) is rejected before it is stored.
- When the Settings dialog closes, the key is cleared from the page's input field.
- **Shared address.** Every project under `cankaragoz11.github.io` counts as the same site to a browser, so a script on any of them could read a key you chose to remember. All of them are written by the same author and none reads it. If you don't want to rely on that, leave **Remember on this device** off, delete the key when you are done, or use the model built into Chrome.
- If an error message from Google contains the key, it is masked before it is shown. Requests refuse redirects, so the key can't follow one to another host.
- Requests to Google send only the site's origin (`https://cankaragoz11.github.io/`) as `Referer`, never the page path. Google needs it to honour a key's **Websites** restriction.
- Each answer is capped at 16,384 output tokens so a runaway reply can't run up a bill on a paid key.

## The model built into Chrome

If you choose **This computer** in Settings, no key is used and Promtsal sends nothing over the network. The text goes to [Chrome's Prompt API](https://developer.chrome.com/docs/ai/prompt-api), which runs the model on your computer. Promtsal never starts the model download by itself, only when you press the button.

## The browser extension

- **The site you are on never gets the key.** The key is kept in the extension's own storage, closed to the part that runs inside web pages. Only the extension's background part knows it and talks to Google. By default the key is gone when Chrome closes.
- **Nothing is read without a press.** The text is read when you press the button, the menu entry or the shortcut. It is written to the box only when you press **Use it**.
- **The panel is closed to the page.** It sits in a closed shadow root, and only real clicks count, so a page's script can't read the result or press the buttons. Once you press **Use it**, the site can read the text, as with anything you type there.
- **Few permissions.** Standing access covers `chatgpt.com`, `claude.ai`, `gemini.google.com` and the Gemini API. On any other site it gets access to one tab, for the click that asked for it. It loads no code from the internet, and its own pages have the same strict Content Security Policy as the website.
- **A "Websites" restriction doesn't work here**, because an extension isn't a website. Use a separate key for it and restrict that key to the Gemini API.
- A page could still hide the button under something else to trick you into pressing it. That would send the text in the box to Gemini with your key; the key itself stays hidden.

## How the page protects itself

- **No third parties.** Fonts are self-hosted. The only other host the page can reach is the Gemini API. No analytics, no cookies, no tracking.
- **Content Security Policy** (meta tag): `default-src 'none'`; scripts, styles and fonts only from the site itself; `connect-src` only the Gemini API; no inline scripts, no `eval`, `base-uri`/`form-action`/`object-src` set to `'none'`.
- **Trusted Types** are required and no policy may be created (`trusted-types 'none'`). The code never uses `innerHTML`; model output and stored data are rendered as text and can't run scripts.
- **Clickjacking guard.** GitHub Pages can't send `X-Frame-Options` or `frame-ancestors`, so the page refuses to run inside another site's frame and offers a link to open it in its own tab.
- **History is optional.** Prompts can be sensitive. Turning off **Keep history and the draft** deletes what is stored and stops saving.

## How the repository is protected

- `scripts/check.mjs` enforces all of the above (CSP rules, no `innerHTML`/`eval`, header-only key, origin-only Referer, key format, frame guard, SHA-pinned actions) and scans the repository for committed keys. CI runs it before every deploy.
- `tests/browser/security.spec.mjs` attacks the page in a real browser before every deploy: hostile model answers, stored data, history files, share links, error messages, redirects and frames. It also checks that the key goes to one host, in one header. The same tests can run against the live site.
- `tests/browser/extension.spec.mjs` does the same for the extension, and `scripts/check.mjs` fails if it asks for a new permission.
- GitHub Actions are pinned to full commit SHAs, workflow tokens are read-only by default, and only the deploy job may write to Pages. Dependabot proposes action updates.
- Secret scanning with push protection, CodeQL code scanning and Dependabot alerts are on. The `main` branch can't be force-pushed or deleted.

## Recommendations for users

- Create a key in [Google AI Studio](https://aistudio.google.com/apikey) just for Promtsal.
- In Google Cloud Console, add a **Websites** restriction to the key so it only works on `https://cankaragoz11.github.io/*`.
- On the free tier, Google may use what you send to improve its products. Don't send passwords, personal data or secrets.

## Reporting a vulnerability

Please report security problems privately through [GitHub's private vulnerability reporting](https://github.com/cankaragoz11/promtsal/security/advisories/new) rather than a public issue. I'll reply as soon as I can.
