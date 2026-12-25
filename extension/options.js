// Promtsal extension settings. Same storage rules as the website: the key is kept for this browser session
// unless the visitor asks to remember it, and it is checked before it is stored.
import "./engine.js";
import "./providers.js";

const P = globalThis.PS.providers;
const $ = (id) => document.getElementById(id);
const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String)) || key;
const { local, session } = chrome.storage;

document.documentElement.lang = chrome.i18n.getUILanguage();
for (const n of document.querySelectorAll("[data-i18n]")) n.textContent = t(n.dataset.i18n);
for (const n of document.querySelectorAll("[data-i18n-aria]")) n.setAttribute("aria-label", t(n.dataset.i18nAria));

function say(node, text, tone) {
  node.textContent = text;
  if (tone) node.dataset.tone = tone; else delete node.dataset.tone;
}
const chosen = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
const choose = (name, value) => { document.querySelector(`input[name="${name}"][value="${value}"]`).checked = true; };

// ---- which AI ----
let downloading = false;
async function showAi() {
  const device = chosen("ai") === "device";
  $("keyBox").hidden = $("modeBox").hidden = device;
  $("deviceBox").hidden = !device;
  if (!device) return;
  const state = downloading ? "downloading" : await P.deviceState();
  $("deviceBar").hidden = !downloading;
  $("deviceGet").hidden = downloading || (state !== "downloadable" && state !== "downloading");
  say($("deviceStatus"), t("device_" + state), state === "available" ? "ok" : state === "none" || state === "unavailable" ? "warn" : "");
}
for (const r of document.querySelectorAll('input[name="ai"]')) r.addEventListener("change", () => { local.set({ ai: chosen("ai") }); showAi(); });
$("deviceGet").addEventListener("click", async () => {
  downloading = true;
  $("deviceBar").value = 0;
  // Started before anything is awaited: Chrome only allows the download right after a click.
  const work = P.deviceDownload((x) => { $("deviceBar").value = x; });
  showAi();
  let failed = false;
  try { await work; } catch (e) { failed = true; }
  downloading = false;
  await showAi();
  if (failed) say($("deviceStatus"), t("device_failed"), "error");
});

// ---- the key ----
const readKey = async () => (await session.get("key")).key || (await local.get("key")).key || "";
async function storeKey(key, remember) {
  await (remember ? local : session).set({ key });
  await (remember ? session : local).remove("key");
}
$("save").addEventListener("click", async () => {
  const typed = $("key").value.trim();
  const key = typed || (await readKey());
  if (!key) { say($("keyStatus"), t("keyEmpty"), "warn"); return; }
  if (!P.validKey(key)) { say($("keyStatus"), t("keyShape"), "error"); return; }
  $("save").disabled = true;
  say($("keyStatus"), t("keyTesting"));
  try {
    await P.geminiModels(key);
    await storeKey(key, $("remember").checked);
    say($("keyStatus"), t("keyOk"), "ok");
  } catch (e) {
    const code = e && e.code;
    if (code === "bad_key" || code === "forbidden") say($("keyStatus"), t("err_" + code), "error");
    else { await storeKey(key, $("remember").checked); say($("keyStatus"), t("keyUntested"), "warn"); }
  } finally {
    $("save").disabled = false;
    showKey();
  }
});
$("remember").addEventListener("change", async () => { const key = await readKey(); if (key) storeKey(key, $("remember").checked); });
$("forget").addEventListener("click", async () => {
  await Promise.all([local.remove("key"), session.remove("key")]);
  say($("keyStatus"), t("keyGone"), "ok");
  showKey();
});
/** The saved key is never put back into the page; the box only says that there is one. */
async function showKey() {
  const has = !!(await readKey());
  if (has || !$("key").value) $("key").value = "";
  $("key").placeholder = has ? t("keySaved") : "AIza…";
  $("forget").hidden = !has;
}

// ---- mode and rules ----
for (const r of document.querySelectorAll('input[name="mode"]')) r.addEventListener("change", () => local.set({ mode: chosen("mode") }));
let timer = 0;
$("rules").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => local.set({ rules: $("rules").value.slice(0, 2000) }), 300); });

const saved = await local.get(["ai", "mode", "rules", "key"]);
choose("ai", saved.ai === "device" ? "device" : "gemini");
choose("mode", saved.mode === "clean" ? "clean" : "boost");
$("rules").value = typeof saved.rules === "string" ? saved.rules : "";
$("remember").checked = !!saved.key;
await Promise.all([showAi(), showKey()]);
document.body.dataset.ready = "1";
