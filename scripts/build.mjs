import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { rollup } from "rollup";
import esbuild from "rollup-plugin-esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "dist/CopyBiosKettu");
const outFile = resolve(outDir, "index.js");
const manifestSource = JSON.parse(await readFile(resolve(root, "manifest.json"), "utf8"));

const external = (id) =>
  id === "react" || id === "react-native" || id === "@vendetta" || id.startsWith("@vendetta/");

const bundle = await rollup({
  input: resolve(root, "src/index.tsx"),
  external,
  plugins: [esbuild({ minify: true, target: "es2020" })],
  onwarn(warning, warn) {
    if (
      ["UNRESOLVED_IMPORT", "MISSING_NAME_OPTION_FOR_IIFE_EXPORT", "CIRCULAR_DEPENDENCY"].includes(warning.code)
    ) {
      return;
    }
    warn(warning);
  },
});

await mkdir(outDir, { recursive: true });
await bundle.write({
  file: outFile,
  format: "iife",
  exports: "named",
  compact: true,
  inlineDynamicImports: true,
  globals(id) {
    if (id === "react") return "window.React";
    if (id === "react-native") return "vendetta.metro.common.ReactNative";
    if (id.startsWith("@vendetta")) return id.substring(1).replace(/\//g, ".");
    return null;
  },
});
await bundle.close();

const code = await readFile(outFile);
const hash = createHash("sha256").update(code).digest("hex");
const manifest = { ...manifestSource, main: "index.js", hash };
await writeFile(resolve(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Built ${outFile} (${code.length} bytes, sha256 ${hash})`);
