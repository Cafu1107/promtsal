// Promtsal extension, page part: a small button at the message box and a panel with the result.
// - The text is read only when the visitor presses the button, the menu entry or the shortcut.
// - Nothing is written to the box until they press "Use it".
// - Everything sits in a closed shadow root, so the page can neither read the result nor press the buttons.
(() => {
  "use strict";
  if (globalThis.promtsalLoaded) return; // injected again by the menu or the shortcut
  globalThis.promtsalLoaded = true;

  const SITES = ["chatgpt.com", "claude.ai", "gemini.google.com"];
  const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String)) || key;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const button = (cls, text, onClick) => {
    const b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", (e) => { if (e.isTrusted) onClick(e); });
    return b;
  };

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .root {
      --sheet: #fff; --well: #f2f4f8; --ink: #17202c; --muted: #586374; --line: #d4dae2; --field: #7f8a9a; --pencil: #2450c0;
      --on-pencil: #fff; --del: #b13a2b; --warn: #7f5300; --warn-soft: #f9eed4;
      color: var(--ink); font: 14px/1.45 "Segoe UI", system-ui, -apple-system, sans-serif; color-scheme: light;
    }
    @media (prefers-color-scheme: dark) {
      .root { --sheet: #161b22; --well: #10151b; --ink: #e2e7ee; --muted: #97a2b1; --line: #2a323c; --field: #69748a; --pencil: #8eaefc;
        --on-pencil: #0e1217; --del: #ff9d8b; --warn: #eec36b; --warn-soft: #2f270f; color-scheme: dark; }
    }
    button, input, textarea { font: inherit; color: inherit; }
    button { cursor: pointer; }
    :focus-visible { outline: 2px solid var(--pencil); outline-offset: 2px; }
    .pill { position: fixed; z-index: 2147483646; display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 7px; border: 1px solid var(--line);
      border-radius: 14px; background: var(--sheet); font-size: 12.5px; font-weight: 600; box-shadow: 0 1px 4px rgb(0 0 0 / .14); }
    .pill:hover { border-color: var(--pencil); }
    .mark { width: 14px; height: 14px; fill: none; stroke: var(--pencil); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
    .panel { position: fixed; z-index: 2147483647; display: flex; flex-direction: column; width: min(440px, calc(100vw - 24px)); border: 1px solid var(--line);
      border-radius: 14px; background: var(--sheet); box-shadow: 0 10px 36px rgb(0 0 0 / .24); }
    .head { display: flex; align-items: center; gap: 8px; padding: 10px 10px 10px 14px; border-bottom: 1px solid var(--line); }
    .head strong { margin-right: auto; font-size: 15px; }
    .seg { display: flex; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: var(--well); }
    .seg button { padding: 5px 9px; border: 0; border-radius: 6px; background: none; color: var(--muted); font-size: 12.5px; }
    .seg button[aria-pressed="true"] { background: var(--sheet); color: var(--ink); box-shadow: 0 0 0 1px var(--line); }
    .x { width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; font-size: 18px; line-height: 1; }
    .x:hover, .plain:hover:not(:disabled) { background: var(--well); }
    .body { display: grid; grid-auto-rows: max-content; gap: 10px; padding: 12px 14px; overflow: auto; }
    .status { margin: 0; color: var(--muted); }
    .status:empty { display: none; }
    .status[data-tone="error"] { color: var(--del); }
    .status[data-tone="warn"] { color: var(--warn); }
    textarea { width: 100%; height: 150px; padding: 10px; border: 1px solid var(--field); border-radius: 8px; background: var(--well);
      font: 13px/1.55 ui-monospace, "Cascadia Mono", Consolas, monospace; resize: vertical; }
    /* As tall as the text, so that the changes and the questions below it can be seen. */
    @supports (field-sizing: content) { textarea { height: auto; min-height: 64px; max-height: 220px; field-sizing: content; } }
    h2 { margin: 0; font-size: 13px; }
    ul { margin: 4px 0 0; padding-left: 18px; color: var(--muted); font-size: 13px; }
    .ask { display: grid; gap: 10px; padding: 10px 12px; border-radius: 10px; background: var(--warn-soft); }
    .q { display: grid; gap: 6px; font-size: 13px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { padding: 4px 10px; border: 1px solid var(--field); border-radius: 14px; background: var(--sheet); font-size: 12.5px; }
    .chip[aria-pressed="true"] { border-color: var(--pencil); box-shadow: inset 0 0 0 1px var(--pencil); }
    input { width: 100%; padding: 7px 9px; border: 1px solid var(--field); border-radius: 8px; background: var(--sheet); }
    .foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--line); }
    .plain, .main { min-height: 34px; padding: 0 13px; border: 1px solid var(--line); border-radius: 8px; background: none; font-weight: 600; font-size: 13px; }
    .main { border-color: var(--pencil); background: var(--pencil); color: var(--on-pencil); }
    .foot button:disabled, .ask button:disabled { opacity: .5; cursor: default; }
    @media (forced-colors: active) { .seg button[aria-pressed="true"], .chip[aria-pressed="true"] { outline: 2px solid Highlight; } }`;

  let root = null;
  function mount() {
    if (root) return root;
    const host = document.createElement("div");
    host.id = "promtsal-extension";
    const shadow = host.attachShadow({ mode: "closed" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];
    root = el("div", "root");
    root.lang = chrome.i18n.getUILanguage();
    shadow.append(root);
    // Chat sites listen for typing anywhere on the page and pull it into their own box.
    for (const type of ["keydown", "keyup", "keypress", "input", "paste", "beforeinput"]) host.addEventListener(type, (e) => e.stopPropagation());
    document.documentElement.append(host);
    return root;
  }

  // ---------------------------------------------------------------------------
  // The message box: reading and writing
  // ---------------------------------------------------------------------------
  const isText = (n) => n instanceof HTMLTextAreaElement || (n instanceof HTMLInputElement && /^(text|search)$/.test(n.type));
  /** The editable element a node belongs to, or null. */
  function editorOf(n) {
    if (!(n instanceof Element)) return null;
    if (isText(n)) return n.readOnly || n.disabled ? null : n;
    if (!n.isContentEditable) return null;
    while (n.parentElement && n.parentElement.isContentEditable) n = n.parentElement;
    return n;
  }
  const tidy = (s) => s.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/[\u200b\ufeff]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  const squeeze = (s) => tidy(s).replace(/\s+/g, " ");
  /** Only the words: Gemini's box turns "- " and "1. " lines into real lists, whose markers are not text any more. */
  const words = (s) => tidy(s).replace(/^[ \t]*\d+[.)][ \t]+/gm, "").replace(/[^\p{L}\p{N}]+/gu, "");

  /** What to fix: the selection if `part` and there is one, otherwise the whole box. `ed` is null on read-only text. */
  function pick(ed, part) {
    if (ed && isText(ed)) {
      const from = ed.selectionStart, to = ed.selectionEnd;
      return part && to > from ? { ed, from, to, text: ed.value.slice(from, to) } : { ed, text: ed.value };
    }
    const sel = window.getSelection();
    if (part && sel && sel.rangeCount && !sel.isCollapsed) {
      const range = sel.getRangeAt(0).cloneRange();
      // Selected text outside the box is meant even while the box still has the focus; it cannot be replaced.
      return { ed: ed && ed.contains(range.commonAncestorContainer) ? ed : null, range, text: tidy(sel.toString()) };
    }
    return { ed, text: ed ? tidy(ed.innerText) : "" };
  }
  const textNow = (tg) => (isText(tg.ed) ? (tg.to ? tg.ed.value.slice(tg.from, tg.to) : tg.ed.value) : tidy(tg.range ? tg.range.toString() : tg.ed.innerText));

  function select(tg) {
    tg.ed.focus();
    if (isText(tg.ed)) { tg.ed.setSelectionRange(tg.from || 0, tg.to || tg.ed.value.length); return; }
    const range = tg.range || document.createRange();
    if (!tg.range) range.selectNodeContents(tg.ed);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /**
   * Writes like a person would (typing or pasting), so the site's editor notices and Ctrl+Z works.
   * Resolves to whether the box really holds the text afterwards.
   */
  async function write(tg, text) {
    const whole = !tg.range && !tg.to, want = words(text);
    const landed = () => {
      const now = words(isText(tg.ed) ? tg.ed.value : tg.ed.innerText);
      return whole ? now === want : now.includes(want);
    };
    select(tg);
    if (isText(tg.ed)) { document.execCommand("insertText", false, text); return landed(); }
    // Rich editors hear about the new selection a moment later. Too early, and they paste at the old cursor.
    await wait(60);
    // They turn pasted lines into their own paragraphs.
    const data = new DataTransfer();
    data.setData("text/plain", text);
    const taken = !tg.ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    if (!taken) document.execCommand("insertText", false, text);
    for (let i = 0; i < 6; i++) { if (landed()) return true; await wait(50); }
    return false;
  }

  // ---------------------------------------------------------------------------
  // The panel
  // ---------------------------------------------------------------------------
  let panel = null; // { box, close, place }
  function openPanel(tg) {
    if (panel) panel.close(false);
    const before = tg.ed;
    let port = null, busy = false, mode = "", device = false, answered = [], questions = [], warned = false;

    const box = el("section", "panel");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Promtsal");
    const head = el("div", "head");
    const seg = el("div", "seg");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", t("mode"));
    const modes = ["clean", "boost"].map((m) => {
      const b = button("", t(m), () => { if (m !== mode) { mode = m; answered = []; run(); } });
      b.dataset.mode = m;
      return b;
    });
    seg.append(...modes);
    const x = button("x", "×", () => close(true));
    x.setAttribute("aria-label", t("close"));
    head.append(el("strong", "", "Promtsal"), seg, x);

    const status = el("p", "status");
    status.setAttribute("role", "status");
    const setup = button("plain", t("openSettings"), () => chrome.runtime.sendMessage({ type: "settings" }));
    const out = el("textarea");
    out.setAttribute("aria-label", t("result"));
    out.spellcheck = false;
    out.addEventListener("input", syncButtons);
    const changesBox = el("div"), changes = el("ul");
    changesBox.append(el("h2", "", t("changes")), changes);
    const ask = el("div", "ask"), list = el("div", "ask-list");
    list.style.display = "grid";
    list.style.gap = "10px";
    const apply = button("main", t("apply"), () => {
      for (const q of questions) if (q.a.trim()) answered.push({ q: q.q, a: q.a.trim() });
      run(out.value);
    });
    ask.append(el("h2", "", t("questions")), list, apply);
    const body = el("div", "body");
    body.append(status, setup, out, changesBox, ask);

    const copy = button("plain", t("copy"), async () => {
      try {
        await navigator.clipboard.writeText(out.value);
        copy.textContent = t("copied");
        setTimeout(() => { copy.textContent = t("copy"); }, 1600);
      } catch (e) { out.focus(); out.select(); say(t("copyBlocked"), "warn"); }
    });
    const again = button("plain", t("again"), () => run());
    const use = button("main", t("use"), useIt);
    const foot = el("div", "foot");
    foot.append(again, copy, use);
    box.append(head, body, foot);

    function say(text, tone) {
      status.textContent = text;
      if (tone) status.dataset.tone = tone; else delete status.dataset.tone;
    }
    function syncButtons() {
      for (const b of modes) {
        b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
        b.hidden = device && b.dataset.mode !== "clean";
      }
      out.readOnly = busy;
      use.hidden = !tg.ed;
      use.disabled = copy.disabled = busy || !out.value.trim();
      again.disabled = busy;
      apply.disabled = busy || !questions.some((q) => q.a.trim());
    }
    function showQuestions(qs) {
      questions = qs.map((q) => ({ ...q, a: "" }));
      ask.hidden = !questions.length;
      list.replaceChildren(...questions.map((q) => {
        const wrap = el("div", "q"), label = el("label", "", q.q), input = el("input"), chips = el("div", "chips");
        input.type = "text";
        input.id = "q" + questions.indexOf(q);
        label.htmlFor = input.id;
        const set = (v) => {
          q.a = input.value = v;
          for (const c of chips.children) c.setAttribute("aria-pressed", String(c.textContent === v));
          syncButtons();
        };
        chips.append(...q.options.map((o) => button("chip", o, () => set(q.a === o ? "" : o))));
        input.addEventListener("input", () => set(input.value));
        wrap.append(label, ...(q.options.length ? [chips] : []), input);
        set("");
        return wrap;
      }));
    }

    function run(prev) {
      if (port) port.disconnect();
      busy = true;
      warned = false;
      setup.hidden = true;
      out.value = "";
      changesBox.hidden = true;
      showQuestions([]);
      say(t("thinking"));
      syncButtons();
      try { port = chrome.runtime.connect({ name: "fix" }); } catch (e) { fail("reload"); return; } // the extension was updated
      const mine = port;
      port.onDisconnect.addListener(() => { if (mine === port && busy) fail("generic"); });
      port.onMessage.addListener((m) => {
        if (mine !== port) return;
        if (m.type === "start") { mode = m.mode; device = m.device; syncButtons(); }
        else if (m.type === "text") { out.value = m.prompt; }
        else if (m.type === "error") fail(m.code, m.msg, m.setup);
        else if (m.type === "done") {
          busy = false;
          out.value = m.prompt;
          changes.replaceChildren(...m.changes.map((c) => el("li", "", c)));
          changesBox.hidden = !m.changes.length;
          showQuestions(m.questions);
          say(m.truncated ? t("truncated") : m.questions.length ? t("readyAsks") : t("ready"), m.truncated ? "warn" : "");
          syncButtons();
          place();
        }
      });
      port.postMessage({ type: "run", text: tg.text, mode, prev: prev || "", answered });
    }
    const KNOWN = ["empty", "need_key", "device_lang", "device_setup", "device_failed", "bad_key", "forbidden", "model_not_found", "rate_limited", "unavailable",
      "network", "refused", "empty_completion", "prompt_too_large", "reload"];
    function fail(code, msg, needsSetup) {
      busy = false;
      out.value = "";
      say(KNOWN.includes(code) ? t("err_" + code) : t("err_generic") + (msg ? " (" + msg + ")" : ""), "error");
      setup.hidden = !(needsSetup || code === "bad_key" || code === "forbidden");
      syncButtons();
      place();
    }

    async function useIt() {
      const text = out.value.trim();
      if (!tg.ed || !tg.ed.isConnected) { say(t("boxGone"), "warn"); return; }
      // The panel does not block the page, so the box may hold something new by now.
      if (!warned && squeeze(textNow(tg)) !== squeeze(tg.text)) { warned = true; say(t("boxChanged"), "warn"); return; }
      use.disabled = true;
      if (await write(tg, text)) { if (panel && panel.box === box) close(true); return; }
      say(t("boxRefused"), "warn");
      syncButtons();
    }

    function place() {
      const r = tg.ed && tg.ed.isConnected ? tg.ed.getBoundingClientRect() : null;
      const W = innerWidth, H = innerHeight, gap = 12;
      const s = { left: "auto", right: gap + "px", top: "auto", bottom: gap + "px", maxHeight: H - 2 * gap + "px" };
      if (r && r.width && r.bottom > 0 && r.top < H) {
        s.right = Math.max(gap, Math.min(W - box.offsetWidth - gap, W - r.right)) + "px";
        const above = r.top - 2 * gap, below = H - r.bottom - 2 * gap;
        if (above >= 260 || above >= below) { s.bottom = Math.min(H - gap - 160, H - r.top + gap) + "px"; s.maxHeight = Math.max(200, above) + "px"; }
        else { s.bottom = "auto"; s.top = r.bottom + gap + "px"; s.maxHeight = Math.max(200, below) + "px"; }
      }
      Object.assign(box.style, s);
    }
    function close(back) {
      if (port) { const p = port; port = null; p.disconnect(); }
      box.remove();
      panel = null;
      if (back && before && before.isConnected) before.focus();
      placePill();
    }
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(true); } });

    mount().append(box);
    panel = { box, close, place };
    if (pill) pill.hidden = true;
    ask.hidden = changesBox.hidden = setup.hidden = true;
    syncButtons();
    place();
    x.focus();
    run();
  }

  // ---------------------------------------------------------------------------
  // The button at the message box, on the chat sites only
  // ---------------------------------------------------------------------------
  let pill = null, current = null, frame = 0;
  function placePill() {
    if (!pill) return;
    const r = current && current.isConnected ? current.getBoundingClientRect() : null;
    const show = !!r && !panel && r.width >= 200 && r.height > 0 && r.bottom > 40 && r.top < innerHeight;
    pill.hidden = !show;
    if (!show) return;
    pill.style.left = Math.max(8, Math.min(innerWidth - pill.offsetWidth - 8, r.right - pill.offsetWidth)) + "px";
    pill.style.top = Math.max(8, r.top - pill.offsetHeight - 10) + "px";
  }
  const placeSoon = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { placePill(); if (panel) panel.place(); });
  };
  function watch(n) {
    const ed = editorOf(n);
    if (!ed || ed instanceof HTMLInputElement) return;
    if (current !== ed) { sizes.disconnect(); sizes.observe(ed); }
    current = ed;
    placeSoon();
  }
  const sizes = new ResizeObserver(placeSoon);
  addEventListener("resize", placeSoon);
  addEventListener("scroll", placeSoon, { capture: true, passive: true });

  if (SITES.includes(location.hostname)) {
    const ns = "http://www.w3.org/2000/svg";
    const mark = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
    mark.setAttribute("viewBox", "0 0 16 16");
    mark.setAttribute("class", "mark");
    mark.setAttribute("aria-hidden", "true");
    path.setAttribute("d", "M3 11 8 5l5 6");
    mark.append(path);
    pill = button("pill", null, () => { if (current && current.isConnected) openPanel(pick(current, false)); });
    pill.append(mark, el("span", "", t("button")));
    pill.title = t("menu");
    pill.hidden = true;
    mount().append(pill);
    document.addEventListener("focusin", (e) => watch(e.target));
    watch(document.activeElement);
    // These sites swap pages without loading a new one; the old box disappears from the page then.
    setInterval(() => { if (current && !current.isConnected) { current = null; placePill(); } }, 1000);
  }

  chrome.runtime.onMessage.addListener((m, sender) => {
    if (sender.id !== chrome.runtime.id || !m || m.type !== "open") return;
    openPanel(pick(editorOf(document.activeElement), true));
  });
})();
