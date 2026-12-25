// Promtsal extension, background part. The only place that knows the API key and talks to a model.
// The page a prompt is typed in never gets the key: content.js sends text here and gets text back.
// engine.js and providers.js are the website's own files, copied in by scripts/build-extension.mjs.
import "./engine.js";
import "./providers.js";

const { engine: E, providers: P } = globalThis.PS;
const MAX_CHARS = 40000;
const CHAT_SITES = ["chatgpt.com", "claude.ai", "gemini.google.com"];

// Chrome lets content scripts read storage.local unless told otherwise. The key may be in there.
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

const uiLang = () => {
  const code = chrome.i18n.getUILanguage().slice(0, 2);
  return ["tr", "en", "de", "es"].includes(code) ? code : "en";
};
async function settings() {
  const [local, session] = await Promise.all([chrome.storage.local.get(["ai", "mode", "rules", "key"]), chrome.storage.session.get("key")]);
  return {
    ai: local.ai === "device" ? "device" : "gemini",
    mode: E.MODES.includes(local.mode) ? local.mode : "boost",
    rules: typeof local.rules === "string" ? local.rules : "",
    key: session.key || local.key || "",
  };
}

// ---------------------------------------------------------------------------
// One port per open panel. Closing the panel disconnects it, which stops the model.
// ---------------------------------------------------------------------------
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
function cleanAnswers(list) {
  return (Array.isArray(list) ? list : []).slice(0, 12)
    .map((a) => ({ q: str(a && a.q, 500), a: str(a && a.a, 1000).trim() })).filter((a) => a.q && a.a);
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "fix" || !port.sender || port.sender.id !== chrome.runtime.id) { port.disconnect(); return; }
  let ctl = null, open = true;
  const send = (m) => { if (open) port.postMessage(m); };
  port.onDisconnect.addListener(() => { open = false; if (ctl) ctl.abort(); });
  port.onMessage.addListener(async (m) => {
    if (!m || m.type !== "run") return;
    if (ctl) ctl.abort();
    const mine = (ctl = new AbortController());
    const say = (x) => { if (mine === ctl) send(x); };
    try {
      await run(m, port.sender, mine.signal, say);
    } catch (e) {
      const code = (e && e.code) || "generic";
      if (code !== "cancelled") say({ type: "error", code, msg: str(e && e.message, 200) });
    }
  });
});

async function run(m, sender, signal, say) {
  const input = typeof m.text === "string" ? m.text.trim() : "";
  if (!input) return say({ type: "error", code: "empty" });
  if (input.length > MAX_CHARS) return say({ type: "error", code: "prompt_too_large" });
  const s = await settings();
  const device = s.ai === "device";
  const mode = device ? "clean" : E.MODES.includes(m.mode) ? m.mode : s.mode;
  say({ type: "start", mode, device });

  const langs = device ? E.deviceLangs({ input, lang: "same", uiLang: uiLang() }) : null;
  if (device) {
    if (!langs) return say({ type: "error", code: "device_lang", setup: true });
    // The download has its own button in the settings; it never starts from here.
    if (await P.deviceState() !== "available") return say({ type: "error", code: "device_setup", setup: true });
  } else if (!P.validKey(s.key)) {
    return say({ type: "error", code: "need_key", setup: true });
  }

  let host = "";
  try { host = new URL(sender.url).hostname; } catch (e) { /* no address: treated as any other site */ }
  const req = E.buildRequest({
    input, mode, device, rules: s.rules,
    target: CHAT_SITES.includes(host) ? "chat" : "general",
    lang: "same",
    uiLang: langs ? langs.notes : uiLang(),
    prev: str(m.prev, MAX_CHARS),
    answered: cleanAnswers(m.answered),
  });
  const onText = (text) => { const p = E.parse(text, false); if (p.prompt) say({ type: "text", prompt: p.prompt }); };
  const res = device
    ? await P.deviceRun({ system: req.system, user: req.user, langs, signal, onText })
    : await P.geminiRun({ key: s.key, model: E.DEFAULT_MODELS[mode], system: req.system, user: req.user, signal, onText });
  const p = E.parse(res.text, true);
  if (!p.prompt) return say({ type: "error", code: "empty_completion" });
  say({ type: "done", prompt: p.prompt, changes: p.changes, questions: p.questions.map(({ q, options }) => ({ q, options })), truncated: res.truncated });
}

// ---------------------------------------------------------------------------
// Ways in: the button on the chat sites (content.js), the right-click menu, the shortcut
// ---------------------------------------------------------------------------
chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({ id: "fix", title: chrome.i18n.getMessage("menu"), contexts: ["selection", "editable"] }));
  if (reason === "install") chrome.runtime.openOptionsPage();
});
/** The click gives access to this one tab, this one time (activeTab); there is no standing access to other sites. */
async function openPanel(tab, frameId) {
  if (!tab || !tab.id) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frameId || 0] }, files: ["content.js"] });
    await chrome.tabs.sendMessage(tab.id, { type: "open" }, { frameId: frameId || 0 });
  } catch (e) { /* a page extensions may not touch, such as chrome:// or the Web Store */ }
}
chrome.contextMenus.onClicked.addListener((info, tab) => openPanel(tab, info.frameId));
chrome.commands.onCommand.addListener((name, tab) => { if (name === "fix") openPanel(tab, 0); });
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener((m, sender) => {
  if (sender.id === chrome.runtime.id && m && m.type === "settings") chrome.runtime.openOptionsPage();
});
