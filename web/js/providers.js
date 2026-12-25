// Promtsal providers. All return { text, truncated, usage } or throw { code, message, text? }.
// - Gemini: the visitor's own API key, sent from the browser straight to Google. No server in between.
// - Device: the model built into Chrome (Prompt API). It runs on the visitor's computer; no key, no network.
// - Claude: only inside claude.ai, through the artifact runtime (the viewer's own Claude account).
(function (root) {
  "use strict";
  const PS = (root.PS = root.PS || {});
  const GEMINI = "https://generativelanguage.googleapis.com/v1beta";
  // strict-origin sends only "https://cankaragoz11.github.io/" (never the path) as Referer. Google needs it to
  // honour a key's "Websites" restriction; with no Referer at all such a key is rejected.
  // A redirect is refused: the browser would carry the key header along to wherever it leads.
  const FETCH_OPTS = { credentials: "omit", referrerPolicy: "strict-origin", cache: "no-store", redirect: "error" };
  // Caps the answer (thinking included on some models) so a runaway reply can't run up a paid bill.
  const MAX_OUTPUT_TOKENS = 16384;
  const MODEL_ID = /^[\w.-]{1,80}$/;

  // Google names the key in some errors ("Consumer 'api_key:…' has been suspended"), and messages end up on screen.
  const redact = (s, key) => (key ? String(s).split(key).join("•••") : String(s)).replace(/AIza[\w-]{10,}/g, "•••");
  const fail = (code, message, text) => ({ code, message: message || "", text });

  async function errorFrom(res, key) {
    let body = null;
    try { body = await res.json(); } catch (e) { /* not JSON */ }
    const err = (body && body.error) || {};
    const msg = typeof err.message === "string" ? redact(err.message, key) : "";
    const status = err.status || "";
    if (res.status === 401 || status === "UNAUTHENTICATED" || (res.status === 400 && /api key/i.test(msg))) return fail("bad_key", msg);
    if (res.status === 403) return fail("forbidden", msg);
    if (res.status === 404) return fail("model_not_found", msg);
    if (res.status === 429) return fail("rate_limited", msg);
    if (res.status >= 500) return fail("unavailable", msg);
    if (res.status === 400) return fail("bad_request", msg);
    return fail("upstream_error", msg);
  }
  const netError = (e, text) => (e && e.name === "AbortError" ? fail("cancelled", "", text) : fail("network", e && e.message, text));

  const SKIP = /(tts|image|live|audio|embedding|aqa|robotics|computer-use|transcribe|translate|omni)/i;

  async function geminiModels(key, signal) {
    let res;
    try {
      res = await fetch(GEMINI + "/models?pageSize=1000", { ...FETCH_OPTS, signal, headers: { "x-goog-api-key": key } });
    } catch (e) { throw netError(e); }
    if (!res.ok) throw await errorFrom(res, key);
    const data = await res.json();
    return (data.models || [])
      .filter((m) => m && typeof m.name === "string" && Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => ({ id: m.name.replace(/^models\//, ""), label: m.displayName || m.name }))
      .filter((m) => MODEL_ID.test(m.id) && /^gemini/i.test(m.id) && !SKIP.test(m.id))
      .map((m) => ({ id: m.id, label: String(m.label).slice(0, 80) }));
  }

  const BLOCKED = /^(SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION)$/;

  async function geminiRun({ key, model, system, user, signal, onText }) {
    if (!MODEL_ID.test(model)) throw fail("model_not_found", "invalid model id");
    let res;
    try {
      res = await fetch(GEMINI + "/models/" + encodeURIComponent(model) + ":streamGenerateContent?alt=sse", {
        ...FETCH_OPTS,
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
        }),
      });
    } catch (e) { throw netError(e); }
    if (!res.ok) throw await errorFrom(res, key);
    if (!res.body) throw fail("upstream_error", "empty body");

    let text = "", usage = null, finish = "", blocked = "", buf = "", data = [];
    const handle = (json) => {
      let c;
      try { c = JSON.parse(json); } catch (e) { return; }
      if (c.error) throw fail(c.error.code === 429 ? "rate_limited" : "upstream_error", redact(c.error.message || "", key));
      if (c.promptFeedback && c.promptFeedback.blockReason) blocked = c.promptFeedback.blockReason;
      const cand = c.candidates && c.candidates[0];
      if (cand) {
        let added = false;
        for (const p of (cand.content && cand.content.parts) || []) {
          if (p && !p.thought && typeof p.text === "string" && p.text) { text += p.text; added = true; }
        }
        if (added && onText) onText(text);
        if (cand.finishReason) finish = cand.finishReason;
      }
      if (c.usageMetadata) usage = c.usageMetadata;
    };
    const flush = () => {
      if (!data.length) return;
      const json = data.join("\n");
      data = [];
      handle(json);
    };
    const eat = (line) => {
      line = line.replace(/\r$/, "");
      if (!line) flush();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    };

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop();
        lines.forEach(eat);
      }
      buf += dec.decode();
      buf.split("\n").forEach(eat);
      flush();
    } catch (e) {
      if (e && e.code) { e.text = text; throw e; }
      throw netError(e, text);
    }

    if (blocked || BLOCKED.test(finish)) throw fail("refused", blocked || finish);
    if (!text.trim()) throw fail("empty_completion");
    return {
      text,
      truncated: finish === "MAX_TOKENS",
      usage: usage
        ? { input: usage.promptTokenCount || 0, output: usage.candidatesTokenCount || 0, thinking: usage.thoughtsTokenCount || 0 }
        : null,
    };
  }

  // Chrome's built-in model: https://developer.chrome.com/docs/ai/prompt-api
  // Chrome wants the same languages in availability() and create(), and refuses any that are not on its list.
  const deviceOpts = (l) => ({
    expectedInputs: [{ type: "text", languages: [...new Set(["en", l.input])] }], // the instructions are in English
    expectedOutputs: [{ type: "text", languages: [...new Set([l.output, l.notes])] }],
  });
  const EN = { input: "en", output: "en", notes: "en" };

  /** "none" (no such API here), "unavailable", "downloadable", "downloading" or "available". */
  async function deviceState() {
    if (!root.LanguageModel) return "none";
    try { return await root.LanguageModel.availability(deviceOpts(EN)); } catch (e) { return "unavailable"; }
  }

  function deviceError(e, text) {
    const name = e && e.name;
    if (e && e.code && !name) return e; // one of ours
    if (name === "AbortError") return fail("cancelled", "", text);
    if (name === "QuotaExceededError") return fail("prompt_too_large", e.message, text);
    return fail("device_failed", e && e.message, text);
  }

  /** Has Chrome download the model. Must be called from a click. onProgress gets 0 to 1. */
  async function deviceDownload(onProgress) {
    try {
      const s = await root.LanguageModel.create({
        ...deviceOpts(EN),
        monitor: (m) => m.addEventListener("downloadprogress", (e) => onProgress(e.loaded)),
      });
      s.destroy();
    } catch (e) { throw deviceError(e); }
  }

  async function deviceRun({ system, user, langs, signal, onText }) {
    let s = null, text = "";
    try {
      s = await root.LanguageModel.create({ ...deviceOpts(langs), signal, initialPrompts: [{ role: "system", content: system }] });
      // The answer needs about as much room as the text. Without it the model would stop halfway.
      const size = await s.measureContextUsage(user);
      if (s.contextUsage + size * 2 > s.contextWindow) throw fail("prompt_too_large");
      const reader = s.promptStreaming(user, { signal }).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        text += value;
        if (onText) onText(text);
      }
    } catch (e) {
      throw deviceError(e, text);
    } finally {
      if (s) s.destroy();
    }
    if (!text.trim()) throw fail("empty_completion");
    return { text, truncated: !/<\/prompt>|<changes>/.test(text), usage: null };
  }

  // claude.ai artifact runtime: `claude.use("sample")` resolves a function, or null where it cannot run.
  let samplePromise = null;
  function claudeSample() {
    if (!samplePromise) {
      const c = root.claude;
      samplePromise = c && typeof c.use === "function" ? c.use("sample").catch(() => null) : Promise.resolve(null);
    }
    return samplePromise;
  }

  async function claudeRun({ system, user, mode, signal, onText, fresh }) {
    const sample = await claudeSample();
    if (!sample) throw fail("capability_disabled");
    const opts = { signal, modelTier: mode === "clean" ? "quick" : "default", onText: (u) => onText && onText(u.text) };
    if (fresh) opts.cache = false;
    try {
      const r = await sample(system + "\n\n" + user, opts);
      return { text: r.text, truncated: !!r.truncated, usage: null };
    } catch (e) {
      throw fail((e && e.code) || "upstream_error", e && e.message, e && e.text);
    }
  }

  // Gemini keys are printable ASCII without spaces ("AIza…" today). Anything else is rejected before it
  // is stored or sent, so a pasted line break or stray text never ends up in storage.
  const validKey = (k) => typeof k === "string" && /^[\x21-\x7e]{20,256}$/.test(k);

  PS.providers = { geminiModels, geminiRun, deviceState, deviceDownload, deviceRun, claudeSample, claudeRun, validKey, MAX_OUTPUT_TOKENS };
})(typeof window !== "undefined" ? window : globalThis);
