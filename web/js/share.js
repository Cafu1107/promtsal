// A prompt as a link. The text travels compressed in the part of the URL after "#", which browsers never
// send to a server. Whoever has the link can read it, so the UI says so. No DOM here: tests load this file.
(function (root) {
  "use strict";
  const PS = (root.PS = root.PS || {});
  const PREFIX = "#p=";
  const MAX_LINK = 8000;   // longer links get cut by some chat apps
  const MAX_BYTES = 200000; // what a link may unpack to: a tiny link must not be able to fill the memory

  const toB64 = (bytes) => {
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

  /** Reads a stream to the end, or gives up (null) once it passes the limit. */
  async function collect(stream, limit) {
    const reader = stream.getReader(), parts = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) { reader.cancel().catch(() => {}); return null; }
      parts.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
  const through = (bytes, stream) => new Blob([bytes]).stream().pipeThrough(stream);

  const supported = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

  /** The hash for a prompt, or null when it would be too long for a link. */
  async function encode(prompt, target) {
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, p: prompt, t: target }));
    if (bytes.length > MAX_BYTES) return null;
    const hash = PREFIX + toB64(await collect(through(bytes, new CompressionStream("deflate-raw")), Infinity));
    return hash.length > MAX_LINK ? null : hash;
  }
  const isShared = (hash) => typeof hash === "string" && hash.startsWith(PREFIX);

  /** { prompt, target } from a hash, or null for anything that is not one of our links. */
  async function decode(hash, targets) {
    if (!isShared(hash) || hash.length > MAX_LINK) return null;
    const body = hash.slice(PREFIX.length);
    if (!/^[\w-]+$/.test(body)) return null;
    try {
      const bytes = await collect(through(fromB64(body), new DecompressionStream("deflate-raw")), MAX_BYTES);
      if (!bytes) return null;
      const o = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      if (!o || o.v !== 1 || typeof o.p !== "string" || !o.p.trim()) return null;
      return { prompt: o.p, target: targets.includes(o.t) ? o.t : targets[0] };
    } catch (e) { return null; }
  }

  PS.share = { encode, decode, isShared, supported, MAX_LINK, MAX_BYTES };
})(typeof window !== "undefined" ? window : globalThis);
