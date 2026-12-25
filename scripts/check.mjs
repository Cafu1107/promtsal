// Promtsal checks: syntax, i18n parity, page security settings, and a secret scan.
// Engine behaviour is tested in tests/ (node --test "tests/*.test.mjs").
// Usage: node scripts/check.mjs   (CI runs it before every deploy)
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import assert from "node:assert/strict";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
let failed = 0, passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log("  ok    " + name); }
  catch (e) { failed++; console.log("  FAIL  " + name + "\n        " + (e && e.message ? e.message.split("\n").join("\n        ") : e)); }
}

// Load the browser scripts that don't touch the DOM into one sandbox.
const sandbox = {};
vm.createContext(sandbox);
for (const f of ["web/js/i18n.js", "web/js/engine.js", "web/js/providers.js", "web/js/share.js"]) {
  check("parses: " + f, () => vm.runInContext(read(f), sandbox, { filename: f }));
}
check("parses: web/js/app.js", () => new vm.Script(read("web/js/app.js"), { filename: "web/js/app.js" }));
const PS = sandbox.PS;
const plain = (x) => JSON.parse(JSON.stringify(x)); // values from the vm realm have other prototypes
const E = PS.engine;

console.log("\ni18n");
const langs = Object.keys(PS.UI_LANGS);
const buttons = (key) => {
  const group = read("web/index.html").match(new RegExp(`data-key="${key}"[^>]*>([\\s\\S]*?)</div>`))[1];
  return [...group.matchAll(/data-v="([^"]+)"/g)].map((m) => m[1]);
};
check("the language list, the string tables, the examples and the buttons agree", () => {
  assert.deepEqual(Object.keys(PS.STRINGS), langs);
  assert.deepEqual(Object.keys(E.TEMPLATES), langs);
  assert.deepEqual(Object.keys(E.EXAMPLES), langs);
  assert.deepEqual(buttons("ui"), langs);
  assert.deepEqual(buttons("lang"), plain(E.LANGS));
});
for (const lang of langs) {
  check(lang + ": same keys and {placeholders} as en, nothing empty", () => {
    const own = PS.STRINGS[lang], ref = PS.STRINGS.en;
    const marks = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join(" ");
    const problems = {
      missing: Object.keys(ref).filter((k) => !(k in own)),
      extra: Object.keys(own).filter((k) => !(k in ref)),
      empty: Object.keys(own).filter((k) => !own[k].trim()),
      placeholders: Object.keys(own).filter((k) => k in ref && marks(own[k]) !== marks(ref[k])),
    };
    assert.deepEqual(problems, { missing: [], extra: [], empty: [], placeholders: [] });
  });
}
check("every data-i18n key in index.html exists", () => {
  const html = read("web/index.html");
  const keys = [...html.matchAll(/data-i18n(?:-ph|-aria)?="([^"]+)"/g)].map((m) => m[1]);
  const missing = keys.filter((k) => !(k in PS.STRINGS.tr));
  assert.deepEqual(missing, []);
});
check("every t(\"…\") key in app.js exists", () => {
  const src = read("web/js/app.js");
  const keys = [...src.matchAll(/\bt\("([a-zA-Z0-9_.]+)"\s*[,)]/g)].map((m) => m[1]);
  const missing = [...new Set(keys)].filter((k) => !(k in PS.STRINGS.tr));
  assert.deepEqual(missing, []);
});
check("templates have the same ids, targets and number of blanks in every language", () => {
  const shape = (list) => plain(list.map((x) => [x.id, x.target, (x.text.match(/\[[^\]]+\]/g) || []).length]));
  for (const lang of langs) assert.deepEqual(shape(E.TEMPLATES[lang]), shape(E.TEMPLATES.en), lang);
  for (const x of E.TEMPLATES.en) assert.ok(E.TARGETS.includes(x.target), x.id);
});

// A warning, not a failure: old prices should not block a deploy, but someone should look.
{
  const age = Math.floor((Date.now() - Date.parse(E.PRICES_CHECKED)) / 864e5);
  if (!(age <= 90)) console.log(`  WARN  Gemini prices were last checked ${E.PRICES_CHECKED} (${age} days ago). Recheck https://ai.google.dev/gemini-api/docs/pricing`);
}

console.log("\npage security");
const html = read("web/index.html");
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
check("CSP: nothing but our own files and the Gemini API", () => {
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /style-src 'self'(;|$)/);
  assert.match(csp, /font-src 'self'(;|$)/);
  assert.match(csp, /connect-src https:\/\/generativelanguage\.googleapis\.com(;|$)/);
  assert.match(csp, /manifest-src 'self'(;|$)/);
  assert.match(csp, /base-uri 'none'/);
  assert.match(csp, /form-action 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.ok(!/unsafe-|data: *;|\*/.test(csp.replace("img-src 'self' data:", "")), "no unsafe-*, wildcards or data: outside img-src");
  const origins = csp.match(/https?:\/\/[^\s;]+/g) || [];
  assert.deepEqual(origins, ["https://generativelanguage.googleapis.com"]);
});
check("CSP: Trusted Types enforced and no policy may be created", () => {
  assert.match(csp, /require-trusted-types-for 'script'/);
  assert.match(csp, /trusted-types 'none'/);
});
check("index.html loads no third-party files and has no inline script", () => {
  // Look at every <script>/<link> opening tag, any case or quoting, rather than one exact spelling.
  const tags = [...html.matchAll(/<(script|link)\b[^>]*>/gi)].map((m) => m[0]);
  assert.ok(tags.some((tag) => /^<script/i.test(tag)), "scripts found");
  for (const tag of tags) {
    if (/^<script/i.test(tag)) assert.match(tag, /\bsrc\s*=/i, "inline script: " + tag);
    assert.ok(!/\b(?:src|href)\s*=\s*["']?\s*(?:[a-z][\w+.-]*:|\/\/)/i.test(tag), "only relative URLs: " + tag);
  }
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  for (const m of html.matchAll(/target="_blank"[^>]*>/g)) assert.match(m[0], /rel="noopener noreferrer"/);
});
check("the app manifest points to real icons of the stated size, and never puts text in a URL", () => {
  const m = JSON.parse(read("web/manifest.webmanifest"));
  assert.ok(m.name && m.start_url === "./" && m.display === "standalone");
  assert.ok(["192x192", "512x512"].every((s) => m.icons.some((i) => i.sizes === s)));
  for (const i of m.icons) {
    const png = readFileSync(join(root, "web", i.src));
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), i.sizes, i.src);
  }
  // A share target would send the shared text to the host as part of the address.
  assert.ok(!("share_target" in m));
});
check("self-hosted fonts exist, are WOFF2 and ship with their licenses", () => {
  const css = read("web/fonts/fonts.css");
  const files = [...new Set([...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]))];
  assert.ok(files.length >= 4, "font files referenced");
  for (const f of files) {
    assert.match(f, /^[\w.-]+\.woff2$/, "local file name: " + f);
    assert.equal(readFileSync(join(root, "web/fonts", f)).subarray(0, 4).toString("latin1"), "wOF2", f);
  }
  for (const lic of ["OFL-BricolageGrotesque.txt", "OFL-InstrumentSans.txt", "OFL-IBMPlexMono.txt"]) {
    assert.match(read("web/fonts/" + lic), /SIL OPEN FONT LICENSE/, lic);
  }
});
check("no innerHTML / eval in browser code", () => {
  for (const f of ["web/js/app.js", "web/js/engine.js", "web/js/providers.js", "web/js/i18n.js", "web/js/share.js"]) {
    const src = read(f);
    assert.ok(!/\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(|setTimeout\(\s*["'`]/.test(src), f);
  }
});
check("web build refuses to run inside another site's frame", () => {
  const src = read("web/js/app.js");
  assert.match(src, /if \(BUILD === "web"\) \{[\s\S]{0,200}window\.top !== window\.self/);
});

console.log("\nkey handling");
check("Gemini calls send the key in a header, origin-only Referer, no cookies, capped output", () => {
  const src = read("web/js/providers.js");
  assert.match(src, /"x-goog-api-key": key/);
  assert.ok(!/[?&]key=/.test(src), "key must never go in the URL");
  assert.match(src, /referrerPolicy: "strict-origin"/);
  assert.match(src, /credentials: "omit"/);
  assert.match(src, /redirect: "error"/);
  assert.equal((src.match(/\bfetch\(/g) || []).length, (src.match(/\.\.\.FETCH_OPTS/g) || []).length, "every fetch uses FETCH_OPTS");
  assert.match(src, /maxOutputTokens: MAX_OUTPUT_TOKENS/);
});
check("validKey accepts key-shaped strings and rejects the rest", () => {
  const ok = sandbox.PS.providers.validKey;
  assert.equal(ok("test_" + "x".repeat(30)), true);
  for (const bad of ["", "short", "has space " + "x".repeat(30), "line\nbreak" + "x".repeat(30), "ş".repeat(30), "x".repeat(300), null]) {
    assert.equal(ok(bad), false, JSON.stringify(bad));
  }
});
check("the key lives in sessionStorage unless the visitor asks to remember it", () => {
  const src = read("web/js/app.js");
  assert.match(src, /if \(remember\) \{ localStorage\.setItem\(KEY \+ "key", v\); sessionStorage\.removeItem\(KEY \+ "key"\); \}/);
  assert.match(src, /else \{ sessionStorage\.setItem\(KEY \+ "key", v\); localStorage\.removeItem\(KEY \+ "key"\); \}/);
  assert.match(src, /if \(!P\.validKey\(v\)\)/);
});

console.log("\nbrowser extension");
const manifest = JSON.parse(read("extension/manifest.json"));
const extFiles = ["background.js", "content.js", "options.js"].map((f) => [f, read("extension/" + f)]);
const messages = Object.fromEntries(langs.map((l) => [l, JSON.parse(read(`extension/_locales/${l}/messages.json`))]));
check("asks for these permissions and no more", () => {
  // Every addition here shows visitors a new warning, or worse, doesn't. Think twice, and update SECURITY.md.
  assert.deepEqual(manifest.permissions, ["storage", "contextMenus", "activeTab", "scripting"]);
  assert.deepEqual(manifest.host_permissions, ["https://generativelanguage.googleapis.com/*"]);
  for (const k of ["optional_permissions", "optional_host_permissions", "externally_connectable", "web_accessible_resources"]) assert.ok(!(k in manifest), k);
});
check("its version is the latest one in the changelog", () => {
  assert.equal(manifest.version, read("CHANGELOG.md").match(/^## (\d+\.\d+\.\d+) /m)[1]);
});
check("its own pages are as locked down as the website", () => {
  const rules = Object.fromEntries(manifest.content_security_policy.extension_pages.split(";").map((d) => d.trim().split(/ (.*)/s).slice(0, 2)));
  assert.deepEqual(rules, {
    "default-src": "'none'", "script-src": "'self'", "style-src": "'self'", "img-src": "'self'", "connect-src": "https://generativelanguage.googleapis.com",
    "base-uri": "'none'", "form-action": "'none'", "object-src": "'none'", "frame-ancestors": "'none'", "require-trusted-types-for": "'script'", "trusted-types": "'none'",
  });
});
check("the list of chat sites is the same in all three places", () => {
  const sites = manifest.content_scripts.flatMap((s) => s.matches).map((m) => m.match(/^https:\/\/([\w.]+)\/\*$/)[1]);
  for (const [f, name] of [["background.js", "CHAT_SITES"], ["content.js", "SITES"]]) {
    assert.deepEqual(JSON.parse(read("extension/" + f).match(new RegExp(`const ${name} = (\\[[^\\]]+\\])`))[1]), sites, f);
  }
});
check("no HTML from strings, no eval, a closed panel, and no key or network in the part that runs in the page", () => {
  for (const [f, src] of extFiles) assert.ok(!/\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(|setTimeout\(\s*["'`]/.test(src), f);
  const page = read("extension/content.js");
  assert.match(page, /attachShadow\(\{ mode: "closed" \}\)/);
  assert.ok(!/chrome\.storage|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(page));
  assert.match(read("extension/background.js"), /storage\.local\.setAccessLevel\(\{ accessLevel: "TRUSTED_CONTEXTS" \}\)/);
});
check("the texts exist in every language of the website, and every key used exists", () => {
  assert.deepEqual(readdirSync(join(root, "extension/_locales")).sort(), [...langs].sort());
  const keys = Object.keys(messages.en);
  for (const l of langs) {
    assert.deepEqual(Object.keys(messages[l]).sort(), [...keys].sort(), l);
    for (const k of keys) assert.ok(messages[l][k].message.trim(), l + " " + k);
    assert.ok(messages[l].description.message.length <= 132, l + ": the store allows 132 characters");
  }
  const used = [JSON.stringify(manifest), read("extension/options.html"), ...extFiles.map(([, src]) => src)].join("\n");
  const names = [...used.matchAll(/__MSG_(\w+)__|data-i18n(?:-aria)?="(\w+)"|\bt\("(\w+)"\s*[,)]|getMessage\("(\w+)"/g)].map((m) => m.slice(1).find(Boolean));
  assert.ok(names.length > 40);
  assert.deepEqual([...new Set(names)].filter((k) => !keys.includes(k)), []);
  const known = JSON.parse(read("extension/content.js").match(/const KNOWN = (\[[\s\S]*?\]);/)[1]);
  assert.deepEqual([...known, "generic"].map((k) => "err_" + k).filter((k) => !keys.includes(k)), []);
});
check("the icons have the size they claim", () => {
  for (const [size, file] of Object.entries(manifest.icons)) {
    const png = readFileSync(join(root, "extension", file));
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), size + "x" + size, file);
  }
});

console.log("\nCI");
check("workflow: least privilege, SHA-pinned actions, no persisted token", () => {
  const wf = read(".github/workflows/pages.yml");
  assert.match(wf, /^permissions:\n  contents: read\n\n/m);
  const uses = [...wf.matchAll(/uses: ([^\s#]+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 5);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/, "pin to a full SHA: " + u);
  const checkouts = (wf.match(/actions\/checkout@/g) || []).length;
  assert.equal((wf.match(/persist-credentials: false/g) || []).length, checkouts);
});

console.log("\nsecrets");
check("no API keys or tokens in the repository", () => {
  const patterns = [/AIza[0-9A-Za-z_-]{35}/, /ya29\.[0-9A-Za-z_-]{20,}/, /sk-ant-[0-9A-Za-z_-]{20,}/, /sk-[A-Za-z0-9]{32,}/,
    /gh[pousr]_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{40,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
  const skip = new Set([".git", "node_modules", "dist", "test-results"]); // the last three are not committed
  const binary = /\.(png|jpe?g|gif|webp|ico|woff2?)$/i;
  const hits = [];
  (function walk(dir) {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(ent.name)) continue;
      const p = join(dir, ent.name);
      if (ent.isDirectory()) { walk(p); continue; }
      if (!ent.isFile() || binary.test(ent.name)) continue;
      // Read once and size-check the buffer (no stat-then-read race).
      const buf = readFileSync(p);
      if (buf.length > 2e6) continue;
      const text = buf.toString("utf8");
      for (const re of patterns) if (re.test(text)) hits.push(relative(root, p) + " ~ " + re);
    }
  })(root);
  assert.deepEqual(hits, []);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
