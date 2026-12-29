# Changelog

## 2.4.0-beta.4

### Toolchain

- **TypeScript upgraded to 7.1.2.** The npm build no longer uses the in-process
  compiler API (`createProgram`, `getPreEmitDiagnostics`), which TypeScript 7
  removed from the package root. `scripts/build_npm.ts` now invokes the local
  `tsc` binary for each `tsconfig.build.*.json` project and relies on
  `noEmitOnError` to keep diagnostics out of the artifact.
- **`tsconfig.build.script.json` drops `moduleResolution: "Node10"`,** which
  TypeScript 7 removed; the CommonJS pass uses the default resolution instead.
- **Type-check and build are several times faster.** On this repository,
  TypeScript 7 compiles roughly 8–10× faster than TypeScript 5.9.

## 2.4.0-beta.3

### Toolchain

- **Formatting and type-checking moved to Bun's built-ins.** `bun fmt`
  (configured in `bunfig.toml` to match the former Biome settings, including
  import sorting) replaces `biome format`, and `bun check` replaces
  `tsc -p tsconfig.json` for `bun run check`. Biome is removed:
  `@biomejs/biome`, `biome.json` and the `bun run lint` script are gone — Bun
  ships no linter, so there is no lint step in local scripts or CI. TypeScript
  remains a dev dependency for `scripts/build_npm.ts`.
- **The source was reformatted once by Bun's formatter.** Layout only — the
  library's public surface and behaviour are unchanged, and stale Biome
  suppressions were dropped.
- **devenv and CI use the same commands.** The git-hooks switch from
  `biome`/`tsc` to `fmt`/`check`; `devenv.nix` moves Bun into the `javascript`
  language module and adds `git` and `worktrunk` to the shell. CI drops the lint
  step.

### Documentation

- README and AGENTS.md (plus the project skills) now reference `bun fmt` /
  `bun check` and the `bunfig.toml` formatter config in place of Biome.

### Tests

- Added `Option.takeIf` coverage for predicate error propagation: a throwing
  predicate propagates the error without mutating the option, and `None` skips
  the predicate entirely.

## 2.4.0-beta.2

### Toolchain

- **The repository is migrated from Deno to Bun.** Bun is now the runtime, the
  test runner, the script runner and the package manager. Nothing in `src/`
  changed behaviour: the sources were already runtime-agnostic TypeScript, and
  the published artifact still supports Node (`import` **and** `require`,
  `engines.node >= 18` — declared once in the repo `package.json` and passed
  through by the build, which fails rather than shipping an artifact without it).

  | Concern       | Before                       | After                                     |
  | ------------- | ---------------------------- | ----------------------------------------- |
  | Config        | `deno.json`, `deno.lock`     | `package.json`, `bun.lock`, `tsconfig.*`  |
  | JSR surface   | `deno.json` exports/publish  | `jsr.json`                                |
  | Type check    | `deno check src/ test/`      | `bun run check` (`tsc`)                   |
  | Tests         | `deno test` (`@std/testing`) | `bun run test` (`bun:test`)               |
  | Format / lint | `deno fmt`, `deno lint`      | `bun run fmt`, `bun run lint` (Biome)     |
  | npm artifact  | `@deno/dnt` + esbuild        | `tsc` + esbuild (`scripts/build_npm.ts`)  |
  | JSR publish   | `deno publish`               | `jsr publish` (`jsr` CLI)                 |

  The npm build is now repo code rather than a third-party compiler wrapper: it
  derives its entry points from the `exports` map in `package.json` and emits ESM
  (`esm/`), CommonJS (`script/`) and declarations for both. The ESM entries are
  still bundled into one self-contained file each for webpack/Next.js SSR
  compatibility, and the per-file ESM modules the bundles inline are still
  pruned.
- **JSR publishing continues, without Deno.** The JSR surface moved from
  `deno.json` into its own `jsr.json` (source paths and the `publish.include`
  allowlist), and publishing now runs through the `jsr` CLI — a dev dependency,
  so `bun run jsr:publish` and `jsr publish --dry-run` need no Deno install. The
  publish workflow still publishes both registries from a released tag, in
  parallel, behind the same `verify` gate.
- **`package.json` no longer ships in the JSR tarball.** Its `exports` map points
  at `./esm/*.js` and `./script/*.js`, which only exist in the npm build, so a
  JSR consumer would have received a manifest naming files absent from the
  tarball; JSR resolves the package through `jsr.json`, which already carries the
  name, version, license, exports and `publish.include`. The published set is
  now 22 paths — the 18 files under `src/` plus four root files (`CHANGELOG.md`,
  `jsr.json`, `LICENSE`, `README.md`) — and `test/publish_set.test.ts` asserts
  exactly that set, so reintroducing the manifest turns the suite red.
- **CI builds the artifact on every change.** The npm artifact is produced by
  repo code now, so `ci.yml` builds it and runs the entry-point check on every
  push and pull request instead of leaving breakage to a release. Both workflows
  run the toolchain out of `bun.lock`, so CI and a local `bun run check` agree.
- **One repo-wide reformat.** Formatting moved from `deno fmt` to Biome, and 43
  files were reflowed: import order, line wrapping of conditional types, call
  arguments and object literals. Layout only — no expression, type or comment
  in the library changed.
- **The published tarball is slightly slimmer**, with no change to its public
  surface: `esm/utils.js` (unreferenced once the entries are bundled) is no
  longer shipped, and the declarations now reference `./x.js` instead of
  `./x.ts` — the source `.ts` specifiers were never resolvable by a consumer's
  type check.
- The internal value renderer in `src/utils.ts` is renamed `toString` →
  `renderValue`. It is `@internal` and not part of the exported API; the rename
  keeps Biome's `noShadowRestrictedNames` rule enabled. No `import` or method
  in the public API is affected.

### Tests

- The suite runs on `bun:test` (652 tests). `@std/testing/bdd`,
  `@std/expect`, `@std/testing/mock` and `@std/testing/types` are replaced by
  `describe`/`test`/`expect`/`mock` from `bun:test` and two local helpers in
  `test/support/` (`assertType`/`IsExact`, and the `*.md` import declaration).
- `test/publish_set.test.ts` now drives the `jsr` CLI instead of `deno publish`
  and asserts the exact publish set against a **clean** tree: the spawn omits
  `--allow-dirty`, so a green run means the committed content is what would ship
  (the interactive `bun run jsr:check` keeps the flag).
  `test/package_exports.test.ts` guards **both** export maps — `jsr.json` and
  `package.json` must list the same subpaths, point at the same source files,
  and carry the same version.
- `test/consumer/cross_entry.check.mjs` (`bun run test:artifact`) additionally
  asserts that every exported subpath ships a module **and** a declaration in
  both trees, and that no declaration references a `.ts` file.

## 2.4.0-beta.1

### New Features

- **`Result.err(sub)`** — handle one variant of a discriminated error union per
  case, without nesting `match` chains:

  ```typescript
  type AppError = { kind: "not_found"; id: string } | {
    kind: "io";
    code: number;
  };

  match(r)
    .with(Result.ok, (v) => `ok: ${v}`)
    .with(Result.err({ kind: "not_found" }), (e) => `missing ${e.id}`)
    .with(Result.err({ kind: "io" }), (e) => `io ${e.code}`)
    .exhaustive();
  ```

  Each case removes the variants it covers from the exhaustiveness accounting,
  so `.exhaustive()` names the variant you forgot. Used bare — `Result.err` — it
  matches every `Err`, exactly as before.
- **`Result.ok(sub)`** — the symmetric form for a discriminated success union:
  `.with(Result.ok({ status: "ready" }), …)` matches only the `Ok` results whose
  unwrapped value matches, and removes that variant from the accounting. `ok`
  and `err` are built by one shared factory, so they cannot drift apart.

  Both markers require the sub-pattern at the type level: `Result.err()` is a
  compile error (`TS2554`), and the bare pattern is expressed by passing
  `Result.err` itself, so the two forms cannot be confused. A misspelled
  sub-pattern (`{ kynd: "io" }`) still compiles — its parameter is an
  unconstrained `<const P>(sub: P)` — but it never matches at runtime: the
  variant it was meant to cover stays unhandled, and `.exhaustive()` reports it
  (see Fixes).

  Additive and semver-MINOR: existing `.with(Result.ok, …)` /
  `.with(Result.err, …)` call sites compile and narrow exactly as they did
  before — nothing to migrate.
- **`Option.some(sub)`** — the sub-pattern form is no longer `Result`-only.
  `.with(Option.some({ status: "ready" }), …)` matches only the `Some` options
  whose unwrapped value matches, narrows the handler to that variant, and
  removes it from the exhaustiveness accounting:

  ```typescript
  const optLabel = (o: Option<Payload>) =>
    match(o)
      .with(Option.some({ status: "ready" }), (p) => `ready: ${p.data}`)
      .with(Option.some({ status: "pending" }), () => "pending")
      .with(Option.none, () => "none")
      .exhaustive();
  ```

  Used bare — `Option.some` — it matches every `Some`, exactly as before.
  `Option.none(sub)` does not exist: `None` carries no inner value to match.
  `Option.some`, `Result.ok` and `Result.err` are now built by one shared
  factory (`extractPattern`, internal to the match module), so the three cannot
  drift apart.

### Changed

- **The `exhaustive()` diagnostic now names the missing variant on the `Ok` and
  `Some` sides too.** Previously an unhandled `Ok` variant reported the
  container (`unhandled case { isOk: true }`) while an unhandled `Err` variant
  reported the variant (`unhandled case { kind: not_found }`). It now reports
  the discriminant in both directions:

  | Input                                         | Before            | After               |
  | --------------------------------------------- | ----------------- | ------------------- |
  | `T` discriminated on `kind`, one variant left | `{ isOk: true }`  | `{ kind: pending }` |
  | `T` discriminated on `type`, one variant left | `{ isOk: true }`  | `{ type: square }`  |
  | both `T` and `E` incomplete                   | `{ isOk: true }`  | `{ kind: pending }` |
  | `Option.some(sub)`, one variant left          | `{ __tag: some }` | `{ kind: pending }` |

  Payloads whose discriminant key is not one of `type` / `kind` / `__tag` (say
  `status`, or `code`, or a primitive) keep the container name —
  `{ isOk: true }` / `{ __tag: some }` — because there is no discriminant to
  name. `T = any` and `T = unknown` are likewise unchanged.

  This is diagnostic text, not API: the same code still fails to compile at the
  same call site, just with a more precise message. If you snapshot the exact
  `TS2349` string, expect the 4 changed rows above.

### Fixes

- **The entry points now agree on identity.** `Option.isOption` and
  `Result.isResult` used `instanceof` against the bundle's own classes, so a
  `Some` created by `@ghaerdi/rustify/option` was invisible to the root entry —
  and `match(value).with(Option.some, …)` fell through to `exhaustive()` at
  runtime. Both guards now also accept a non-enumerable, realm-wide
  `Symbol.for("rustify.option" | "rustify.result")` brand installed by the
  constructor, so ESM and CJS entries (and their subpaths) recognise each other.
  `{...Some(1)}` and duck-typed lookalikes stay rejected, and
  `Object.keys`/`JSON.stringify`/`deepStrictEqual` are unchanged.
- **The instance guards now narrow their receiver.** `Option.isSome()`,
  `Option.isNone()`, `Result.isOk()` and `Result.isErr()` are type predicates,
  so `if (result.isOk())` narrows to exactly `Ok<T, E>` and the else branch to
  exactly `Err<T, E>` — no intersection residue, so an invariant
  `Equals<typeof narrowed, Ok<T, E>>` holds. The literal returns (`isOk(): true`
  on `Ok`) are unchanged, so pattern matching and exhaustiveness accounting keep
  working.
- **`None()` is the bottom of the `Option` lattice.** `None<T = never>()` means
  a bare `None()` in a callback no longer poisons the result:
  `Some(5).andThen(() => None())` is `Option<never>`, not `Option<unknown>`. To
  keep the common composition compiling, `or`, `orElse` and `xor` now widen to
  `Option<T | U>` (`None().or(Some(10))` is `Option<number>`,
  `Some(1).or(Some("a"))` is `Option<number | string>`).
- **`filter` keeps a type predicate.** `Option.filter((v): v is S)` now returns
  `Option<S>` instead of widening back to `Option<T>`.
- **`flatten()` and `transpose()` infer from the receiver.**
  `Some(Some(5)).flatten()` is `Option<number>`, `Some(Ok(5)).transpose()` is
  `Result<Option<number>, never>`, and `Result<Option<T>, E>.transpose()` no
  longer fails with `TS2684` on a widened union. A bare `None()` is
  `Option<never>`, so `None<never>()` is redundant.
- **`Immutable<T>` preserves tuple positions, freezes readonly-array elements,
  and keeps functions callable.** `Immutable<[string, number]>` is
  `readonly [string, number]` (it used to collapse to
  `readonly (string | number)[]`), `Immutable<readonly { a: string }[]>` is
  deeply readonly rather than element-mutable, and a function type with declared
  parameters stays callable instead of degrading to `{}`.
- **`contains(NaN)` reported `false` for a value that does contain `NaN`.**
  `Some(NaN).contains(NaN)` and `Ok(NaN).contains(NaN)` compared with `===`,
  which is false for `NaN` against itself. Both now add an explicit `NaN` check,
  so a `Some`/`Ok` holding `NaN` answers `true` for `NaN`. The rest of the
  semantics are untouched: `contains` still uses `===` (so `0` / `-0` stays
  `true`), and no coercion is introduced.
- Sub-pattern matching is documented as what it is: **structural over the listed
  subset**. `Result.err({ code: 13 })` matches an error carrying `code: 13` with
  or without a discriminant, and a misspelled discriminant (`{ kynd: "io" }`)
  never matches at runtime. Unlike a plain shape pattern, a sub-pattern does not
  raise a targeted excess-property error for the typo, because its parameter is
  an unconstrained `<const P>(sub: P)` rather than `Pattern<T>` — binding it to
  `Pattern<T>` would reject the subset form entirely. `.exhaustive()` remains
  the safety net.

### Documentation

- Added the **Patterns** wiki page: five patterns for robust TypeScript —
  discriminated unions, errors as values, exhaustive matching (including the new
  sub-pattern forms), immutability, and parsing at the boundary. Every example
  was executed against the library before publishing, and the README links to
  it.
- Corrected three JSDoc/README examples that documented output the code does not
  produce: `Result.from`'s error mapping (reachable with `unwrapErr()`, not
  `.err()`), `Option.traverse`'s real return type, and an `Immutable<T>` bullet
  that had been spliced into the middle of another one.
- `contains()` JSDoc now states the `NaN` exception instead of promising plain
  `===` semantics.

### Tests

- Sub-pattern coverage: runtime tests for `Result.ok(sub)` / `Result.err(sub)` /
  `Option.some(sub)` (case order, `matches()`, `P.*` guards, subset matching,
  misspelled discriminants) plus 28 sub-pattern compile-time cases under
  `test/types/` and an executable test that runs the README examples and asserts
  their declared output.
- Closure hygiene: thrown errors from `map`, `mapErr`, `andThen`, `orElse`,
  `inspect` and `inspectErr` propagate unchanged; `Result.iter` stays lazy;
  `intoOk` / `intoErr` narrow at the type level. `contains(NaN)` is covered on
  both `Some` and `Ok`, and fails against the pre-fix code.
- Coverage-gap suite (79 suites, 207 tests): mutating `Option` methods (`take`,
  `takeIf`, `insert`, `replace`, `getOrInsert*`), special values (`NaN`,
  `Symbol`, `BigInt`, `-0`), `cloned()` fallbacks, empty `traverse`/`all` inputs
  and nested `P.*` combinators. Line coverage 97.3% → 98.8%, functions 93.7% →
  95.3%.

### Infrastructure

- **The release path verifies the tagged tree before publishing.** `ci.yml` only
  runs on push and pull request to `main`, so nothing checked the exact commit
  being released, and the two publish jobs run in parallel — a tree that failed
  `deno test` could still have landed a JSR version that the npm job then failed
  on, immutably. A `verify` job now runs `deno task check`, `deno task test` and
  `deno task test:artifact` against the tag, and both publish jobs
  `needs: verify`.
- **The JSR tarball is an allowlist.** `publish.exclude` was a blocklist, so the
  tarball had been shipping `.github/workflows/**`, `.agents/skills/**`,
  `devenv.*` and `AGENTS.md` since 2.3.0 — 2.3.0's manifest lists 20 of its 38
  files outside `src/`. `publish.include` now names `src/` plus the six root
  files, so a new root file cannot reach a registry without someone deciding it
  should. `test/publish_set.test.ts` asserts the exact 24-path dry-run set — the
  dry-run output rather than `deno.json`, because a config that agrees with
  itself cannot fail.
- **CI runs the documented task, not a hand-copied equivalent.**
  `deno task test` carries `--allow-run=deno` for the tarball assertion in
  `test/publish_set.test.ts`, so a bare `deno test` fails it with `NotCapable`;
  `ci.yml` and the `verify` job now call `deno task test`.
- `.worktrees/` — per-task checkouts used by the kanban board — is excluded from
  the Deno module graph and from git. `deno test` no longer type-checks stale
  copies of `src/`, and `deno publish --dry-run` stopped listing 153 worktree
  files in the published set.

## 2.3.0

_(Folds the four pre-release entries `2.3.0-beta.1` … `2.3.0-beta.4`.)_

### New Features

- **`Immutable<T>`** — deeply immutable version of a type. Recursively makes all
  properties `readonly` and converts mutable collections to their readonly
  counterparts: `Array` → `ReadonlyArray`, `Map` → `ReadonlyMap`, `Set` →
  `ReadonlySet`. Built-in types where `readonly` properties cannot prevent
  mutation (`Date`, `RegExp`, `Promise`, `WeakMap`, `WeakSet`) and
  already-readonly collections pass through unchanged. Functions also pass
  through unchanged. Exported from the package root and as the `./immutable`
  subpath.
- **`Mutable<T>`** — deep inverse of `Immutable<T>`, recursively removes
  `readonly` modifiers and converts `ReadonlyArray`/`ReadonlyMap`/`ReadonlySet`
  back to their mutable counterparts. Useful as an escape hatch when mutation is
  intentional — pair with an `InPlace` suffix naming convention.
- **`Option.asSlice()`** — returns `[value]` for `Some` and `[]` for `None`,
  mirroring Rust's `Option::as_slice` (stabilized in Rust 1.75). Treats an
  `Option` as a zero-or-one-element collection, e.g. in `flatMap` over arrays of
  options.
- **`Result.all` / `Option.all`** — combine an array or tuple of
  `Result`/`Option` values into a single one, short-circuiting on the first
  `Err`/`None`. Literal arrays keep their tuple type (`Promise.all`-style);
  `Result` error types unify into a union. Rust's iterator `.collect()`
  semantics.
- **`Result.traverse` / `Option.traverse`** — map each element through a
  function returning a `Result`/`Option`, then combine (map + `all`); `fn` stops
  being called at the first failure.

### Bug Fixes

- **Cross-bundle `PATTERN` symbol mismatch.** `Symbol("rustify.match.pattern")`
  created a unique symbol per bundle, so mixing imports from `@ghaerdi/rustify`
  and `@ghaerdi/rustify/match` (or `./option`, `./result`) caused the matcher to
  fail with `No pattern matched the value {}`. Switched to `Symbol.for()` so all
  ESM bundles share the same global symbol. Backported to `2.2.2`.

### Improvements

- **npm package metadata now comes from `package.json` as the single source of
  truth.** `scripts/build_npm.ts` previously hardcoded the description,
  keywords, author, repository, bugs, and license; it now reads them straight
  from the repo `package.json` so the published `npm/package.json` can't drift
  from what `deno publish` sees. Only dnt-specific outputs (`files`, `engines`)
  stay defined in the script.
- **Trimmed and focused the npm keywords.** Added `match` and
  `pattern matching`; removed the redundant `optional`, `null safety`, and
  `maybe` tags. The description was rewritten to match the current
  `src/index.ts` API ("Rust-style algebraic types..."). No runtime or type-level
  changes.
- **npm ESM build is now bundled for webpack/Next.js SSR compatibility.** The
  published ESM entries (`index`, `option`, `result`, `match`) previously were
  `export * from` re-export shims over namespace-merge objects (`Option`,
  `Result`); webpack's SSR/RSC interop could produce a non-callable module
  (`__webpack_modules__[moduleId] is not a function`), forcing consumers to add
  `transpilePackages`. The `build:npm` task now bundles each ESM entry with
  esbuild into a single self-contained file (`export { ... }`, no
  star-re-exports). The CJS (`script/`) output is unchanged and was already
  webpack-safe. `deno.json` picks up `esbuild` as a dev dependency
  (`nodeModulesDir: "auto"`); `deno.lock` pins `esbuild@0.28.2`. The published
  API is identical.
- **Dead per-file ESM modules dropped from the npm tarball.** Once each ESM
  entry is bundled, the per-file `.js` modules dnt also emitted
  (`esm/option/option.js`, `esm/match/match.js`, …) are unreferenced, so
  `build:npm` removes them after bundling. Their `.d.ts` siblings stay: the
  entry `.d.ts` files re-export from them for types.
- **Explicit `files` allowlist in the published npm package.** The generated
  manifest now ships exactly `esm/`, `script/`, `LICENSE` and `README.md`,
  keeping stray source and build artifacts out of the tarball.

### Documentation

- Moved the full API reference out of the `README` into a **library wiki**
  (`github.com/ghaerdi/rustify/wiki`): per-type pages for `Option`, `Result`,
  and `match`, plus `Installation` and `Examples`. The `README` now keeps a
  condensed overview (intro, install, a `match()`-based basic usage example, a
  `Result.from`/`Result.fromAsync` wrapping example) with links to the wiki.
  Wiki internal links navigate to pages instead of raw `.md` files.
- Added a dedicated Deno install section, `bun` / `bunx jsr` install
  instructions, and simplified npm/jsr registry examples in the `README`.
- Added `match()` to the `README` basic usage example, and a `Result.from` /
  `Result.fromAsync` example for wrapping throwing functions.
- Documented `Immutable<T>` in the `README` (feature list plus a "Deep
  immutability" section) and in `AGENTS.md`'s layout.
- Reconciled `AGENTS.md`, `README.md` and the `npm-esm-bundling` /
  `release-workflow` skills with the esbuild-bundled npm build (single ESM
  entries, dead-file pruning, `files` allowlist); fixed a stale `build:npm`
  metadata description, and aligned `package.json` keywords with the GitHub repo
  topics.
- Captured the tuple-preservation and tag-move pitfalls in the
  `monad-module-conventions` / `release-notes` skills, and the OIDC npm
  publishing requirements (trusted publishing, npm CLI ≥ 11.5.1) in
  `release-workflow` and `AGENTS.md`.

### Tests

- 56 new tests: 40 type-level tests for `Immutable<T>` (primitives, functions,
  collections, nested structures, built-ins that pass through unchanged) and
  `Mutable<T>` (including `Immutable`/`Mutable` inverse and idempotency), plus
  runtime tests for `Option.asSlice()` (3), `Option.all` / `Option.traverse` (6)
  and `Result.all` / `Result.traverse` (7) covering all-`Some`/`Ok` results,
  first-`None`/`Err` short-circuiting, tuple-type preservation, error-type
  union, empty input, and short-circuiting of the mapper function.

### Infrastructure

- Bumped `ci.yml` and `publish.yml` GitHub Actions versions (`actions/checkout`
  v7, `denoland/setup-deno` v2, `actions/setup-node` v7).
- Git-ignore the local `wiki/` checkout.

## 2.2.1

### Fixes

- **JSR documentation coverage is now 100%** (was 50%) — JSR's "Has docs for
  most symbols" score criterion now passes. The `option`, `result`, and `match`
  entrypoints used named re-exports (`export { X } from "..."`), which JSR's
  docs pipeline emits as undocumented declarations; they now use `export *`
  barrels, preserving each symbol's JSDoc.

### Refactoring

- Switched the `option/`, `result/`, and `match/` index files to `export *`
  barrel exports, and marked the internal `match` symbols (`PATTERN`,
  `PatternToValue`) with `@internal` JSDoc so they stay out of the public API.

### Documentation

- Added `AGENTS.md`, a `self-improve` skill, and updated module conventions;
  moved the project's agent skills into the repository (`.agents/skills/`).

### Refactoring

- **npm package now ships compiled output via `deno dnt`** — the npm artifact
  (`npm/`) is built from `src/` with a `build:npm` task, emitting ESM + CommonJS
  - `.d.ts` with import specifiers rewritten from `.ts` to `.js`. JSR keeps
    publishing TypeScript source unchanged (`deno publish`). Consumers bundling
    rustify (webpack, Next, Vite, etc.) no longer need to transpile the package
    themselves — previously npm shipped raw `.ts` source, which non-Deno
    bundlers could not parse.

### Infrastructure

- Added `scripts/build_npm.ts` (`@deno/dnt`), a `deno task build:npm`, and
  `deno.json` `publish.exclude` entries keeping `npm/`, `scripts/`, and `test/`
  out of the JSR package. Versions are read from `package.json` as the single
  source of truth.

## 2.2.0

### Breaking Changes

- **`Option<T>` is now a discriminated union** — was a single interface, now
  `OptionImpl<T, "some"> | OptionImpl<T, "none">` with a literal `__tag`
  property. Values created with `Some()`/`None()` and every method work
  unchanged; only code that extended or implemented the old `Option<T>`
  interface (or referenced the internal strategy types) needs to adapt — the
  method surface now lives on the internal `OptionMethods<T>` interface.

### New Features

- **`match` module — type-safe pattern matching for any value** (inspired by
  [ts-pattern](https://github.com/gvergnaud/ts-pattern) and
  [megamatch](https://github.com/Snowflyt/megamatch)):
  - `match(value)` builds a chain of `.with(pattern, handler)` cases, terminated
    by `.exhaustive()` (throws if nothing matched), `.otherwise(handler)` (a
    default case), or `.run()` (returns `undefined` if nothing matched).
  - Patterns are plain values (literals, object shapes, arrays) or composable
    guards from the `P` namespace: `P.any`, `P.string`, `P.number`, `P.boolean`,
    `P.bigint`, `P.symbol`, `P.nullish`, `P.array`, `P.instanceOf`, `P.union`,
    `P.when`, `P.not`, `P.optional`.
  - `matches(value, pattern)` — standalone predicate form.
  - **Compile-time exhaustiveness**: `.exhaustive()` is a _property_ that
    becomes a non-callable `NeverCase<...>` carrying a readable message
    (`NeverCase<"NonExhaustive: unhandled case { type: rect }">`) when input
    union members are unhandled — the error fires at the `.exhaustive()` call
    site, whether or not the result is used. `.run()` is exhaustiveness-aware:
    it excludes `undefined` from its return type when the input is fully
    covered.
  - **First-class `Option`/`Result` patterns** — `Option.some` and `Option.none`
    match the `Option` variants, `Result.ok` and `Result.err` match the `Result`
    variants, and the handler receives the **unwrapped** value (or error)
    directly:

    ```typescript
    match(opt)
      .with(Option.some, (n) => n.toFixed(2)) // n: number
      .with(Option.none, () => "none")
      .exhaustive();
    ```

  - **`Option<T>` is now a discriminated union** —
    `OptionImpl<T, "some"> |
    OptionImpl<T, "none">` (new `__tag` property,
    literal per variant). This is what powers per-variant exhaustiveness and
    enables `if (opt.__tag ===
    "some")` narrowing. The method surface is
    preserved via the internal `OptionMethods<T>` interface (used for
    `@inheritDoc` docs; not part of the public API); behavior is unchanged.
  - Public types: `Match`, `Pattern`, `Narrow`.

### Improvements

- **Rust std parity — 10 missing methods added:**
  - `Option`: `insert`, `replace`, `isNoneOr`, `expectNone`, `count`, `copied`,
    `unzip` (matches Rust std `Option` semantics; `copied` is an identity since
    TS passes by value).
  - `Result`: `unwrapErrOrElse`, `intoOk`, `intoErr` (matches Rust std `Result`;
    `intoOk`/`intoErr` are aliases of `unwrap`/`unwrapErr` since TS has no
    borrow semantics).
  - All with JSDoc examples; 18 new tests (laziness + exact panic-message
    assertions per the Rust parity suite).

- **Per-variant type guards for imperative narrowing** — `Option.isSome` /
  `Option.isNone` and `Result.isOk` / `Result.isErr` narrow to a single variant
  (e.g. `value is Option<T> & { __tag: "some" }`), so `if`/`else`,
  `Array.filter`, and plain code get the same precision as the `match()`
  patterns. 7 new tests.

- **JSR documentation coverage is now 100%** (was ~75%):
  - Documented the `Option` namespace declaration.
  - Documented the `Option._inner` property.
  - Documented `OkImpl.[Symbol.iterator]` and `ErrImpl.[Symbol.iterator]`.
  - Documented `utils.ts` `toString` and removed a stray `@inheritDoc` from
    `defaultErrorTransform`.
- Added a GitHub Actions CI workflow (`.github/workflows/ci.yml`) that runs type
  checking, tests, and a JSR publish dry-run on push/PR to `main`.

### Documentation

- Documented the new `match` module in the README: a `match` entry in Core
  Concepts, a full `### match` API section (terminals, `P` namespace, public
  types), and a worked `### Pattern matching with match()` example (exhaustive
  unions, guards, and `Option`/`Result` integration).

### Tests

- Added `test/match.test.ts` (263 tests): literals, shapes, guards, arrays,
  `instanceOf`, combinators, terminals, exhaustiveness (positive and negative),
  and Option/Result integration.
- Added 23 Rust standard library parity tests for `Option` and `Result`,
  matching the documented doctests from Rust's std (lazy evaluation, error
  message content, `sq_then_to_string` chaining, `or_else` chaining,
  one-level-at-a-time `flatten`, and more).

### Refactoring

- Split `result.ts` into a `src/result/` directory with dedicated files:
  `types.ts`, `ok.ts`, `err.ts`, `result.ts`, and `index.ts` — mirroring the
  `option/` structure. All internal imports and entrypoint exports were updated
  to the new paths.
- Replaced the lazy `require()` calls in `OkImpl.transpose` with clean static
  imports.
- Reformatted the codebase (README, CHANGELOG, package.json, and all source
  files) for consistent style.

## 2.1.1

### Fixes

- **`Option`**: `getOrInsert`/`getOrInsertWith` now actually store the value
  when called on `None`, fixing patterns like singletons where the inserted
  value was lost.
- **`Option`**: `take`/`takeIf` now properly revert a `Some` to `None` by
  swapping the inner strategy.

### Refactoring

- Split `option.ts` into `option/` directory with separate files: `types.ts`,
  `some.ts`, `none.ts`, `option.ts`, `index.ts`.
- Adopted Strategy pattern: `OptionImpl` wraps `SomeStrategy`/`NoneStrategy`,
  enabling in-place mutations via strategy swapping.
- `OptionImpl` now implements the `Option<T>` interface.
- Merged `Option.fromNullable` and `Option.isOption` into `OptionImpl` as static
  methods.
- Full JSDoc with `@param`, `@returns`, `@throws`, `@example` on all public
  `Option<T>` interface methods.
- Added `@inheritDoc` to all `OptionImpl` methods for IDE tooltip support.

## 2.1.0

### New Features

- **`Option`**: Added `contains(value)` — checks if the option is `Some` and the
  value equals `value`.
- **`Option`**: Added `getOrInsert(value)` — returns the contained value, or
  inserts and returns `value` if `None`.
- **`Option`**: Added `getOrInsertWith(fn)` — returns the contained value, or
  computes, inserts, and returns `fn()` if `None`.
- **`Option`**: Added `take()` — extracts the value, leaving the option as
  `None`.
- **`Option`**: Added `takeIf(predicate)` — extracts the value if the predicate
  passes, leaving `None`.
- **`Result`**: Added `contains(value)` — checks if the result is `Ok` and the
  value equals `value`.

### Improvements

- Added module-level JSDoc to all entrypoints (`index.ts`, `option.ts`,
  `result.ts`).
- Updated README with complete API references for both `Option` and `Result`,
  plus practical examples.
- Removed all `as any` type assertions across the codebase.
- Fixed type annotations in tests to avoid `never` type issues with `None()` and
  `Err()`.

## 2.0.0

### Breaking Changes

- **`Option`**: Added full `Option<T>` monad with `Some` and `None` types.
- **`Result`**: Changed `ok()` and `err()` methods to return `Option<T>` /
  `Option<E>`.
- Removed deprecated `wrapInResult` function.
- Converted `None` from singleton to factory function.

### New Features

- **`Option`**: Full implementation with `map`, `andThen`, `orElse`, `filter`,
  `inspect`, `match`, `zip`, `zipWith`, `xor`, `cloned`, `flatten`, `transpose`,
  `okOr`, `okOrElse`, and iterator support.
- **`Result`**: Added `flatten` and `transpose` methods.
- Added direct import support for `option` and `result` submodules.

### Improvements

- Refactored `NoneImpl` methods to return `None` correctly.
- Optimized constructor performance.
- Removed custom stack trace handling from error methods.

## 1.2.0

### New Features

- **`Result`**: Added `asTuple()` — returns `[error, value]` for Go-style
  destructuring.
- **`Result`**: Added `asObject()` — returns `{ error, value }` for named
  destructuring.

### Fixes

- Fixed slow type errors.

## 1.1.0

### New Features

- **`Result`**: Added `match()` — pattern matching with `Ok` and `Err` handlers.
- **`Result`**: Added `Result.from()` — wraps a throwing function into a
  `Result`.
- **`Result`**: Added `Result.fromAsync()` — wraps an async throwing function
  into a `Promise<Result>`.
- **`Result`**: Added `Result.isResult()` — type guard to check if a value is a
  `Result`.

### Improvements

- Updated generic type signatures across method definitions.

## 1.0.0

Initial release.

- **`Result<T, E>`** with `Ok` and `Err` variants.
- Core methods: `unwrap`, `unwrapOr`, `unwrapOrElse`, `expect`, `unwrapErr`,
  `expectErr`.
- Combinators: `map`, `mapOr`, `mapOrElse`, `mapErr`, `and`, `andThen`, `or`,
  `orElse`.
- Side effects: `inspect`, `inspectErr`.
- Iteration: `[Symbol.iterator]` protocol support.
