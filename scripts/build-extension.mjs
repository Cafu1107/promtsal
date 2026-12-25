// Builds the browser extension: extension/ plus the website's own engine and providers.
// Usage: node scripts/build-extension.mjs  ->  dist/extension (load it with "Load unpacked" in chrome://extensions)
import { cpSync, copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export function buildExtension(out = join(root, "dist", "extension")) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(root, "extension"), out, { recursive: true });
  for (const f of ["engine.js", "providers.js"]) copyFileSync(join(root, "web", "js", f), join(out, f));
  copyFileSync(join(root, "LICENSE"), join(out, "LICENSE"));
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) console.log(buildExtension());
