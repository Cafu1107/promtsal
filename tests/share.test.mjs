// Share-link tests. The file is loaded into this realm: it needs Blob, streams and btoa.
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import vm from "node:vm";
import assert from "node:assert/strict";
import { test } from "node:test";

vm.runInThisContext(readFileSync(new URL("../web/js/share.js", import.meta.url), "utf8"), { filename: "share.js" });
const S = globalThis.PS.share;
const TARGETS = ["general", "agent", "image"];
const link = (value) => "#p=" + deflateRawSync(Buffer.from(typeof value === "string" ? value : JSON.stringify(value))).toString("base64url");

test("a prompt survives the round trip, Turkish letters, emoji and line breaks included", async () => {
  const prompt = "Şu İĞNE testini düzelt 🧵\n\n- \"tırnak\" & <script>\n\t+ / = #";
  const hash = await S.encode(prompt, "agent");
  assert.match(hash, /^#p=[\w-]+$/);
  assert.deepEqual(await S.decode(hash, TARGETS), { prompt, target: "agent" });
});
test("a normal long prompt fits, an endless one is refused", async () => {
  assert.ok(await S.encode("Raporu özetle ve üç madde yaz. ".repeat(300), "general"));
  let noise = "";
  for (let i = 0, x = 7; i < 20000; i++) { x = (x * 48271) % 2147483647; noise += String.fromCharCode(33 + (x % 90)); }
  assert.equal(await S.encode(noise, "general"), null);
  assert.equal(await S.encode("x".repeat(S.MAX_BYTES + 1), "general"), null);
});
test("a small link that unpacks to something huge is dropped", async () => {
  const bomb = link(JSON.stringify({ v: 1, p: "a".repeat(3e6), t: "general" }));
  assert.ok(bomb.length < S.MAX_LINK);
  assert.equal(await S.decode(bomb, TARGETS), null);
});
test("anything that is not one of our links gives null", async () => {
  for (const bad of ["", "#", "#p=", "#p=***", "#p=AAAA", "#x=abc", "#p=" + "A".repeat(9000), link("not json"), link({ v: 2, p: "x" }), link({ v: 1, p: 5 }), link({ v: 1, p: "  " }), link("null"), null]) {
    assert.equal(await S.decode(bad, TARGETS), null, String(bad).slice(0, 30));
  }
});
test("an unknown target falls back to the first one", async () => {
  assert.equal((await S.decode(link({ v: 1, p: "x", t: "__proto__" }), TARGETS)).target, "general");
});
