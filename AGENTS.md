# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project

rustify — a TypeScript monad library inspired by Rust: `Result`, `Option`, and
`match()` for safe error handling and null management. Zero runtime
dependencies. Dual-published to npm (`@ghaerdi/rustify`, compiled artifact) and
JSR (`@ghaerdi/rustify`, TypeScript source). Runtime: Bun (no Deno); the
published npm artifact stays Node-compatible (ESM + CommonJS,
`engines.node >= 18`).

## Commands

- `bun run check` — type-check all source and tests (`tsc -p tsconfig.json`)
- `bun run test` — run the full test suite (`bun test`); includes the JSR
  publish-set guard, which runs `jsr publish --dry-run`
- `bun run fmt` / `bun run fmt:check` — format / format check (Biome)
- `bun run lint` — lint (Biome)
- `bun run build` — build the npm artifact (`npm/`) from `src/` with `tsc` +
  esbuild — see below
- `bun run test:artifact` — build, then check the artifact's entry points under
  Node (`test/consumer/cross_entry.check.mjs`)
- `bun run jsr:check` — `jsr publish --dry-run` on its own (the suite already
  runs it)
- `bun run jsr:publish` — publish the TypeScript source to JSR (`jsr` CLI, not
  Deno)
- `devenv test` — validate the dev environment (git-hooks + `bun run check`);
  `devenv shell` enters it

`scripts/build_npm.ts` derives its entry points from the `exports` map in
`package.json` (the source of truth for the npm subpath surface and the
published metadata), emits ESM (`npm/esm`) and CommonJS (`npm/script`) with
`tsc`, bundles each ESM entry with esbuild into a self-contained file
(webpack/Next.js SSR compat), prunes the per-file ESM `.js` the bundles
inlined, and writes the published manifest (`files` allowlist, `engines`,
`main`/`module`). This is what CI runs before publishing to npm (see Release).

The JSR surface lives in `jsr.json` (source paths, `publish.include` allowlist)
and is independent of `package.json`; `test/package_exports.test.ts` fails if the
two export maps or the two versions disagree.

Tests and checks run natively under Bun; `bun install` installs the dev
dependencies (`typescript`, `esbuild`, `@biomejs/biome`, `@types/bun`, `jsr`)
from `bun.lock` into a gitignored `node_modules/`.

## Layout

```
src/
  index.ts          — module doc + re-exports
  option/           — Option monad (Some/None; strategy impl for mutating methods)
  result/           — Result monad (Ok/Err; immutable variants)
  match/            — match() pattern matching
  immutable/        — Immutable<T> deep readonly utility type
  utils.ts          — shared helpers
scripts/
  build_npm.ts      — npm artifact builder (tsc + esbuild), run by `bun run build`
test/
  option.test.ts, result.test.ts, match.test.ts, immutable.test.ts,
  subpattern.test.ts, readme_subpattern.test.ts, gaps.test.ts,
  error_rendering.test.ts, package_exports.test.ts
  support/          — test-only helpers (compile-time assertions, text imports)
  types/            — compile-time-only cases, checked by `bun run check`
  consumer/         — checks the built artifact under Node (`test:artifact`)

.agents/skills/     — project skills, versioned in git (see self-improve skill)
```

## Conventions

- Monad module architecture: `types.ts` (internal interfaces) + one file per
  variant + public module file + `index.ts` re-exports. See
  `.agents/skills/monad-module-conventions` for the full layout.
- JSDoc on public interfaces only; `@internal` on internals; `@inheritDoc` on
  implementations; `@example` on user-facing methods; `@module` on entrypoints.
- No `as any` anywhere in `src/`.
- All relative imports use explicit `.ts` extensions.
- Tests: `describe`/`test`/`expect`/`mock` from `bun:test` (Jest-style matchers;
  keep mocks as `mock(fn)` and assert with `expect(fn).toHaveBeenCalledTimes(n)`
  / `expect(fn.mock.calls[0]).toEqual([...])`). Compile-time assertions use
  `assertType`/`IsExact` from `test/support/assert_type.ts`.
- Biome owns formatting, linting and import order; the rules that are off
  (`noExplicitAny`, `noNonNullAssertion`, `noConstructorReturn`) are deliberate —
  see `biome.json` and the comments at the sites that need them.
- Commits run devenv git-hooks (alejandra, deadnix, biome, tsc) — hooks live in
  `devenv.nix`; the generated `.pre-commit-config.yaml` is not hand-edited. The
  hooks run the tools from `node_modules`, so `bun install` must have run.
- `package.json` keywords mirror the GitHub repo topics 1:1 (same token set; GH
  topics are kebab-case). `scripts/build_npm.ts` ships them verbatim to the npm
  `keywords` field, so edit package.json, then `gh api .../topics` to keep
  GitHub in sync.

## Release

Version bumps + CHANGELOG + git tag + draft GitHub release: follow the
`release-workflow` and `release-notes` skills (`.agents/skills/`).

Publishing is automated — `.github/workflows/publish.yml` runs on the GitHub
`release: published` event and publishes **both** registries from CI, no tokens
(OIDC), after a `verify` job gates the tagged tree:

- **JSR**: `jsr publish` (TypeScript source, SLSA provenance). The `jsr` CLI is
  a dev dependency — no Deno CLI is involved.
- **npm**: `bun run build` (compiled `npm/` from `tsc` + bundled ESM entries)
  then `npm publish` via trusted publishing; the npm dist-tag derives from the
  tag's pre-release label (`-beta.N` → `beta`, stable → `latest`).

Bump the version in BOTH `package.json` and `jsr.json` to the exact release
version before tagging — the workflow's version guard fails on a mismatch with
`package.json`, and `test/package_exports.test.ts` fails if the two manifests
disagree.

## Docs

Keep README.md, AGENTS.md, and JSDoc in sync with the code. After a session with
meaningful changes, run the `self-improve` skill to reconcile docs and capture
patterns.
