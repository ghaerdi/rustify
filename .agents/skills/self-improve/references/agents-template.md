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

- `bun run check` — type-check all source and tests (`bun check`)
- `bun run test` — run the full test suite (`bun test`)
- `bun run fmt` / `bun run fmt:check` — format / format check (Bun's built-in
  formatter; settings live in `bunfig.toml`)
- `bun run build` — build the npm artifact (`npm/`) with `tsc` + esbuild
- `bun run jsr:check` / `bun run jsr:publish` — JSR dry-run / publish (`jsr`
  CLI, not Deno)

`bun install` installs the dev dependencies from `bun.lock` into `node_modules/`.

## Layout

```
src/
  index.ts          — module doc + re-exports
  option/           — Option monad (Some/None; strategy impl for mutating methods)
  result/           — Result monad (Ok/Err; immutable variants)
  match/            — match() pattern matching
  utils.ts          — shared helpers
test/
  option.test.ts, result.test.ts, match.test.ts
.agents/skills/     — project skills, versioned in git (see self-improve skill)
```

## Conventions

- Monad module architecture: `types.ts` (internal interfaces) + one file per
  variant + public module file + `index.ts` re-exports. See
  `.agents/skills/monad-module-conventions` for
  the full layout.
- JSDoc on public interfaces only; `@internal` on internals; `@inheritDoc` on
  implementations; `@example` on user-facing methods; `@module` on entrypoints.
- No `as any` anywhere in `src/`.
- All relative imports use explicit `.ts` extensions.
- Tests: `describe`/`test`/`expect`/`mock` from `bun:test`; compile-time
  assertions use `test/support/assert_type.ts`.

## Release

Version bumps + CHANGELOG + git tag + draft GitHub release: follow the
`release-workflow` and `release-notes` skills (`.agents/skills/`).

## Docs

Keep README.md, AGENTS.md, and JSDoc in sync with the code. After a session
with meaningful changes, run the `self-improve` skill to reconcile docs and
capture patterns.
