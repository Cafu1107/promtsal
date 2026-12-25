// Engine tests: node --test "tests/*.test.mjs"
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import assert from "node:assert/strict";
import { test } from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sandbox = {};
vm.createContext(sandbox);
for (const f of ["web/js/i18n.js", "web/js/engine.js"]) vm.runInContext(readFileSync(join(root, f), "utf8"), sandbox, { filename: f });
const E = sandbox.PS.engine;
const plain = (x) => JSON.parse(JSON.stringify(x)); // values from the vm realm have other prototypes

test("buildRequest puts the input in <input> and the rules in system", () => {
  const r = E.buildRequest({ input: "merhaba dünya", mode: "clean", target: "agent", lang: "en", uiLang: "tr", rules: "Test iste." });
  assert.match(r.user, /<input>\nmerhaba dünya\n<\/input>$/);
  assert.match(r.system, /MODE: CLEAN UP/);
  assert.match(r.system, /TARGET: CODING AGENT/);
  assert.match(r.system, /natural, fluent English/);
  assert.match(r.system, /<preferences>\nTest iste\.\n<\/preferences>/);
  assert.match(r.system, /Write <changes> and <questions> in Turkish\./);
});
test("buildRequest carries previous version and answers", () => {
  const r = E.buildRequest({ input: "x", prev: "eski", answered: [{ q: "Dil?", a: "Python" }], open: ["Ad?"], uiLang: "en" });
  assert.match(r.user, /<previous>\neski\n<\/previous>/);
  assert.match(r.user, /- Dil\? → Python/);
  assert.match(r.user, /Questions left unanswered:\n- Ad\?/);
});
test("parse reads all three sections", () => {
  const p = E.parse('<prompt>\nYeni promt.\n</prompt>\n<changes>\n- Bir\n- İki\n</changes>\n<questions>\n{"q": "Hangi dil?", "options": ["TR", "EN"]}\nbozuk satır\n</questions>', true);
  assert.equal(p.prompt, "Yeni promt.");
  assert.deepEqual(plain(p.changes), ["Bir", "İki"]);
  assert.equal(p.questions.length, 1);
  assert.deepEqual(plain(p.questions[0]), { q: "Hangi dil?", options: ["TR", "EN"], answer: "" });
});
test("parse handles a partial stream", () => {
  assert.equal(E.parse("<prompt>\nYarım met", false).prompt, "Yarım met");
  assert.equal(E.parse("düşünüyor", false).prompt, "");
});
test("parse falls back to the whole reply without tags", () => {
  assert.equal(E.parse("Sadece metin.", true).prompt, "Sadece metin.");
});
test("diffTokens marks removed and added words", () => {
  const ops = E.diffTokens("bana sana yap", "bana yap şunu");
  assert.deepEqual(plain(ops), [["=", "bana"], ["-", "sana"], ["=", "yap"], ["+", "şunu"]]);
});
test("search ignores case for both Turkish and English i", () => {
  assert.ok(E.fold("I want a script").includes(E.fold("i want")));
  assert.ok(E.fold("İstanbul gezisi").includes(E.fold("istanbul")));
  assert.ok(E.fold("ISPARTA").includes(E.fold("ısparta")));
});
test("health flags the messy example", () => {
  const h = E.health(E.EXAMPLES.tr.input + " şey yani falan bir şey");
  assert.ok(h.score < 80, "score " + h.score);
  const types = h.findings.map((f) => f.type);
  for (const t of ["vague", "filler", "nopunct"]) assert.ok(types.includes(t), "missing " + t + " in " + types);
  assert.ok(h.marks.every((m) => m.end > m.start));
});
test("health keeps Turkish reduplication and 'bir şey' as one mark", () => {
  const h = E.health("Dosyaları tek tek oku ve bir şey yapma.");
  assert.ok(!h.findings.some((f) => f.type === "repeat"));
  const vague = h.marks.filter((m) => m.type === "vague");
  assert.equal(vague.length, 1);
  assert.ok(!h.marks.some((m) => m.type === "filler"));
});
test("health scores a clear prompt well", () => {
  const h = E.health("Write a Python script that renames photos in a folder by their EXIF date. Output the script as one code block.");
  assert.ok(h.score >= 85, "score " + h.score + " " + JSON.stringify(h.findings));
});
test("cost uses dated prices and returns null for unknown models", () => {
  const before = E.cost("gemini-3.8-flash", 1e6, 0, new Date("2026-10-15"));
  const after = E.cost("gemini-3.8-flash", 1e6, 0, new Date("2027-01-02"));
  assert.equal(before, 0.75);
  assert.equal(after, 1.5);
  assert.equal(E.cost("unknown-model", 1000, 1000), null);
  for (const m of Object.values(E.DEFAULT_MODELS)) assert.ok(E.PRICES[m], "default model has a price: " + m);
});


test("parse keeps the prompt when the reply was cut off mid-prompt (MAX_TOKENS)", () => {
  const p = E.parse("<prompt>\nİlk satır.\nİkinci sat", true);
  assert.equal(p.prompt, "İlk satır.\nİkinci sat");
  assert.deepEqual(plain(p.changes), []);
  assert.deepEqual(plain(p.questions), []);
});
test("parse drops a question line that was cut off", () => {
  const p = E.parse('<prompt>\nX\n</prompt>\n<changes>\n- A\n</changes>\n<questions>\n{"q": "Tam mı?", "options": []}\n{"q": "Yarım', true);
  assert.deepEqual(plain(p.questions.map((q) => q.q)), ["Tam mı?"]);
});
test("parse ignores bad question shapes and caps options and questions", () => {
  const lines = [
    '{"q": "", "options": ["a"]}',
    '{"options": ["a"]}',
    '{"q": "Bir?", "options": ["1", "", 2, "3", "4", "5", "6"]},',
    ...Array.from({ length: 6 }, (_, i) => `{"q": "S${i}?"}`),
  ];
  const p = E.parse("<prompt>\nX\n</prompt>\n<questions>\n" + lines.join("\n") + "\n</questions>", true);
  assert.equal(p.questions.length, 4);
  assert.deepEqual(plain(p.questions[0]), { q: "Bir?", options: ["1", "3", "4", "5"], answer: "" });
});
test("parse unwraps a prompt the model put in a code fence", () => {
  assert.equal(E.parse("<prompt>\n```text\nMerhaba\n```\n</prompt>", true).prompt, "Merhaba");
  // A fence that is only part of the prompt stays.
  const mixed = "Run this:\n```bash\nls\n```";
  assert.equal(E.parse("<prompt>\n" + mixed + "\n</prompt>", true).prompt, mixed);
});
test("health counts Turkish politeness and filler", () => {
  const h = E.health("Acaba lütfen yani şu dosyayı okuyup özetler misin, mümkünse kısa olsun.");
  const types = h.findings.map((f) => f.type);
  assert.ok(types.includes("polite"), types.join());
  assert.ok(types.includes("filler"), types.join());
  assert.equal(E.health("").level, "empty");
});
test("cost follows the gemini-4-argon price change on 2026-12-01", () => {
  assert.equal(E.cost("gemini-4-argon", 1e6, 1e6, new Date("2026-11-30")), 12);
  assert.equal(E.cost("gemini-4-argon", 1e6, 1e6, new Date("2026-12-01")), 24);
});
test("token estimates count Turkish text as denser", () => {
  assert.equal(E.estimateTokens(""), 0);
  assert.ok(E.estimateTokens("çok güzel bir gün".repeat(10)) > E.estimateTokens("a very nice day..".repeat(10)));
  assert.ok(E.estimateOutput(100, "boost") > E.estimateOutput(100, "clean"));
});
test("buildRequest falls back to safe defaults for unknown options", () => {
  const r = E.buildRequest({ input: "x", mode: "hack", target: "nope", lang: "xx" });
  assert.match(r.system, /MODE: STRENGTHEN/);
  assert.match(r.system, /TARGET: GENERAL/);
  assert.match(r.system, /same language as the input/);
  assert.ok(!/<preferences>/.test(r.system));
});

test("every target has rules and a label in every language", () => {
  for (const target of E.TARGETS) {
    assert.match(E.buildRequest({ input: "x", target }).system, /TARGET: /, target);
    for (const lang of Object.keys(sandbox.PS.UI_LANGS)) assert.ok(sandbox.PS.STRINGS[lang]["target." + target], lang + " target." + target);
  }
});
test("video target: shot description rules, no output-format nag", () => {
  assert.match(E.buildRequest({ input: "x", target: "video" }).system, /TARGET: VIDEO GENERATION/);
  const text = "A red fox runs through fresh snow at dawn, slow tracking shot, golden light, 8 seconds";
  assert.ok(!E.health(text, { target: "video" }).findings.some((f) => f.type === "noformat"));
  assert.ok(E.health(text, { target: "chat" }).findings.some((f) => f.type === "noformat"));
});

test("music target: style plus tagged lyrics, keeps artist references", () => {
  const sys = E.buildRequest({ input: "x", target: "music", mode: "clean" }).system;
  assert.match(sys, /TARGET: MUSIC GENERATION/);
  assert.match(sys, /\[Verse\], \[Chorus\]/);
  assert.match(sys, /Never write new lyrics in CLEAN UP mode/);
  assert.ok(!E.health("lo-fi hip hop beat, rainy night, soft piano, female vocals, eighty five bpm, sad but hopeful", { target: "music" })
    .findings.some((f) => f.type === "noformat"));
});

test("system prompt target: standing instructions, only the parts the author gave", () => {
  const sys = E.buildRequest({ input: "x", target: "system" }).system;
  assert.match(sys, /TARGET: SYSTEM PROMPT/);
  assert.match(sys, /Leave out any heading the author gave nothing for/);
});
test("the interface starts in the first browser language it has, else in English", () => {
  const pick = sandbox.PS.pickLang;
  assert.equal(pick(["tr-TR", "en-US"]), "tr");
  assert.equal(pick(["fr-FR", "TR"]), "tr");
  assert.equal(pick(["fr-FR"]), "en");
  assert.equal(pick([undefined]), "en");
  assert.equal(pick(["constructor"]), "en");
});
test("the model writes its notes in the interface language", () => {
  const names = { tr: "Turkish", en: "English", de: "German", es: "Spanish" };
  assert.deepEqual(Object.keys(names), Object.keys(sandbox.PS.UI_LANGS));
  for (const [uiLang, name] of Object.entries(names)) {
    assert.ok(E.buildRequest({ input: "x", uiLang }).system.endsWith(`Write <changes> and <questions> in ${name}.`), uiLang);
  }
});
test("the prompt can be translated into every interface language", () => {
  assert.deepEqual(plain(E.LANGS), ["same", ...Object.keys(sandbox.PS.UI_LANGS)]);
  assert.match(E.buildRequest({ input: "x", lang: "de" }).system, /natural, fluent German \(translate if needed\)/);
  assert.match(E.buildRequest({ input: "x", lang: "es" }).system, /natural, fluent Spanish \(translate if needed\)/);
});
test("detectLang tells the four languages apart and admits when it can't", () => {
  for (const [lang, ex] of Object.entries(E.EXAMPLES)) {
    assert.equal(E.detectLang(ex.input), lang);
    assert.equal(E.detectLang(ex.prompt), lang);
  }
  for (const [lang, list] of Object.entries(E.TEMPLATES)) for (const x of list) assert.ok(["", lang].includes(E.detectLang(x.text)), lang + " " + x.id);
  assert.equal(E.detectLang("en iyi 10 filmi de listele, mi diye sorma"), "");
  assert.equal(E.detectLang("Los Angeles weather app"), "");
  assert.equal(E.detectLang(""), "");
});
test("health finds German filler, vague and polite words", () => {
  const types = (s) => Object.fromEntries(E.health(s).findings.map((f) => [f.type, plain(f.words || [])]));
  const f = types("Ich brauche halt irgendwie eine Tabelle oder so, könntest du die bitte für mich machen?");
  assert.deepEqual(f.filler, ["halt", "irgendwie"]);
  assert.deepEqual(f.vague, ["oder so"]);
  assert.deepEqual(f.polite, ["könntest du", "bitte"]);
  assert.ok(E.health(E.EXAMPLES.de.input).score < 80);
  assert.ok(E.health(E.EXAMPLES.de.prompt).score >= 85);
  assert.ok(!("repeat" in types("Öffne die Dateien, sodass sie sie lesen kann, und schreibe einen Bericht.")));
});
test("health finds Spanish filler, vague and polite words", () => {
  const types = (s) => Object.fromEntries(E.health(s).findings.map((f) => [f.type, plain(f.words || [])]));
  const f = types("Pues quiero una tabla con los precios o algo así, o sea, me la haces por favor.");
  assert.deepEqual(f.filler, ["pues", "o sea"]);
  assert.deepEqual(f.vague, ["o algo así"]);
  assert.deepEqual(f.polite, ["por favor"]);
  assert.ok(E.health(E.EXAMPLES.es.input).score < 80);
  assert.ok(E.health(E.EXAMPLES.es.prompt).score >= 85);
});
test("German and Spanish words are left alone in English and Turkish text", () => {
  const words = (s) => plain(E.health(s).findings).flatMap((f) => f.words || []);
  assert.deepEqual(words("Write a script that also stops when the halt file exists, and list the files it read."), []);
  assert.deepEqual(words("Bu dosyaları tarihe göre sırala ve bana bir liste ver, algo klasörünü atla."), []);
  assert.deepEqual(words("I was wondering whether you list the files of this folder."), ["i was wondering"]);
  assert.deepEqual(words("Baue eine Website, einfach und modern, als Liste von Schritten."), [], "einfach also means simple");
});
test("parse: a forgotten </prompt> does not pull the other sections into the prompt", () => {
  const p = E.parse('<prompt>\nFix the login page.\n\n<changes>\n- One\n</changes>\n<questions>\n{"q": "Which?"}\n</questions>', true);
  assert.equal(p.prompt, "Fix the login page.");
  assert.deepEqual(plain(p.changes), ["One"]);
  assert.equal(p.questions.length, 1);
  // A prompt that merely mentions the tag in a sentence keeps it.
  assert.equal(E.parse("<prompt>\nPut it in a <changes> tag.\n</prompt>", true).prompt, "Put it in a <changes> tag.");
});
test("the small model is told the language of the prompt by name, last", () => {
  const last = (o) => E.buildRequest({ mode: "clean", device: true, uiLang: "en", ...o }).user.split("\n").at(-1);
  const de = "kannst du mir bitte einen trainingsplan machen, ich hab nur kurzhanteln";
  assert.equal(last({ input: de }), "Write the text inside <prompt> in German. Write <changes> and <questions> in English.");
  assert.equal(last({ input: de, lang: "es" }), "Write the text inside <prompt> in Spanish. Write <changes> and <questions> in English.");
  // Too short to tell: no guess, the rule "same language as the input" stays alone.
  assert.ok(!last({ input: "ok" }).includes("Write the text inside"));
  assert.ok(!E.buildRequest({ input: de, uiLang: "en" }).user.includes("Write the text inside"));
});

test("deviceLangs: only languages Chrome's model accepts", () => {
  const f = (input, uiLang, lang = "same") => plain(E.deviceLangs({ input, uiLang, lang }));
  const en = "write a poem about the sea for my grandma";
  assert.deepEqual(f(en, "en"), { input: "en", output: "en", notes: "en" });
  assert.deepEqual(f(en, "tr"), { input: "en", output: "en", notes: "en" });
  assert.deepEqual(f(en, "de", "es"), { input: "en", output: "es", notes: "de" });
  assert.equal(f(en, "en", "tr"), null);
  assert.equal(f("bana bir şiir yaz", "en"), null);
  assert.equal(f("kedi çiz", "tr"), null);
  assert.equal(f("kısa şiir", "en"), null);
  assert.deepEqual(f("draw cat", "en").input, "en");
});
test("buildRequest for Chrome's model: cleans up only, no copyable examples, answers join the text", () => {
  const r = E.buildRequest({ input: "a cat", mode: "boost", target: "image", uiLang: "en", device: true, prev: "old", answered: [{ q: "Where?", a: "On a roof" }] });
  assert.match(r.system, /MODE: CLEAN UP/);
  assert.doesNotMatch(r.system, /--ar 16:9/);
  assert.match(r.user, /^<input>\na cat\nWhere\? On a roof\n<\/input>\n\nBefore you answer/);
});
