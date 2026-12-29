---
name: "npm-esm-bundling"
description: "This repo's npm package ships webpack/Next.js-SSR-safe ESM. Trigger when working on scripts/build_npm.ts, when a Next.js/webpack consumer reports `__webpack_modules__[moduleId] is not a function` against @ghaerdi/rustify, or when revisiting how the npm artifact is produced. Covers why the tsc-emitted ESM `export *` re-export chain breaks webpack SSR, the esbuild bundling + per-file pruning + `files` allowlist in the build script, and how to verify the tarball."
version: 4
created: "2026-08-15"
updated: "2026-12-29"
---

## When to Use

- Editing `scripts/build_npm.ts` (the npm artifact builder) or the `exports` map in `package.json` that drives it.
- A Next.js or webpack consumer reports `__webpack_modules__[moduleId] is not a function` against `@ghaerdi/rustify`.
- Reviewing what the published npm tarball contains (esm/ vs script/), why it's bundled on the ESM side but not CJS, or whether transpilePackages is still needed on the consumer side.

## Procedure

1. `bun run build` (`scripts/build_npm.ts`) is a three-phase build and takes **no third-party build tool**: two `tsc` projects plus `esbuild`.
2. Phase 1 — `tsc -p tsconfig.build.esm.json` and `tsc -p tsconfig.build.script.json` emit the dual tree: ESM (`npm/esm/`, `{"type":"module"}`) and CommonJS (`npm/script/`, `{"type":"commonjs"}`), each with per-file `.js` **and** `.d.ts`, so `import` and `require` consumers each resolve their own typing flavour. Entry points are derived from `package.json`'s `exports` map (`./esm/option/index.js` → `src/option/index.ts`), which is why there is no second hand-maintained entry list to drift.
3. Phase 1b — the build rewrites `.ts` specifiers to `.js` **in the emitted `.d.ts` files**. `tsc`'s `rewriteRelativeImportExtensions` only rewrites the JavaScript it emits; without this pass the published declarations would point at files the package does not ship. `test/consumer/cross_entry.check.mjs` asserts no `.ts` specifier survives.
4. Phase 2 — esbuild-bundle each ESM entry into ONE self-contained file: `esbuild({ entryPoints:[entry], bundle:true, format:"esm", platform:"neutral" })`, written to a temp path then `rename`d over the entry (esbuild refuses to overwrite its input file). Each bundled entry has zero imports and one explicit `export { ... }` — webpack-safe, and consumers drop `transpilePackages`.
5. Phase 3 — bundling orphans the per-file ESM `.js` modules (nothing imports them anymore). Prune every `.js` under `npm/esm/` that is not a bundled entry; keep all `.d.ts` (the entry `.d.ts` still re-exports types from them) and keep the whole `npm/script/` tree, which is live because unbundled CJS requires its siblings.
6. The published manifest is generated, not copied: `files: ["esm/", "script/", "LICENSE", "README.md"]` (allowlist, so stray source/artifacts never ship — npm always adds package.json), `main`/`module`, `engines: { node: ">=18" }`, and `exports` passed through verbatim from the repo `package.json`. Metadata — `name`, `version`, `description`, `keywords`, `author`, `repository`, `bugs`, `license` — is copied from that same file, so edit package.json, never the script's field list.
7. No `types` condition in `exports`: each entry's `.d.ts` sits beside its `.js`, so TypeScript picks the ESM or CJS declarations matching the condition it resolved. Declaring one `types` target for both would hand `require` consumers ESM declarations and produce TS1479.
8. Dev dependencies (`typescript`, `esbuild`, `@types/bun`, `jsr`) live in `package.json` and are installed by `bun install` into a gitignored `node_modules/`; `bun.lock` pins them. Formatting and type-checking use Bun's built-ins (`bun fmt`, `bun check`), not packages.
9. Verify: `bun run test:artifact` (builds, then runs `test/consumer/cross_entry.check.mjs` under Node), then `cd npm && npm pack --dry-run` — confirm dead ESM `.js` are gone, the tarball is ~64 files, and no `src/`/lockfiles slip in.

## Pitfalls

- esbuild throws `Refusing to overwrite input file` if `outfile` equals the entry — always bundle to a temp file then rename.
- Never delete the per-file `.d.ts` even after bundling: the entry `.d.ts` re-exports from them for TYPE declarations (a tsc consumer still narrows `match(value).with(P.string, ...)` to `string`). Only the dead `.js` modules are removable.
- `rewriteRelativeImportExtensions` in `tsconfig.build.*.json` is required for the emitted JS (`./x.ts` → `./x.js`), but it does NOT touch declarations. Both halves are needed; the build's rewrite pass covers the second.
- Leaning only on `.npmignore` (a denylist) is fragile — an explicit `files` allowlist is the robust default and self-documents the shipped contents.
- The webpack SSR error is NOT a rustify code bug and is not fixed by any TypeScript compiler choice (tsc/esbuild all emit the same `export *` chain) — bundling the ESM entries is the fix.
- The npm ESM/`esm` dir and CJS/`script` dir are opposite: you bundle ESM (its `export *` is the problem) and leave CJS (its `__createBinding` is fine).
- `npm pack --dry-run` from the repo root packs the WRONG thing (repo files). Run it from inside `npm/` where the generated package.json lives.
- `bun run build` deletes `npm/` first — never point `test:artifact` at a stale tree, and expect the artifact to vanish mid-run.

## Verification

1. `bun run build` completes and `npm/esm/index.js` + `npm/esm/{option,result,match,immutable}/index.js` each have zero `export * from` (grep) and one top-level `export { ... }`.
2. Dead per-file ESM `.js` are gone (e.g. `npm/esm/option/option.js`), their `.d.ts` remain, and every `npm/esm/**/*.d.ts` references `./x.js`, never `./x.ts`.
3. `cd npm && npm pack --dry-run` shows ~64 files, and `grep -c "src/"` in the listing is 0.
4. `bun run test:artifact` reports 30/30 checks (both entries, four markers, narrow guards, subpath resolution, declaration specifiers).
5. Runtime + types: node ESM import and CJS require both work; a strict tsc consumer type-errors on `const x: number = match("a").with(P.string, s => s).exhaustive()`.
6. `gh`-side: a newly published version's tarball on the npm registry shows the same slim contents; downstream Next.js consumers need no `transpilePackages`.
