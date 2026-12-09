/**
 * G5 regression guard: the DX signatures fixed before 2.4.0-beta.1's first
 * publish.
 *
 * Groups 1–9 fail against `560472a` — measured, not assumed: `bun run check` on a
 * worktree of that commit reports 9 errors at the guards, the `Eq` pins, the
 * `transpose` call and the frozen-callback call. They passed against the `dnt`
 * build of `560472a` too, because the instance guards returned `boolean` (so
 * `if (result.isOk())` did not narrow), `filter` dropped type predicates,
 * `flatten`/`transpose` lost their generic arguments, `Immutable` collapsed
 * tuples into arrays, left `readonly T[]` elements mutable, and destroyed
 * functions with declared parameters.
 *
 * Group 10 is green on `560472a` by design and guards a **pair**, not a pre-fix
 * failure: `099c22c` made `None()` the bottom option (`Option<never>`) *and*
 * widened `or`/`orElse`/`xor` to `Option<T | U>`. Either half alone breaks the
 * common composition — defaulting `None` to `never` without widening `or` is
 * what used to make `None().or(Some(10))` fail — so group 10 is what keeps the
 * two halves together.
 *
 * Note for `None`: pin it at a **call site**. `ReturnType<typeof None>` is
 * `Option<unknown>`, because TypeScript instantiates a generic's type parameters
 * from their constraint, not from their default — a pin written that way
 * measures the wrong type and reads green.
 *
 * Scope: these run against `src/`. They do not prove the emitted `.d.ts` keeps
 * the predicates — `dnt` is a second transform, and nothing in the repo type-
 * checks the artifact a consumer installs.
 *
 * @module
 */

import type { Immutable, Option, Result } from "../../src/index.ts";
import { None, Ok, Some } from "../../src/index.ts";

/** Invariant type equality: rejects `any` and wider unions on either side. */
type Eq<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

// ── 1. `isSome` / `isNone` narrow their receiver ────────────────────────────
export function labelOption(option: Option<number>): string {
  if (option.isSome()) {
    const tag: "some" = option.__tag;
    const value: number = option.unwrap();
    return `${tag}:${value}`;
  }
  return "none";
}

export function labelEmptyOption(option: Option<number>): string {
  if (option.isNone()) {
    const tag: "none" = option.__tag;
    return tag;
  }
  return "some";
}

// ── 2. `isOk` / `isErr` narrow their receiver ───────────────────────────────
export function labelResult(result: Result<number, string>): string {
  if (result.isOk()) {
    const value: number = result.unwrap();
    return `ok:${value}`;
  }
  const error: string = result.unwrapErr();
  return `err:${error}`;
}

// ── 3. `filter` keeps a type predicate ──────────────────────────────────────
declare const mixed: Option<string | number>;
const strings = mixed.filter(
  (value): value is string => typeof value === "string",
);
export const filterKeepsPredicate: Eq<typeof strings, Option<string>> = true;

// ── 4. `flatten` infers the inner option ────────────────────────────────────
const flattened = Some(Some(5)).flatten();
export const flattenInfersInner: Eq<typeof flattened, Option<number>> = true;

// ── 5. `Option.transpose` infers value and error ────────────────────────────
const transposed = Some(Ok(5)).transpose();
export const optionTransposeInfers: Eq<
  typeof transposed,
  Result<Option<number>, never>
> = true;

// ── 6. `Result.transpose` accepts the widened union (no TS2684) ────────────
export function transposeWidened(result: Result<Option<number>, string>) {
  return result.transpose();
}
export const resultTransposeAcceptsUnion: Eq<
  ReturnType<typeof transposeWidened>,
  Option<Result<number, string>>
> = true;

// ── 7. `Immutable` keeps tuple positions ───────────────────────────────────
type FrozenPair = Immutable<[string, number]>;
export const tuplePreserved: Eq<FrozenPair, readonly [string, number]> = true;

// ── 8. `Immutable` freezes elements of an already-readonly array ───────────
type FrozenReadonlyElements = Immutable<readonly { name: string }[]>;
export const readonlyArrayFrozenDeep: Eq<
  FrozenReadonlyElements,
  readonly { readonly name: string }[]
> = true;

// ── 9. `Immutable` keeps functions with declared parameters callable ───────
type FrozenConfig = Immutable<{ onSave: (id: number) => void; label: string }>;
export function invokeFrozenCallback(config: FrozenConfig): void {
  config.onSave(1);
}
export const frozenConfigAssignable: FrozenConfig = {
  onSave: (_id: number) => {},
  label: "cfg",
};

// ── 10. `None()` is the bottom of the Option lattice ───────────────────────
// `None()` infers `never`, so a bare `None()` in a callback no longer poisons
// the result with `unknown`, and `or`/`orElse`/`xor` widen to the concrete side.
// Pinned at a call site on purpose: `ReturnType<typeof None>` is
// `Option<unknown>` — TypeScript instantiates a generic from its constraint, not
// from its default — so a pin written that way measures nothing.
const bareNone = None();
export const bareNoneInfersNever: Eq<typeof bareNone, Option<never>> = true;
const andThenNone = Some(5).andThen(() => None());
export const andThenNoneInfersNever: Eq<
  typeof andThenNone,
  Option<never>
> = true;
const noneOrConcrete = None().or(Some(10));
export const noneOrConcreteInfers: Eq<
  typeof noneOrConcrete,
  Option<number>
> = true;
const noneOrElseConcrete = None().orElse(() => Some(10));
export const noneOrElseInfers: Eq<
  typeof noneOrElseConcrete,
  Option<number>
> = true;
const mixedOr = Some(1).or(Some("a"));
export const orWidensToUnion: Eq<
  typeof mixedOr,
  Option<number | string>
> = true;
