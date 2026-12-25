// Promtsal UI. Renders everything with textContent / DOM nodes (never innerHTML), so model output
// and stored data can't inject markup. Two builds share this file:
// - "web" (GitHub Pages): the visitor's own Gemini key, kept in this browser only, or Chrome's built-in model.
// - "artifact" (claude.ai): Claude through the viewer's account; no key.
(function () {
  "use strict";
  const PS = window.PS;
  const E = PS.engine, P = PS.providers, S = PS.share, t = PS.t;
  const BUILD = window.PS_BUILD === "artifact" ? "artifact" : "web";
  const MAX_CHARS = 40000;

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const UI_LANGS = Object.keys(PS.UI_LANGS);
  const navLang = PS.pickLang(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]);
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // Clickjacking guard. GitHub Pages can't send X-Frame-Options or a frame-ancestors header, so the web
  // build refuses to run inside another site's frame. The claude.ai build is framed by design.
  if (BUILD === "web") {
    let framed = true;
    try { framed = window.top !== window.self; } catch (e) { /* cross-origin parent: framed */ }
    if (framed) {
      PS.lang = navLang;
      const box = el("div", "wrap");
      const msg = el("p", "notice", t("frame.blocked") + " ");
      const link = el("a", null, t("frame.open"));
      link.href = location.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      msg.append(link);
      box.append(msg);
      document.body.replaceChildren(box);
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Storage (every access guarded: private windows and blocked storage throw)
  // ---------------------------------------------------------------------------
  const KEY = "promtsal:";
  const store = {
    get(k, d) { try { const v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(KEY + k); } catch (e) { /* storage unavailable */ } },
  };
  // The API key: sessionStorage by default (gone when the tab closes), localStorage only when the
  // visitor ticks "remember". Kept in memory too, so it still works when storage is blocked.
  let memKey = "";
  const keyStore = {
    get() {
      try { return sessionStorage.getItem(KEY + "key") || localStorage.getItem(KEY + "key") || memKey; } catch (e) { return memKey; }
    },
    remembered() { try { return !!localStorage.getItem(KEY + "key"); } catch (e) { return false; } },
    set(v, remember) {
      memKey = v;
      try {
        if (remember) { localStorage.setItem(KEY + "key", v); sessionStorage.removeItem(KEY + "key"); }
        else { sessionStorage.setItem(KEY + "key", v); localStorage.removeItem(KEY + "key"); }
      } catch (e) { /* memory only */ }
    },
    clear() {
      memKey = "";
      try { sessionStorage.removeItem(KEY + "key"); localStorage.removeItem(KEY + "key"); } catch (e) { /* nothing stored */ }
    },
  };
  function wipeStorage() {
    keyStore.clear();
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(KEY)) localStorage.removeItem(k);
      }
    } catch (e) { /* storage unavailable */ }
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  const pick = (list, v, d) => (list.includes(v) ? v : d);
  const isModelId = (v) => typeof v === "string" && /^[\w.-]{1,80}$/.test(v);

  const AIS = ["gemini", "device"];
  const state = {
    ai: pick(AIS, store.get("ai"), "gemini"),
    device: "", // what Chrome says about its built-in model, see deviceState() in providers.js
    ui: pick(UI_LANGS, store.get("ui"), navLang),
    mode: pick(E.MODES, store.get("mode"), "boost"),
    target: pick(E.TARGETS, store.get("target"), "general"),
    lang: pick(E.LANGS, store.get("lang"), "same"),
    models: {
      clean: isModelId(store.get("model.clean")) ? store.get("model.clean") : E.DEFAULT_MODELS.clean,
      boost: isModelId(store.get("model.boost")) ? store.get("model.boost") : E.DEFAULT_MODELS.boost,
    },
    modelList: null,
    rules: typeof store.get("rules") === "string" ? store.get("rules") : "",
    rulesOn: store.get("rulesOn") !== false,
    keep: store.get("keepHistory") !== false,
    view: "prompt",
    current: null,
    alt: null, // the same input in the other mode, until one of the two is chosen; never stored
    ctl: null,
    asked: false,
    status: null,
    notice: "",
  };
  const ml = store.get("modelList");
  if (Array.isArray(ml)) state.modelList = ml.filter((m) => m && isModelId(m.id)).map((m) => ({ id: m.id, label: typeof m.label === "string" ? m.label : m.id }));

  const strArr = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string") : []);
  function cleanEntry(h) {
    if (!h || typeof h.input !== "string" || typeof h.prompt !== "string") return null;
    return {
      id: typeof h.id === "string" ? h.id : newId(),
      ts: Number.isFinite(h.ts) ? h.ts : 0,
      input: h.input,
      prompt: h.prompt,
      mode: pick(E.MODES, h.mode, "boost"),
      target: pick(E.TARGETS, h.target, "general"),
      lang: pick(E.LANGS, h.lang, "same"),
      changes: strArr(h.changes),
      questions: (Array.isArray(h.questions) ? h.questions : [])
        .filter((q) => q && typeof q.q === "string")
        .map((q) => ({ q: q.q, options: strArr(q.options), answer: typeof q.answer === "string" ? q.answer : "" })),
      answered: (Array.isArray(h.answered) ? h.answered : []).filter((a) => a && typeof a.q === "string" && typeof a.a === "string"),
      provider: pick(["claude", "gemini", "device"], h.provider, ""),
      model: isModelId(h.model) ? h.model : "",
      usage: h.usage && Number.isFinite(h.usage.input) ? { input: h.usage.input, output: h.usage.output || 0, thinking: h.usage.thinking || 0 } : null,
    };
  }
  const HIST_MAX = 40;
  let history = (Array.isArray(store.get("history")) ? store.get("history") : []).map(cleanEntry).filter(Boolean);
  let myTemplates = (Array.isArray(store.get("templates")) ? store.get("templates") : [])
    .filter((x) => x && typeof x.name === "string" && typeof x.text === "string")
    .map((x) => ({ id: typeof x.id === "string" ? x.id : newId(), name: x.name, text: x.text, target: pick(E.TARGETS, x.target, "general") }));

  // Prompts can be sensitive: history and the draft are written to storage only while "keep" is on.
  const saveHistoryStore = () => { if (state.keep) store.set("history", history); };
  const saveDraft = (v) => { if (state.keep) store.set("draft", v); };

  function makeExample(lang) {
    const ex = JSON.parse(JSON.stringify(E.EXAMPLES[lang]));
    return Object.assign(ex, { example: true, exampleLang: lang, id: "example", ts: 0, answered: [], provider: "", model: "", usage: null });
  }

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------
  const ui = {};
  for (const id of ["live", "notice", "src", "lint", "srcCount", "srcNote", "srcNoteText", "undoBtn", "health", "healthScore", "healthBar",
    "healthList", "modeHint", "runBtn", "stopBtn", "provBtn", "estimate", "proof", "sampleBadge", "status", "out", "legend",
    "stats", "regenBtn", "cmpBtn", "cmpTab", "shareBtn", "copyBtn", "usage", "notes", "changesBox", "changes", "qBox", "qCount", "questions", "applyBtn",
    "hist", "histBtn", "histCount", "histClear", "histEmpty", "histList", "histSearch", "histNone", "histMsg", "histExport", "histImport", "histFile", "footText", "tplBtn", "setBtn",
    "setDlg", "aiBody", "deviceBox", "deviceStatus", "deviceBar", "deviceGet", "keyInput", "keyShow", "keyRemember", "keySave", "keyClear", "keyStatus", "modelClean", "modelBoost", "modelsHint",
    "rulesInput", "rulesApply", "keepHistory", "wipeBtn", "wipeStatus", "tplDlg", "tplBuiltin", "tplMine", "tplMineEmpty", "tplName", "tplSave", "tplStatus"]) {
    ui[id] = $(id);
  }

  // ---------------------------------------------------------------------------
  // Formatting and text
  // ---------------------------------------------------------------------------
  const fmtInt = (n) => new Intl.NumberFormat(PS.UI_LANGS[state.ui].number).format(n);
  const fmtUSD = (c) => "$" + (c < 0.01 ? c.toFixed(4) : c.toFixed(3));
  const modelFor = (mode) => state.models[mode] || E.DEFAULT_MODELS[mode];
  const otherMode = (mode) => (mode === "clean" ? "boost" : "clean");
  const onDevice = () => BUILD === "web" && state.ai === "device";
  // Chrome's small model only cleans up. The visitor's own choice is kept for when they go back to Gemini.
  const mode = () => (onDevice() ? "clean" : state.mode);
  const currentRules = () => (state.rulesOn ? state.rules : "");

  function applyI18n() {
    PS.lang = state.ui;
    document.documentElement.lang = state.ui;
    for (const n of document.querySelectorAll("[data-i18n]")) n.textContent = t(n.dataset.i18n);
    for (const n of document.querySelectorAll("[data-i18n-ph]")) n.placeholder = t(n.dataset.i18nPh);
    for (const n of document.querySelectorAll("[data-i18n-aria]")) n.setAttribute("aria-label", t(n.dataset.i18nAria));
    const md = document.querySelector('meta[name="description"]');
    if (md) md.content = t("meta.description");
    ui.footText.textContent = t(BUILD === "artifact" ? "foot.claude" : "foot.web");
    ui.modelsHint.textContent = t("models.hint", { date: E.PRICES_CHECKED });
  }

  function setStatus(key, tone, vars) {
    state.status = key ? { key, tone: tone || "", vars: vars || null } : null;
    renderStatus();
  }
  function renderStatus() {
    const s = state.status;
    ui.status.textContent = s ? t(s.key, s.vars) : "";
    if (s && s.tone) ui.status.dataset.tone = s.tone; else delete ui.status.dataset.tone;
  }
  /** Says something only screen reader users need to be told; everyone else can see it happen. */
  function announce(text) {
    ui.live.textContent = "";
    setTimeout(() => { ui.live.textContent = text; }, 50); // the same text twice in a row is still news
  }
  function showNotice(key) {
    state.notice = key;
    ui.notice.textContent = key ? t(key) : "";
    ui.notice.hidden = !key;
  }
  function fstatus(node, text, tone) {
    node.textContent = text || "";
    if (tone) node.dataset.tone = tone; else delete node.dataset.tone;
  }

  const CLAUDE_GONE = new Set(["sampling_disabled", "not_declared", "capability_removed", "capability_disabled"]);
  function errKey(code) {
    if (CLAUDE_GONE.has(code)) return "err.capability_disabled";
    const known = ["bad_key", "forbidden", "model_not_found", "bad_request", "rate_limited", "unavailable", "network", "refused",
      "empty_completion", "prompt_too_large", "device_failed", "not_granted", "session_expired"];
    return known.includes(code) ? "err." + code : "err.generic";
  }

  // ---------------------------------------------------------------------------
  // Segmented controls
  // ---------------------------------------------------------------------------
  /** One Tab stop per group; the arrow keys, Home and End move inside it and choose, as screen readers expect. */
  function arrowKeys(group, attr) {
    group.addEventListener("keydown", (e) => {
      const list = [...group.querySelectorAll("button")].filter((b) => !b.hidden);
      const i = list.indexOf(document.activeElement);
      if (i < 0 || e.ctrlKey || e.altKey || e.metaKey) return;
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const b = list[(to + list.length) % list.length];
      b.click();
      // The click is ignored while a prompt is being written; then the focus stays where it was too.
      if (b.getAttribute(attr) === "true") b.focus();
    });
  }
  const setChosen = (b, attr, on) => { b.setAttribute(attr, String(on)); b.tabIndex = on ? 0 : -1; };

  const segSync = {};
  function bindSeg(key, list, onChange) {
    const group = document.querySelector('.seg[data-key="' + key + '"]');
    const sync = () => {
      for (const b of group.querySelectorAll("button")) {
        const now = key === "mode" ? mode() : state[key];
        b.disabled = key === "mode" && onDevice() && b.dataset.v !== now;
        setChosen(b, "aria-checked", b.dataset.v === now);
      }
    };
    group.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || !list.includes(b.dataset.v) || state[key] === b.dataset.v) return;
      state[key] = b.dataset.v;
      store.set(key, state[key]);
      sync();
      if (onChange) onChange();
    });
    arrowKeys(group, "aria-checked");
    segSync[key] = sync;
    sync();
  }

  // ---------------------------------------------------------------------------
  // Input: word count, health check with underlines, estimate
  // ---------------------------------------------------------------------------
  const updateSrcCount = () => { ui.srcCount.textContent = t("src.words", { n: fmtInt(E.words(ui.src.value)) }); };
  const updateModeHint = () => { ui.modeHint.textContent = t(onDevice() ? "hint.device" : "hint." + state.mode); };

  function renderLint(text, marks) {
    const frag = document.createDocumentFragment();
    let pos = 0;
    for (const m of marks) {
      if (m.start < pos) continue;
      if (m.start > pos) frag.append(text.slice(pos, m.start));
      frag.append(el("mark", "m-" + m.type, text.slice(m.start, m.end)));
      pos = m.end;
    }
    frag.append(text.slice(pos) + "\n");
    ui.lint.replaceChildren(frag);
    ui.lint.scrollTop = ui.src.scrollTop;
  }

  /** Lets a screen reader read a prompt with the voice of its own language, not the interface's. */
  function markLang(node, text, known) {
    const code = known || E.detectLang(text);
    if (code) node.lang = code; else node.removeAttribute("lang");
  }

  function updateHealth() {
    const text = ui.src.value;
    markLang(ui.src, text);
    const h = E.health(text, { target: state.target });
    renderLint(text, h.marks);
    ui.health.dataset.level = h.level;
    ui.healthBar.style.setProperty("--score", h.score == null ? 0 : h.score);
    if (h.score == null) {
      ui.healthScore.textContent = "";
      delete ui.healthScore.dataset.level;
      ui.healthList.replaceChildren(el("li", "plain", t("health.empty")));
      return;
    }
    ui.healthScore.dataset.level = h.level;
    ui.healthScore.textContent = h.score + "/100 · " + t("health." + h.level);
    if (!h.findings.length) {
      ui.healthList.replaceChildren(el("li", "plain", t("f.none")));
      return;
    }
    ui.healthList.replaceChildren(...h.findings.map((f) => {
      const li = el("li", "t-" + f.type);
      li.append(el("span", "k", f.type === "runon" ? t("f.runon", { n: f.longest }) : t("f." + f.type)));
      if (f.words && f.words.length) li.append(": " + f.words.join(", "));
      if (f.n > 1 && f.type !== "runon") li.append(" ×" + f.n);
      return li;
    }));
  }

  function updateEstimate() {
    const text = ui.src.value.trim();
    if (!text) { ui.estimate.textContent = ""; return; }
    const req = E.buildRequest({ input: text, mode: mode(), target: state.target, lang: state.lang, uiLang: state.ui, rules: currentRules(), device: onDevice() });
    const inTok = Math.ceil(req.system.length / 4) + E.estimateTokens(req.user);
    const outTok = E.estimateOutput(E.estimateTokens(text), mode());
    let s = t("est.tokens", { in: fmtInt(inTok), out: fmtInt(outTok) });
    if (BUILD === "artifact") {
      s += " · " + t("est.claude");
    } else if (onDevice()) {
      s += " · " + t("est.device");
    } else {
      const c = E.cost(modelFor(state.mode), inTok, outTok);
      s += " · " + (c == null ? t("est.unknownPrice") : t("est.cost", { cost: fmtUSD(c) }) + " · " + t("est.free"));
    }
    ui.estimate.textContent = s;
  }

  function updateProvider() {
    if (BUILD === "artifact") {
      ui.provBtn.textContent = t("prov.claude");
      ui.provBtn.classList.remove("need");
      return;
    }
    if (onDevice()) {
      const ready = state.device === "available";
      ui.provBtn.textContent = t(ready || !state.device ? "prov.device" : "prov.deviceSetup");
      ui.provBtn.classList.toggle("need", !!state.device && !ready);
      return;
    }
    const has = P.validKey(keyStore.get());
    ui.provBtn.textContent = has ? t("prov.gemini", { model: modelFor(state.mode) }) : t("prov.needKey");
    ui.provBtn.classList.toggle("need", !has);
  }

  let healthTimer = 0, estTimer = 0, draftTimer = 0;
  function onSrcInput() {
    updateSrcCount();
    clearTimeout(healthTimer);
    healthTimer = setTimeout(updateHealth, 120);
    clearTimeout(estTimer);
    estTimer = setTimeout(updateEstimate, 250);
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => saveDraft(ui.src.value), 300);
  }
  ui.src.addEventListener("input", () => { ui.srcNote.hidden = true; onSrcInput(); });
  ui.src.addEventListener("scroll", () => { ui.lint.scrollTop = ui.src.scrollTop; });
  ui.src.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run("new"); }
  });

  // ---------------------------------------------------------------------------
  // Result rendering
  // ---------------------------------------------------------------------------
  function renderDiff(ops) {
    const frag = document.createDocumentFragment();
    let group = null, groupOp = null, lastWasNl = true, any = false;
    const flush = () => { if (group) frag.append(group); group = null; groupOp = null; };
    for (const [op, tok] of ops) {
      const nl = tok[0] === "\n";
      const space = any && !lastWasNl && !nl ? " " : "";
      if (op === "=") {
        flush();
        frag.append(space + tok);
      } else {
        if (groupOp !== op) {
          flush();
          if (space) frag.append(space);
          group = document.createElement(op === "-" ? "del" : "ins");
          group.dataset.label = t(op === "-" ? "legend.del" : "legend.ins");
          groupOp = op;
        } else if (space) {
          group.append(space);
        }
        if (nl) {
          group.append(el("span", "pil", "¶"));
          if (op === "+") { flush(); frag.append(tok); }
        } else {
          group.append(tok);
        }
      }
      any = true;
      lastWasNl = nl && op !== "-";
    }
    flush();
    return frag;
  }

  function syncTabs() {
    for (const b of document.querySelectorAll(".tabs button")) {
      setChosen(b, "aria-selected", b.dataset.view === state.view);
      if (b.dataset.view === state.view) ui.out.setAttribute("aria-labelledby", b.id);
    }
  }
  function renderView() {
    const cur = state.current;
    if (state.view === "compare" && !(cur && state.alt)) state.view = "prompt";
    ui.cmpTab.hidden = !(cur && state.alt);
    syncTabs();
    // Copy and Link act on one text; while two are on screen, each has its own button instead.
    const two = state.view === "compare";
    ui.proof.dataset.view = state.view;
    ui.copyBtn.hidden = two;
    ui.shareBtn.hidden = two || !cur || BUILD !== "web" || !S.supported();
    ui.cmpBtn.hidden = !cur || !!cur.example || !!state.alt || onDevice();
    ui.legend.hidden = true;
    ui.out.className = "out";
    ui.out.removeAttribute("lang");
    if (!cur) { ui.out.className = "out empty"; ui.out.textContent = t("out.empty"); return; }
    if (two) {
      ui.out.className = "out compare";
      ui.out.replaceChildren(...[cur, state.alt].sort((a, b) => E.MODES.indexOf(a.mode) - E.MODES.indexOf(b.mode)).map(renderVersion));
      return;
    }
    if (state.view === "prompt") {
      ui.out.textContent = cur.prompt;
      markLang(ui.out, cur.prompt, cur.lang === "same" ? "" : cur.lang);
      return;
    }
    if (cur.lang !== "same") { ui.out.className = "out empty"; ui.out.textContent = t("diff.translated"); return; }
    const ops = E.diffTokens(cur.input, cur.prompt);
    if (!ops) { ui.out.className = "out empty"; ui.out.textContent = t("diff.tooLong"); return; }
    ui.out.replaceChildren(renderDiff(ops));
    ui.legend.hidden = false;
  }

  function renderVersion(v) {
    const box = el("section", "ver");
    const h = el("h3", null, t("mode." + v.mode));
    h.append(el("span", null, " · " + t("cmp.words", { n: fmtInt(E.words(v.prompt)) })));
    const use = el("button", "btn ghost small", t("cmp.use"));
    use.type = "button";
    use.addEventListener("click", () => {
      if (state.ctl) return;
      state.current = v;
      state.alt = null;
      state.view = "prompt";
      setStatus("");
      saveHistory(v);
      render();
      ui.copyBtn.focus();
    });
    const text = el("p", null, v.prompt);
    markLang(text, v.prompt, v.lang === "same" ? "" : v.lang);
    box.append(h, text, use);
    return box;
  }

  function render() {
    const cur = state.current;
    ui.sampleBadge.hidden = !(cur && cur.example);
    ui.regenBtn.hidden = !cur || !!cur.example;
    ui.copyBtn.disabled = !cur || !!state.ctl;
    if (cur) ui.cmpBtn.textContent = t("cmp.with", { mode: t("mode." + otherMode(cur.mode)) });
    renderView();
    if (!cur) {
      ui.stats.textContent = "";
      ui.usage.hidden = true;
      ui.notes.hidden = true;
      return;
    }
    const a = E.words(cur.input), b = E.words(cur.prompt);
    const parts = [t("stats.words", { a: fmtInt(a), b: fmtInt(b) })];
    if (a && b !== a && cur.lang === "same") {
      const p = Math.round(Math.abs(b - a) / a * 100);
      parts.push(t(b < a ? "stats.shorter" : "stats.longer", { p }));
    }
    parts.push(t("mode." + cur.mode), t("target." + cur.target));
    if (cur.lang !== "same") parts.push(t("lang." + cur.lang));
    if (cur.model) parts.push(cur.model);
    else if (cur.provider === "claude") parts.push("Claude");
    else if (cur.provider === "device") parts.push(t("prov.device"));
    ui.stats.textContent = parts.join(" · ");

    if (cur.usage) {
      let s = t("usage.line", { in: fmtInt(cur.usage.input), out: fmtInt(cur.usage.output), th: fmtInt(cur.usage.thinking) });
      const c = cur.model ? E.cost(cur.model, cur.usage.input, cur.usage.output + cur.usage.thinking, new Date(cur.ts || Date.now())) : null;
      if (c != null) s += " · " + t("usage.cost", { cost: fmtUSD(c) });
      ui.usage.textContent = s;
      ui.usage.hidden = false;
    } else {
      ui.usage.hidden = true;
    }

    ui.changes.replaceChildren(...cur.changes.map((c) => el("li", null, c)));
    ui.changesBox.hidden = !cur.changes.length;
    renderQuestions(cur);
    ui.notes.hidden = !cur.changes.length && !cur.questions.length;
    for (const li of ui.histList.children) {
      const active = li.dataset.id === cur.id;
      li.classList.toggle("active", active);
      li.firstChild.setAttribute("aria-current", String(active));
    }
  }

  let persistTimer = 0;
  const persistSoon = () => {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => saveHistoryStore(), 300);
  };
  function updateApply() {
    const cur = state.current;
    ui.applyBtn.disabled = !!state.ctl || !cur || !cur.questions.some((q) => q.answer && q.answer.trim());
  }
  function renderQuestions(cur) {
    const qs = cur.questions;
    ui.qBox.hidden = !qs.length;
    ui.qCount.textContent = t("q.count", { n: qs.length });
    ui.questions.replaceChildren();
    qs.forEach((q, i) => {
      const box = el("div", "q");
      const id = "q-" + i;
      const lab = el("label", null, q.q);
      lab.htmlFor = id;
      const input = el("input");
      input.id = id;
      input.type = "text";
      input.autocomplete = "off";
      input.placeholder = t(q.options.length ? "q.pick" : "q.answer");
      input.value = q.answer || "";
      const chipEls = [];
      const syncChips = () => { for (const c of chipEls) c.setAttribute("aria-pressed", String(input.value === c.textContent)); };
      box.append(lab);
      if (q.options.length) {
        const chips = el("div", "chips");
        chips.setAttribute("role", "group");
        chips.setAttribute("aria-label", q.q);
        for (const o of q.options) {
          const c = el("button", "chip", o);
          c.type = "button";
          c.addEventListener("click", () => {
            input.value = input.value === o ? "" : o;
            q.answer = input.value;
            syncChips(); updateApply(); persistSoon();
          });
          chipEls.push(c);
          chips.append(c);
        }
        box.append(chips);
      }
      input.addEventListener("input", () => { q.answer = input.value; syncChips(); updateApply(); persistSoon(); });
      input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !ui.applyBtn.disabled) run("refine"); });
      syncChips();
      box.append(input);
      ui.questions.append(box);
    });
    updateApply();
  }

  // ---------------------------------------------------------------------------
  // History
  // ---------------------------------------------------------------------------
  function saveHistory(entry) {
    history = [entry, ...history.filter((h) => h.id !== entry.id)].slice(0, HIST_MAX);
    saveHistoryStore();
    renderHistory();
  }
  function renderHistory() {
    const fmt = new Intl.DateTimeFormat(PS.UI_LANGS[state.ui].date, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    ui.histCount.textContent = String(history.length);
    ui.histEmpty.hidden = history.length > 0;
    ui.histClear.hidden = !history.length;
    ui.histExport.hidden = BUILD === "artifact" || !history.length;
    ui.histImport.hidden = BUILD === "artifact";
    const q = E.fold(ui.histSearch.value.trim());
    // The search box appears once there is enough to search; it stays while a query is typed.
    ui.histSearch.hidden = history.length < 4 && !q;
    const shown = q ? history.filter((h) => E.fold(h.input + "\n" + h.prompt).includes(q)) : history;
    ui.histNone.hidden = !(q && history.length && !shown.length);
    ui.histList.replaceChildren();
    for (const h of shown) {
      const li = el("li", "hist-item");
      li.dataset.id = h.id;
      const active = !!state.current && state.current.id === h.id;
      li.classList.toggle("active", active);
      const open = el("button", "hist-open");
      open.type = "button";
      open.setAttribute("aria-current", String(active));
      const meta = [h.ts ? fmt.format(h.ts) : "", t("mode." + h.mode), t("target." + h.target), h.model].filter(Boolean).join(" · ");
      open.append(el("span", "txt", h.input.replace(/\s+/g, " ").slice(0, 180)), el("span", "meta", meta));
      open.addEventListener("click", () => restore(h));
      const del = el("button", "hist-del", t("hist.del"));
      del.type = "button";
      del.setAttribute("aria-label", t("hist.delAria") + ": " + h.input.replace(/\s+/g, " ").slice(0, 60));
      del.addEventListener("click", () => {
        const i = [...ui.histList.children].indexOf(li);
        history = history.filter((x) => x !== h);
        saveHistoryStore();
        renderHistory();
        focusNext(ui.histList, ".hist-del", i, ui.hist);
      });
      li.append(open, del);
      ui.histList.append(li);
    }
  }
  /** After a delete button disappears with its row, moves on to the next one, or to `end` if none is left. */
  function focusNext(list, selector, i, end) {
    const left = list.querySelectorAll(selector);
    (left[Math.min(i, left.length - 1)] || end).focus();
    announce(t("sr.deleted"));
  }
  function restore(h) {
    if (state.ctl) return;
    state.current = h;
    state.alt = null;
    ui.src.value = h.input;
    saveDraft(h.input);
    state.mode = h.mode; state.target = h.target; state.lang = h.lang;
    for (const k of ["mode", "target", "lang"]) { store.set(k, state[k]); segSync[k](); }
    state.view = "prompt";
    setStatus("");
    refreshAll();
    ui.out.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }
  ui.histBtn.addEventListener("click", () => {
    const opening = ui.hist.hidden;
    ui.hist.hidden = !opening;
    ui.histBtn.setAttribute("aria-expanded", String(opening));
    if (opening) ui.hist.focus({ preventScroll: true });
    if (opening) ui.hist.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  });
  function armConfirm(btn, labelKey, confirmKey, action) {
    let armed = 0;
    btn.addEventListener("click", () => {
      if (!armed) {
        btn.textContent = t(confirmKey);
        announce(t(confirmKey));
        armed = setTimeout(() => { armed = 0; btn.textContent = t(labelKey); }, 4000);
        return;
      }
      clearTimeout(armed);
      armed = 0;
      btn.textContent = t(labelKey);
      action();
    });
  }
  ui.histSearch.addEventListener("input", () => renderHistory());

  // Export / import (web build only: the claude.ai frame may block downloads). The file is plain JSON
  // on the visitor's own disk; imported entries go through the same cleanEntry check as stored ones.
  ui.histExport.addEventListener("click", () => {
    const body = JSON.stringify({ format: "promtsal-history", version: 1, history }, null, 2);
    const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0");
    a.download = "promtsal-history-" + d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ui.histMsg.textContent = t("hist.exported", { n: history.length });
  });
  ui.histImport.addEventListener("click", () => ui.histFile.click());
  ui.histFile.addEventListener("change", async () => {
    const file = ui.histFile.files && ui.histFile.files[0];
    ui.histFile.value = "";
    if (!file) return;
    let list = null;
    if (file.size <= 5e6) {
      try {
        const data = JSON.parse(await file.text());
        if (data && data.format === "promtsal-history" && Array.isArray(data.history)) list = data.history;
      } catch (e) { /* not JSON */ }
    }
    if (!list) { ui.histMsg.textContent = t("hist.importBad"); return; }
    const have = new Set(history.map((h) => h.id));
    const added = list.map(cleanEntry).filter((h) => h && !have.has(h.id));
    history = [...history, ...added].sort((a, b) => b.ts - a.ts).slice(0, HIST_MAX);
    saveHistoryStore();
    renderHistory();
    ui.histMsg.textContent = t("hist.imported", { n: added.length });
  });
  armConfirm(ui.histClear, "hist.clear", "hist.confirm", () => {
    history = [];
    saveHistoryStore();
    renderHistory();
    ui.hist.focus();
    announce(t("sr.deleted"));
  });

  // ---------------------------------------------------------------------------
  // Run
  // ---------------------------------------------------------------------------
  function setBusy(on) {
    ui.runBtn.disabled = on;
    ui.runBtn.textContent = t(on ? "running" : "run");
    ui.stopBtn.hidden = !on;
    ui.regenBtn.disabled = ui.cmpBtn.disabled = ui.shareBtn.disabled = on;
    ui.copyBtn.disabled = on || !state.current;
    updateApply();
  }

  async function run(kind) {
    if (state.ctl) return;
    const cur = state.current;
    if (kind !== "new" && !cur) return;
    const input = kind === "new" ? ui.src.value.trim() : cur.input;
    if (!input) { setStatus("st.needInput", "warn"); ui.src.focus(); return; }
    if (input.length > MAX_CHARS) { setStatus("st.tooLong", "warn"); return; }
    const device = onDevice();
    const key = BUILD === "web" && !device ? keyStore.get() : "";
    if (BUILD === "web" && !device && !P.validKey(key)) { setStatus("st.needKey", "warn"); openSettings(true); return; }

    // The other version keeps everything the shown one was made with, except the mode.
    const comparing = kind === "compare";
    const settings = comparing
      ? { mode: otherMode(cur.mode), target: cur.target, lang: cur.lang }
      : { mode: mode(), target: state.target, lang: state.lang };
    const langs = device ? E.deviceLangs({ input, lang: settings.lang, uiLang: state.ui }) : null;
    if (device) {
      if (!langs) { setStatus("st.deviceLang", "warn"); return; }
      // Never start a download of several gigabytes from here: that has its own button in Settings.
      if (await checkDevice() !== "available") { setStatus("st.needModel", "warn"); openSettings(false); return; }
      if (state.ctl) return;
    }
    let answered = [], prev = "";
    const open = [];
    if (kind !== "new") answered = (cur.answered || []).slice();
    if (kind === "refine") {
      for (const q of cur.questions) {
        if (q.answer && q.answer.trim()) answered.push({ q: q.q, a: q.answer.trim() });
        else open.push(q.q);
      }
      prev = cur.prompt;
    }
    const req = E.buildRequest({ input, ...settings, uiLang: langs ? langs.notes : state.ui, prev, answered, open, rules: currentRules(), device });
    const model = BUILD === "web" && !device ? modelFor(settings.mode) : "";
    const entry = {
      id: kind !== "new" && !comparing && !cur.example ? cur.id : newId(),
      ts: Date.now(), input, ...settings, prompt: "", changes: [], questions: [], answered,
      provider: BUILD === "web" ? state.ai : "claude", model, usage: null,
    };

    const ctl = new AbortController();
    state.ctl = ctl;
    ui.srcNote.hidden = true;
    // The pressed button is about to be switched off, which would drop the keyboard focus. Stop takes it
    // until the result does. Someone still in the input box is left there.
    const pressed = document.activeElement;
    const moveFocus = pressed !== ui.src;
    setBusy(true);
    if (moveFocus) ui.stopBtn.focus({ preventScroll: true });
    setStatus(comparing ? "st.comparing" : BUILD === "artifact" && !state.asked ? "st.asking" : "st.thinking", "busy");
    state.asked = true;
    if (window.innerWidth <= 900) ui.proof.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });

    let streaming = false, done = false;
    const onText = (txt) => {
      if (ctl.signal.aborted || comparing) return;
      const p = E.parse(txt, false);
      if (!p.prompt) return;
      if (!streaming) {
        streaming = true;
        setStatus("st.writing", "busy");
        state.view = "prompt";
        syncTabs();
        ui.sampleBadge.hidden = true;
        ui.notes.hidden = true;
        ui.legend.hidden = true;
        ui.usage.hidden = true;
        ui.stats.textContent = "";
        ui.out.className = "out";
      }
      ui.out.textContent = p.prompt;
    };

    try {
      const res = device
        ? await P.deviceRun({ system: req.system, user: req.user, langs, signal: ctl.signal, onText })
        : BUILD === "web"
        ? await P.geminiRun({ key, model, system: req.system, user: req.user, signal: ctl.signal, onText })
        : await P.claudeRun({ system: req.system, user: req.user, mode: settings.mode, signal: ctl.signal, onText, fresh: kind !== "new" });
      const p = E.parse(res.text, true);
      if (!p.prompt) throw { code: "empty_completion" };
      Object.assign(entry, { prompt: p.prompt, changes: p.changes, questions: p.questions, usage: res.usage || null });
      if (comparing) {
        state.alt = entry;
        state.view = "compare";
      } else {
        state.current = entry;
        state.alt = null;
        state.view = "prompt";
        saveHistory(entry);
      }
      setStatus(res.truncated ? "st.truncated" : "", res.truncated ? "warn" : "");
      done = true;
      const asks = entry.questions.length;
      if (!res.truncated) announce(comparing ? t("sr.compared") : asks ? t("sr.readyAsks", { n: asks }) : t("sr.ready"));
    } catch (e) {
      const code = e && e.code;
      if (code === "cancelled") setStatus("st.stopped", "");
      else setStatus(errKey(code), "error", { msg: String((e && e.message) || "").slice(0, 200) });
    } finally {
      state.ctl = null;
      const waiting = document.activeElement === ui.stopBtn;
      setBusy(false);
      render();
      updateProvider();
      if (waiting) (done || !pressed.isConnected || pressed.disabled ? ui.out : pressed).focus({ preventScroll: true });
    }
  }

  ui.runBtn.addEventListener("click", () => run("new"));
  ui.regenBtn.addEventListener("click", () => run("regen"));
  ui.cmpBtn.addEventListener("click", () => run("compare"));
  ui.applyBtn.addEventListener("click", () => run("refine"));
  ui.stopBtn.addEventListener("click", () => { if (state.ctl) state.ctl.abort(); });
  for (const b of document.querySelectorAll(".tabs button")) {
    b.addEventListener("click", () => {
      if (state.ctl) return;
      state.view = b.dataset.view;
      renderView();
    });
  }

  arrowKeys(document.querySelector(".tabs"), "aria-selected");

  ui.copyBtn.addEventListener("click", () => {
    const text = state.current && state.current.prompt;
    if (!text) return;
    const fallback = () => {
      state.view = "prompt";
      renderView();
      const r = document.createRange();
      r.selectNodeContents(ui.out);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      setStatus("st.copyFallback", "warn");
    };
    try {
      navigator.clipboard.writeText(text).then(() => {
        ui.copyBtn.textContent = t("out.copied");
        announce(t("out.copied"));
        setTimeout(() => { ui.copyBtn.textContent = t("out.copy"); }, 1600);
      }, fallback);
    } catch (e) { fallback(); }
  });

  // Share as a link ------------------------------------------------------------
  ui.shareBtn.addEventListener("click", async () => {
    const cur = state.current;
    if (!cur) return;
    const hash = await S.encode(cur.prompt, cur.target);
    if (!hash) { setStatus("st.linkLong", "warn"); return; }
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname + hash);
      setStatus("st.linkCopied");
    } catch (e) { setStatus("st.linkBlocked", "warn"); }
  });
  /** Puts a shared prompt in the input box, where the visitor can read it before doing anything with it. */
  async function openShared() {
    if (BUILD !== "web" || !S.isShared(location.hash)) return;
    const hash = location.hash;
    // Out of the address bar, so the text does not stay in the browser's history.
    window.history.replaceState(null, "", location.pathname + location.search);
    const got = S.supported() ? await S.decode(hash, E.TARGETS) : null;
    if (!got) { setStatus("st.linkBad", "warn"); return; }
    loadText(got.prompt.slice(0, MAX_CHARS), got.target, "src.sharedLoaded");
  }
  window.addEventListener("hashchange", openShared);

  // ---------------------------------------------------------------------------
  // Dialogs
  // ---------------------------------------------------------------------------
  function showDialog(d) {
    if (typeof d.showModal === "function") { if (!d.open) d.showModal(); }
    else d.setAttribute("open", "");
  }
  // Don't leave the key sitting in the page once Settings is closed.
  function forgetKeyField() {
    ui.keyInput.value = "";
    ui.keyInput.type = "password";
  }
  function closeDialog(d) {
    if (d === ui.setDlg) forgetKeyField(); // the close event below comes a moment later
    if (typeof d.close === "function") d.close();
    else d.removeAttribute("open");
  }
  for (const d of [ui.setDlg, ui.tplDlg]) {
    d.addEventListener("click", (e) => {
      if (e.target === d || e.target.closest("[data-close]")) closeDialog(d);
    });
  }

  // Templates -----------------------------------------------------------------
  let undoState = null;
  function renderTemplates() {
    const item = (tpl, mine) => {
      const li = el("li", "tpl-item");
      const use = el("button", "tpl-use");
      use.type = "button";
      const name = el("span", "tpl-name", tpl.name);
      name.append(el("span", "tpl-tag", t("target." + tpl.target)));
      use.append(name, el("span", "tpl-prev", tpl.text));
      use.addEventListener("click", () => useTemplate(tpl));
      li.append(use);
      if (mine) {
        const del = el("button", "tpl-del", t("tpl.del"));
        del.type = "button";
        del.setAttribute("aria-label", t("tpl.del") + ": " + tpl.name);
        del.addEventListener("click", () => {
          const i = [...ui.tplMine.children].indexOf(li);
          myTemplates = myTemplates.filter((x) => x.id !== tpl.id);
          store.set("templates", myTemplates);
          renderTemplates();
          focusNext(ui.tplMine, ".tpl-del", i, ui.tplName);
        });
        li.append(del);
      }
      return li;
    };
    ui.tplBuiltin.replaceChildren(...E.TEMPLATES[state.ui].map((x) => item(x, false)));
    ui.tplMine.replaceChildren(...myTemplates.map((x) => item(x, true)));
    ui.tplMineEmpty.hidden = myTemplates.length > 0;
  }
  /** Replaces the input, with an Undo next to the note that says where the text came from. */
  function loadText(text, target, noteKey) {
    undoState = { text: ui.src.value, target: state.target };
    ui.src.value = text;
    if (state.target !== target) {
      state.target = target;
      store.set("target", state.target);
      segSync.target();
    }
    onSrcInput();
    ui.srcNoteText.textContent = t(noteKey);
    ui.srcNote.hidden = false;
  }
  function useTemplate(tpl) {
    loadText(tpl.text, tpl.target, "src.templateLoaded");
    closeDialog(ui.tplDlg);
    ui.src.focus();
    const i = tpl.text.indexOf("["), j = tpl.text.indexOf("]", i);
    if (i >= 0 && j > i) ui.src.setSelectionRange(i, j + 1);
  }
  ui.undoBtn.addEventListener("click", () => {
    if (!undoState) return;
    ui.src.value = undoState.text;
    state.target = undoState.target;
    store.set("target", state.target);
    segSync.target();
    undoState = null;
    ui.srcNote.hidden = true;
    onSrcInput();
    ui.src.focus();
  });
  ui.tplBtn.addEventListener("click", () => {
    renderTemplates();
    fstatus(ui.tplStatus, "");
    showDialog(ui.tplDlg);
  });
  ui.tplSave.addEventListener("click", () => {
    const name = ui.tplName.value.trim();
    const text = ui.src.value.trim();
    if (!text) { fstatus(ui.tplStatus, t("tpl.needText"), "warn"); return; }
    if (!name) { fstatus(ui.tplStatus, t("tpl.needName"), "warn"); ui.tplName.focus(); return; }
    myTemplates = [{ id: newId(), name: name.slice(0, 60), text: text.slice(0, MAX_CHARS), target: state.target }, ...myTemplates].slice(0, 50);
    store.set("templates", myTemplates);
    ui.tplName.value = "";
    renderTemplates();
    fstatus(ui.tplStatus, t("tpl.saved"), "ok");
  });

  // Settings ------------------------------------------------------------------
  let downloading = false;
  async function checkDevice() {
    state.device = await P.deviceState();
    renderAi();
    updateProvider();
    return state.device;
  }
  function renderAi() {
    if (BUILD !== "web") return;
    for (const n of document.querySelectorAll("[data-ai]")) n.hidden = n.dataset.ai !== state.ai;
    ui.aiBody.textContent = t("ai.body." + state.ai);
    ui.deviceBox.hidden = state.ai !== "device";
    ui.deviceBar.hidden = !downloading;
    ui.deviceGet.hidden = downloading || (state.device !== "downloadable" && state.device !== "downloading");
    const now = downloading ? "downloading" : state.device;
    const text = now ? t("ai.st." + now) : "";
    // Rewriting the same text would make screen readers say it again.
    if (ui.deviceStatus.textContent !== text) fstatus(ui.deviceStatus, text, now === "available" ? "ok" : now === "none" || now === "unavailable" ? "warn" : "");
  }
  ui.deviceGet.addEventListener("click", async () => {
    downloading = true;
    ui.deviceBar.value = 0;
    renderAi();
    let failed = false;
    try { await P.deviceDownload((x) => { ui.deviceBar.value = x; }); } catch (e) { failed = true; }
    downloading = false;
    await checkDevice();
    if (failed) fstatus(ui.deviceStatus, t("ai.st.failed"), "error");
    else if (state.status && state.status.key === "st.needModel") setStatus("");
  });
  function fillModelSelects() {
    const seen = new Set();
    const list = [];
    const add = (id, label) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      list.push({ id, label: label || id });
    };
    if (state.modelList && state.modelList.length) state.modelList.forEach((m) => add(m.id, m.label));
    else Object.keys(E.PRICES).forEach((id) => add(id));
    add(state.models.clean);
    add(state.models.boost);
    for (const [sel, mode] of [[ui.modelClean, "clean"], [ui.modelBoost, "boost"]]) {
      sel.replaceChildren(...list.map((m) => {
        const o = el("option", null, m.label && m.label !== m.id ? m.label + " · " + m.id : m.id);
        o.value = m.id;
        return o;
      }));
      sel.value = modelFor(mode);
    }
  }
  function openSettings(focusKey) {
    ui.keyInput.value = keyStore.get();
    ui.keyInput.type = "password";
    ui.keyShow.textContent = t("key.show");
    ui.keyRemember.checked = keyStore.remembered();
    fstatus(ui.keyStatus, "");
    fstatus(ui.wipeStatus, "");
    ui.rulesInput.value = state.rules;
    ui.rulesApply.checked = state.rulesOn;
    ui.keepHistory.checked = state.keep;
    fillModelSelects();
    renderAi();
    if (onDevice()) checkDevice();
    showDialog(ui.setDlg);
    if (focusKey && BUILD === "web") ui.keyInput.focus();
  }
  ui.setDlg.addEventListener("close", forgetKeyField); // Escape closes it without closeDialog()
  ui.setBtn.addEventListener("click", () => openSettings(false));
  ui.provBtn.addEventListener("click", () => openSettings(BUILD === "web" && !onDevice() && !keyStore.get()));

  ui.keyShow.addEventListener("click", () => {
    const show = ui.keyInput.type === "password";
    ui.keyInput.type = show ? "text" : "password";
    ui.keyShow.textContent = t(show ? "key.hide" : "key.show");
  });
  ui.keyRemember.addEventListener("change", () => {
    const k = keyStore.get();
    if (k) keyStore.set(k, ui.keyRemember.checked);
  });
  ui.keySave.addEventListener("click", async () => {
    const v = ui.keyInput.value.trim();
    if (!v) { fstatus(ui.keyStatus, t("key.empty"), "warn"); return; }
    if (!P.validKey(v)) { fstatus(ui.keyStatus, t("key.invalidFormat"), "error"); return; }
    ui.keySave.disabled = true;
    fstatus(ui.keyStatus, t("key.testing"));
    try {
      const models = await P.geminiModels(v);
      keyStore.set(v, ui.keyRemember.checked);
      state.modelList = models;
      store.set("modelList", models);
      fillModelSelects();
      fstatus(ui.keyStatus, t("key.ok", { n: models.length }), "ok");
      if (state.status && state.status.key === "st.needKey") setStatus("");
    } catch (e) {
      const code = e && e.code;
      if (code === "bad_key" || code === "forbidden") {
        fstatus(ui.keyStatus, t(errKey(code)), "error");
      } else {
        keyStore.set(v, ui.keyRemember.checked);
        fstatus(ui.keyStatus, t("key.savedOffline", { msg: t(errKey(code), { msg: (e && e.message) || "" }) }), "warn");
      }
    } finally {
      ui.keySave.disabled = false;
      updateProvider();
      updateEstimate();
    }
  });
  ui.keyClear.addEventListener("click", () => {
    keyStore.clear();
    ui.keyInput.value = "";
    fstatus(ui.keyStatus, t("key.cleared"), "ok");
    updateProvider();
  });
  for (const [sel, mode] of [[ui.modelClean, "clean"], [ui.modelBoost, "boost"]]) {
    sel.addEventListener("change", () => {
      if (!isModelId(sel.value)) return;
      state.models[mode] = sel.value;
      store.set("model." + mode, sel.value);
      updateProvider();
      updateEstimate();
    });
  }
  let rulesTimer = 0;
  ui.rulesInput.addEventListener("input", () => {
    state.rules = ui.rulesInput.value.slice(0, 2000);
    clearTimeout(rulesTimer);
    rulesTimer = setTimeout(() => { store.set("rules", state.rules); updateEstimate(); }, 300);
  });
  ui.rulesApply.addEventListener("change", () => {
    state.rulesOn = ui.rulesApply.checked;
    store.set("rulesOn", state.rulesOn);
    updateEstimate();
  });
  ui.keepHistory.addEventListener("change", () => {
    state.keep = ui.keepHistory.checked;
    store.set("keepHistory", state.keep);
    if (state.keep) {
      saveHistoryStore();
      saveDraft(ui.src.value);
    } else {
      // Turning it off erases what is stored; this session's list stays until the tab closes.
      store.del("history");
      store.del("draft");
    }
  });
  armConfirm(ui.wipeBtn, "data.wipe", "data.confirm", () => {
    wipeStorage();
    history = [];
    myTemplates = [];
    state.rules = "";
    state.rulesOn = true;
    state.keep = true;
    ui.keepHistory.checked = true;
    state.ai = "gemini";
    segSync.ai();
    segSync.mode();
    renderAi();
    state.modelList = null;
    state.models = { ...E.DEFAULT_MODELS };
    state.current = makeExample(state.ui);
    state.alt = null;
    ui.src.value = state.current.input;
    ui.keyInput.value = "";
    ui.rulesInput.value = "";
    ui.rulesApply.checked = true;
    fillModelSelects();
    fstatus(ui.wipeStatus, t("data.wiped"), "ok");
    setStatus("st.example");
    refreshAll();
  });

  // ---------------------------------------------------------------------------
  // Interface language and start-up
  // ---------------------------------------------------------------------------
  function refreshInput() {
    updateSrcCount();
    updateHealth();
    updateEstimate();
  }
  function refreshAll() {
    updateModeHint();
    refreshInput();
    updateProvider();
    renderStatus();
    if (state.notice) showNotice(state.notice);
    renderHistory();
    render();
    setBusy(!!state.ctl);
  }
  function onUiLang() {
    applyI18n();
    if (state.current && state.current.example) {
      const showingExample = ui.src.value.trim() === E.EXAMPLES[state.current.exampleLang].input;
      state.current = makeExample(state.ui);
      if (showingExample) {
        ui.src.value = state.current.input;
        saveDraft(ui.src.value);
      }
    }
    if (ui.tplDlg.open) renderTemplates();
    renderAi();
    refreshAll();
  }

  for (const n of document.querySelectorAll("[data-build]")) n.hidden = n.dataset.build !== BUILD;
  bindSeg("mode", E.MODES, () => { updateModeHint(); updateEstimate(); updateProvider(); });
  bindSeg("target", E.TARGETS, () => { updateHealth(); updateEstimate(); });
  bindSeg("lang", E.LANGS, updateEstimate);
  bindSeg("ui", UI_LANGS, onUiLang);
  bindSeg("ai", AIS, () => {
    if (state.status && ["st.needKey", "st.needModel", "st.deviceLang"].includes(state.status.key)) setStatus("");
    renderAi();
    segSync.mode();
    updateModeHint();
    updateProvider();
    updateEstimate();
    render();
    if (onDevice()) checkDevice();
  });
  applyI18n();

  const draft = store.get("draft");
  if (history.length) {
    state.current = history[0];
    ui.src.value = typeof draft === "string" ? draft : history[0].input;
  } else {
    state.current = makeExample(state.ui);
    ui.src.value = typeof draft === "string" && draft.trim() ? draft : state.current.input;
    setStatus("st.example");
  }
  refreshAll();
  if (onDevice()) checkDevice();
  openShared();

  if (BUILD === "artifact") {
    P.claudeSample().then((s) => { if (!s) showNotice("st.unavailable"); });
  }
})();
