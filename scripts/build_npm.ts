import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";

import { build as esbuild, stop as esbuildStop } from "esbuild";
import * as ts from "typescript";

/**
 * Builds the npm artifact in `npm/`: ESM under `esm/`, CommonJS under
 * `script/`, declarations beside both, plus the manifest that ships them.
 *
 * `package.json` is the single source of truth. Its `exports` map is the
 * public subpath surface *and* the list of files to compile — a subpath can no
 * longer be advertised without a matching source file, which is the drift that
 * `test/package_exports.test.ts` used to police by hand (npm used to derive
 * from a second, hand-maintained `entryPoints` array).
 *
 * Two `tsc` passes produce the dual-format tree: ESM and CommonJS each get
 * per-file JS and `.d.ts` (so `import` and `require` consumers resolve their
 * own typing flavour). Each public ESM entry is then bundled into a single
 * self-contained file — see "Bundle ESM entries" below — and the per-file ESM
 * modules the bundles inlined are pruned.
 *
 * Run with `bun run build`. Tests exercise the sources directly
 * (`bun test`); this script only exists to produce what npm publishes.
 *
 * @module
 */

/** Root manifest — every field the published artifact reports comes from here. */
const pkg = JSON.parse(await readFile("package.json", "utf8"));

interface ExportTargets {
  import: string;
  require: string;
}

const exportsMap = pkg.exports as Record<string, ExportTargets>;

/** `./esm/option/index.js` / `./script/option/index.js` → `./src/option/index.ts`. */
function targetToSource(target: string): string {
  return target
    .replace(/^\.\/(?:esm|script)\//, "./src/")
    .replace(/\.js$/, ".ts");
}

interface Entry {
  subpath: string;
  /** Path of the bundled ESM file inside `npm/`. */
  esm: string;
}

const entries: Entry[] = [];
for (const [subpath, targets] of Object.entries(exportsMap)) {
  const source = targetToSource(targets.import);
  // Both conditions must be built from one source, or the two module formats
  // would ship different code behind the same subpath.
  if (targetToSource(targets.require) !== source) {
    throw new Error(
      `${subpath}: "import" (${targets.import}) and "require" (${targets.require}) do not resolve to the same source file`,
    );
  }
  try {
    await stat(source);
  } catch {
    throw new Error(`${subpath}: no source file at ${source}`);
  }
  entries.push({ subpath, esm: `npm/${targets.import.slice(2)}` });
}

/**
 * Emits one `tsconfig.build.*.json` project, failing on any diagnostic so a
 * type error can never reach the published artifact.
 */
function emitProject(configPath: string): void {
  const parsed = ts.getParsedCommandLineOfConfigFile(
    configPath,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
        throw new Error(
          ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        );
      },
    },
  );
  if (!parsed) throw new Error(`could not read ${configPath}`);

  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: parsed.options,
  });
  const result = program.emit();
  const diagnostics = [
    ...ts.getPreEmitDiagnostics(program),
    ...result.diagnostics,
  ];
  if (diagnostics.length > 0) {
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCanonicalFileName: (fileName) => fileName,
        getCurrentDirectory: ts.sys.getCurrentDirectory,
        getNewLine: () => ts.sys.newLine,
      }),
    );
  }
  if (result.emitSkipped) throw new Error(`${configPath}: emit was skipped`);
}

await rm("npm", { recursive: true, force: true });
await mkdir("npm", { recursive: true });

emitProject("tsconfig.build.esm.json");
emitProject("tsconfig.build.script.json");

// ─── Point declarations at the emitted modules ──────────────────────────────
//
// `rewriteRelativeImportExtensions` rewrites the JavaScript `tsc` emits, but not
// the specifiers it writes into `.d.ts` files. A published declaration saying
// `./x.ts` would name a file the package does not ship, so every subpath would
// fail to resolve its types for `import` and `require` consumers alike.
const RELATIVE_TS_SPECIFIER =
  /(from\s+|import\s*\(\s*)(["'])(\.\.?\/[^"']+)\.ts\2/g;

async function* files(dir: string, suffix: string): AsyncGenerator<string> {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) yield* files(path, suffix);
    else if (item.name.endsWith(suffix)) yield path;
  }
}

for await (const file of files("npm", ".d.ts")) {
  const declaration = await readFile(file, "utf8");
  const rewritten = declaration.replace(RELATIVE_TS_SPECIFIER, "$1$2$3.js$2");
  if (rewritten !== declaration) await writeFile(file, rewritten);
}

// ─── Bundle ESM entries (webpack/Next.js SSR compat) ────────────────────────
//
// `tsc` emits each ESM entry as an `export * from "./x.js"` re-export chain over
// namespace-merged objects (e.g. `Option`, `Result`). That chain trips up
// webpack's SSR/RSC ESM interop — it produces a non-callable module
// (`__webpack_modules__[moduleId] is not a function`), forcing Next.js
// consumers to add `transpilePackages`. Bundling each entry down to a single
// self-contained file removes the chain and the workaround. CommonJS is left as
// `tsc` emitted it — `__createBinding` re-exports are webpack-safe.
for (const { esm } of entries) {
  const tmp = `${esm}.bundled.js`;
  await esbuild({
    entryPoints: [esm],
    outfile: tmp,
    bundle: true,
    format: "esm",
    platform: "neutral",
    logLevel: "warning",
  });
  await rename(tmp, esm);
}
await esbuildStop();

// ─── Drop ESM files the bundles inlined ─────────────────────────────────────
//
// The bundled entries are self-contained, so the per-file ESM modules `tsc` also
// emitted (`esm/option/option.js`, `esm/match/match.js`, …) are unreferenced and
// only bloat the tarball. Their `.d.ts` siblings stay: the entry `.d.ts` files
// re-export types from them. CommonJS keeps its per-file tree — it is not
// bundled.
const bundled = new Set(entries.map((entry) => entry.esm));
for await (const file of files("npm/esm", ".js")) {
  if (!bundled.has(file)) await rm(file);
}

// ─── Manifests ──────────────────────────────────────────────────────────────
//
// The published manifest is generated, not copied: the repo's `package.json`
// also carries `devDependencies` and `scripts` that must not ship. `exports`
// and the metadata fields are passed through verbatim, so `npm/package.json`
// cannot describe a different public surface than the one that was just built.
//
// `engines` is a requirement of the published artifact and is declared once, in
// the repo manifest; it is passed through rather than restated here. A missing
// value is a build error, not a field that quietly drops out of the tarball.
if (!pkg.engines) {
  throw new Error("package.json: missing engines for the npm artifact");
}
const distPkg = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  keywords: pkg.keywords,
  author: pkg.author,
  repository: pkg.repository,
  bugs: pkg.bugs,
  license: pkg.license,
  type: "module",
  main: "./script/index.js",
  module: "./esm/index.js",
  // No `types` condition: each entry's `.d.ts` sits beside its `.js`, so
  // TypeScript resolves the ESM or CommonJS declarations from whichever
  // condition it picked. Declaring one `types` target for both would hand
  // `require` consumers ESM declarations.
  exports: pkg.exports,
  // Allow-list exactly what ships (npm always adds package.json).
  files: ["esm/", "script/", "LICENSE", "README.md"],
  engines: pkg.engines,
};

await writeFile("npm/package.json", `${JSON.stringify(distPkg, null, 2)}\n`);
// Each tree declares its own module format for the `.js` files it holds.
await writeFile("npm/esm/package.json", '{\n  "type": "module"\n}\n');
await writeFile("npm/script/package.json", '{\n  "type": "commonjs"\n}\n');
await copyFile("LICENSE", "npm/LICENSE");
await copyFile("README.md", "npm/README.md");

console.log(
  `built npm artifact: ${entries.length} entries (${entries.map((e) => e.subpath).join(", ")})`,
);
