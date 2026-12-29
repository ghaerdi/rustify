# rustify

[![npm version](https://img.shields.io/npm/v/@ghaerdi/rustify.svg)](https://www.npmjs.com/package/@ghaerdi/rustify)
[![JSR version](https://jsr.io/badges/@ghaerdi/rustify)](https://jsr.io/@ghaerdi/rustify)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A TypeScript library inspired by Rust, providing `Result` and `Option` types for
safe error handling and null management with functional programming patterns.

## Why rustify?

JavaScript/TypeScript error handling often relies on `try...catch` blocks or
nullable return types, which can be verbose or hide potential errors. `rustify`
brings Rust-inspired monads like `Result` and `Option` to TypeScript, enabling
functional programming patterns for safer code. This allows you to:

- **Handle errors explicitly:** Functions return a `Result` which is either
  `Ok(value)` for success or `Err(error)` for failure.
- **Manage nullable values safely:** Use `Option` to represent values that may
  or may not exist, eliminating null/undefined errors.
- **Improve type safety:** Both `Result<T, E>` and `Option<T>` types are tracked
  by the type system.
- **Chain operations safely:** Monadic methods like `andThen`, `map`, and
  `orElse` allow elegant functional composition.
- **Perform exhaustive checks:** The `match` method ensures you handle all cases
  explicitly, including one case per variant of a discriminated union.
- **Narrow without nesting:** Pass a sub-pattern to `Result.ok`, `Result.err` or
  `Option.some` to handle one variant per case.
- **Enforce deep immutability:** Use `Immutable<T>` to recursively make all
  properties `readonly` and convert mutable collections (`Array`, `Map`, `Set`)
  to their readonly counterparts.
- **Easily wrap unsafe functions:** `Result.from` and `Option.fromNullable`
  provide simple ways to convert potentially unsafe operations.
- **Destructure results easily:** Use `asTuple()` for Go-style `[err, val]`
  destructuring, or `asObject()` if you prefer `{ error, value }` destructuring.

## Installation

You can install `rustify` using your favorite package manager, or directly from
JSR.

**npm:**

```bash
npm install @ghaerdi/rustify
```

**JSR** (publishes the TypeScript source):

```bash
npx jsr add @ghaerdi/rustify
```

## Basic Usage

```typescript
import { Err, Ok, Result } from "@ghaerdi/rustify";
import { match } from "@ghaerdi/rustify/match";

function divide(
  numerator: number,
  denominator: number,
): Result<number, string> {
  if (denominator === 0) return Err("Cannot divide by zero");
  return Ok(numerator / denominator);
}

// match() handles both variants exhaustively — the Ok value and the error are
// narrowed to their types, so (v) is number and (e) is string.
const message = match(divide(10, 2))
  .with(Result.ok, (v) => `Result: ${v}`)
  .with(Result.err, (e) => `Error: ${e}`)
  .exhaustive();

console.log(message); // "Result: 5"
```

## Discriminated unions: one case per variant

Pass a sub-pattern to `Result.ok`, `Result.err` or `Option.some` to match one
variant of a discriminated union per case. The handler is narrowed to that
variant, and each case removes the variants it covers from the exhaustiveness
accounting — so `.exhaustive()` stays a compile error until every variant has
one:

```typescript
import { Err, None, Ok, Option, Result, Some } from "@ghaerdi/rustify";
import { match } from "@ghaerdi/rustify/match";

type AppError =
  | { kind: "not_found"; id: string }
  | {
      kind: "io";
      code: number;
    };

const errLabel = (r: Result<number, AppError>) =>
  match(r)
    .with(Result.ok, (v) => `ok: ${v}`)
    .with(Result.err({ kind: "not_found" }), (e) => `missing ${e.id}`)
    .with(Result.err({ kind: "io" }), (e) => `io ${e.code}`)
    .exhaustive();

errLabel(Ok(1)); // "ok: 1"
errLabel(Err({ kind: "not_found", id: "u7" })); // "missing u7"
errLabel(Err({ kind: "io", code: 13 })); // "io 13"

type Payload = { status: "ready"; data: string } | { status: "pending" };

const okLabel = (r: Result<Payload, string>) =>
  match(r)
    .with(Result.ok({ status: "ready" }), (p) => `ready: ${p.data}`)
    .with(Result.ok({ status: "pending" }), () => "pending")
    .with(Result.err, (e) => `failed: ${e}`)
    .exhaustive();

okLabel(Ok({ status: "ready", data: "payload" })); // "ready: payload"
okLabel(Ok({ status: "pending" })); // "pending"
okLabel(Err("boom")); // "failed: boom"

const optLabel = (o: Option<Payload>) =>
  match(o)
    .with(Option.some({ status: "ready" }), (p) => `ready: ${p.data}`)
    .with(Option.some({ status: "pending" }), () => "pending")
    .with(Option.none, () => "none")
    .exhaustive();

optLabel(Some({ status: "ready", data: "payload" })); // "ready: payload"
optLabel(Some({ status: "pending" })); // "pending"
optLabel(None<Payload>()); // "none"
```

Three rules worth knowing:

- **Bare means every case.** `Result.ok` matches any `Ok`, `Result.err` any
  `Err`, `Option.some` any `Some`. Passing the marker itself is the bare form.
- **The sub-pattern is required.** `Result.err()` with no argument is a compile
  error, so a misspelled sub-pattern can never silently degrade into "matches
  everything".
- **Matching is structural over the listed subset.** `Result.err({ code: 13 })`
  matches an error carrying `code: 13` whether or not it has a discriminant — a
  misspelled discriminant (`{ kynd: "io" }`) simply never matches at runtime,
  and `.exhaustive()` will not compile until the real variants are covered.

## Wrapping untrusted functions

Wrap throwing/rejecting code (like `JSON.parse` or an HTTP call) in
`Result.from` / `Result.fromAsync` to turn exceptions into `Err` values:

```typescript
import { match } from "@ghaerdi/rustify/match";
import { Result } from "@ghaerdi/rustify";

// sync — catches any thrown error into Err
const parsed = Result.from(() => JSON.parse('{"x": 1}'));
console.log(
  match(parsed)
    .with(Result.ok, (v) => `parsed: ${JSON.stringify(v)}`) // "parsed: {"x":1}"
    .with(Result.err, (e) => `error: ${e}`)
    .exhaustive(),
);

// async — awaits and catches both sync throws and rejected promises
const body = await Result.fromAsync(async () =>
  (await fetch("/api/user")).json(),
);
if (body.isOk()) console.log(body.unwrap());
```

## Deep immutability

Use `Immutable<T>` to recursively make all properties `readonly` and convert
mutable collections to their readonly counterparts:

```typescript
import type { Immutable } from "@ghaerdi/rustify";

type User = {
  name: string;
  tags: string[];
  metadata: { role: string };
};

type FrozenUser = Immutable<User>;
// {
//   readonly name: string;
//   readonly tags: readonly string[];
//   readonly metadata: { readonly role: string };
// }

const user: Immutable<User> = {
  name: "Alice",
  tags: ["admin"],
  metadata: { role: "admin" },
};

// user.name = "Bob";           // ❌ Error: readonly property
// user.tags.push("mod");       // ❌ Error: readonly array
// user.metadata.role = "user"; // ❌ Error: nested readonly property
```

Built-in types like `Date`, `RegExp`, `Promise`, `WeakMap`, and `WeakSet` pass
through unchanged since `readonly` properties cannot prevent method-based
mutation.

## Documentation

Full API reference, `match()` guide, and worked examples live in the
[**library wiki**](https://github.com/ghaerdi/rustify/wiki):

- [Result](https://github.com/ghaerdi/rustify/wiki/Result) — full `Result<T, E>`
  API.
- [Option](https://github.com/ghaerdi/rustify/wiki/Option) — full `Option<T>`
  API.
- [match](https://github.com/ghaerdi/rustify/wiki/match) — type-safe pattern
  matching.
- [Patterns](https://github.com/ghaerdi/rustify/wiki/Patterns) — five patterns
  for robust TypeScript, from discriminated unions to boundary parsing.
- [Examples](https://github.com/ghaerdi/rustify/wiki/Examples) — worked
  examples.

## Development

This project uses Bun for the runtime, the test runner, the scripts,
the package manager, formatting and type-checking. Run `bun install` once to install
the dev dependencies from `bun.lock`, then:

- **Dev Environment (optional):** a `devenv` shell (`devenv.nix`) with git-hooks
  is available — `devenv test` validates the environment (hooks + type check),
  `devenv shell` enters it.

- **Formatting** (Bun's built-in formatter, configured in `bunfig.toml`):

  ```bash
  bun run fmt        # rewrite
  bun run fmt:check  # verify, as CI does
  ```

- **Type Checking** (Bun's built-in checker):

  ```bash
  bun run check
  ```

- **Run Tests:**

  ```bash
  bun run test
  ```

- **Build the npm artifact** (`npm/`):

  ```bash
  bun run build
  ```

## Contributing

Contributions welcome! Please submit issues and pull requests.

1. Fork the repository.
2. Create your feature branch.
3. Commit your changes.
4. Push to the branch.
5. Open a Pull Request.

## License

MIT License - see the LICENSE file for details.

## Links

- [GitHub Repository](https://github.com/ghaerdi/rustify)
- [Issue Tracker](https://github.com/ghaerdi/rustify/issues)
- [Library Wiki](https://github.com/ghaerdi/rustify/wiki)
