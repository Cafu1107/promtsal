# Changelog

All notable changes to Promtsal. The live site is always the latest `main`: https://cafu1107.github.io/promtsal/

## Unreleased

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
