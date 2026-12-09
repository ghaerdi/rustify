/**
 * Compile-time pins for the **static** surface of `Option` and `Result`.
 *
 * Every other file in this directory pins `match()` exhaustiveness; none pins
 * what the factory methods infer. That left the whole static surface with zero
 * compile-time assertions while having runtime coverage, so an inference
 * regression (a widened `E`, a collapsed tuple, a dropped `NonNullable`) shipped
 * with a green suite and a green `bun run check` — nothing was asserting the type.
 *
 * `Eq` is invariant, so these reject `any` and a wider union on either side,
 * not just a mismatch. Checked by `bun run check` (`tsc -p tsconfig.json`);
 * this file has no runtime component.
 *
 * Non-vacuity: widening `Option.fromNullable`'s return to `Option<T | null>`, or
 * `Result.all`'s error to `unknown`, turns the corresponding pin into a
 * type error.
 *
 * @module
 */
import {
  Err,
  Ok,
  type Option,
  Option as OptionNS,
  type Result,
  Result as ResultNS,
  Some,
} from "../../src/index.ts";

/**
 * Invariant type equality: `Eq<A, B>` is `true` only when `A` and `B` are
 * interchangeable, which `any` on either side is not.
 */
type Eq<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

// ─── Option statics ──────────────────────────────────────────────────────────

const some = Some(1);

/** `Some(x)` infers `Option<typeof x>`, not `Option<never>`. */
export const some_infers: Eq<typeof some, Option<number>> = true;

/** `fromNullable` strips `null` and `undefined` from the payload. */
const fromNullableMaybe = OptionNS.fromNullable(
  () => "x" as string | null | undefined,
);
export const from_nullable_strips_null: Eq<
  typeof fromNullableMaybe,
  Option<string>
> = true;

/** A function that can only return `null` yields `Option<never>`. */
export const from_nullable_null: Eq<
  ReturnType<typeof OptionNS.fromNullable<null>>,
  Option<never>
> = true;

/** `all` preserves the tuple shape of a literal array, per element type. */
const allTuple = OptionNS.all([some, Some("a")]);
export const all_preserves_tuple: Eq<
  typeof allTuple,
  Option<[number, string]>
> = true;

/** `all` over a homogeneous pair stays a pair, not a widened array. */
export const all_homogeneous_pair: Eq<
  ReturnType<typeof OptionNS.all<readonly [Option<number>, Option<number>]>>,
  Option<[number, number]>
> = true;

/** `traverse` returns an array, not a tuple, for a non-literal input. */
const traversed = OptionNS.traverse([1, 2], (n) => Some(String(n)));
export const traverse_returns_array: Eq<
  typeof traversed,
  Option<string[]>
> = true;

/** `isOption` is a predicate that narrows `unknown` to `Option`. */
export const is_option_narrows = (value: unknown) => {
  if (!OptionNS.isOption<number>(value)) return 0;
  return value.unwrap();
};

/** `isSome` / `isNone` narrow on `__tag`, which exists at runtime. */
export const is_some_narrows = (opt: Option<number>) => {
  if (OptionNS.isSome(opt)) {
    const tag: Eq<typeof opt.__tag, "some"> = true;
    return tag && opt.unwrap();
  }
  const negativeTag: Eq<typeof opt.__tag, "none"> = true;
  return negativeTag ? 0 : 1;
};

// ─── Result statics ──────────────────────────────────────────────────────────

/** `Result.from` defaults the error channel to `unknown`, not `never`. */
const fromSync = ResultNS.from(() => 1);
export const from_defaults_unknown: Eq<
  typeof fromSync,
  Result<number, unknown>
> = true;

/** A function already returning a `Result` keeps its success type. */
const fromResult = ResultNS.from(() => Ok(1));
export const from_wrapped_result: Eq<
  typeof fromResult,
  Result<number, unknown>
> = true;

/** The `errorTransform` return type becomes the error channel. */
const transformed = ResultNS.from(
  () => {
    throw new Error("boom");
  },
  (e) => e as Error,
);
export const from_error_transform: Eq<
  typeof transformed,
  Result<never, Error>
> = true;

/** `fromAsync` wraps the same inference in a `Promise`. */
const fromAsync = ResultNS.fromAsync(async () => 1);
export const from_async_promises: Eq<
  typeof fromAsync,
  Promise<Result<number, unknown>>
> = true;

/** `all` preserves the tuple shape when every element is `Ok`. */
const allOk = ResultNS.all([Ok(1), Ok("a")]);
export const all_ok_tuple: Eq<
  typeof allOk,
  Result<[number, string], never>
> = true;

/** `all` lifts the error of a failing element into the error channel. */
const allMixed = ResultNS.all([Ok(1), Err("boom")]);
export const all_mixed_error: Eq<
  typeof allMixed,
  Result<[number, never], string>
> = true;

/** `traverse` returns an array and carries the mapped error type. */
const traversedResult = ResultNS.traverse(["1"], (s) =>
  ResultNS.from(
    () => Number(s),
    (e) => String(e),
  ),
);
export const traverse_result: Eq<
  typeof traversedResult,
  Result<number[], string>
> = true;

/** `isResult` narrows `unknown` to a `Result`. */
export const is_result_narrows = (value: unknown) => {
  if (!ResultNS.isResult<number, string>(value)) return 0;
  return value.isOk();
};

/** `isOk` / `isErr` narrow the payload channels, not just the discriminant. */
export const is_ok_narrows = (res: Result<number, string>) => {
  if (ResultNS.isOk(res)) {
    const payload: Eq<typeof res, Ok<number, string>> = true;
    return payload ? res.unwrap() : 0;
  }
  return res.unwrapErr().length;
};

// ─── Negative cases: the pins above would be weak without them ───────────────

/** `Result.from`'s default error channel is `unknown`, so it has no members. */
export const from_error_is_unknown = () => {
  // @ts-expect-error — `unknown` is not a `number`; a narrower default
  // (`never`, or the thrown value's type) would make this compile.
  const _wrong: number = ResultNS.from(() => 1).unwrapErr();
};

/** `all` preserves element order, so the tuple is not interchangeable. */
export const tuple_order_is_pinned = () => {
  // @ts-expect-error — `[number, string]` is not `[string, number]`
  const _reversed: [string, number] = ResultNS.all([Ok(1), Ok("a")]).unwrap();
};

/** `fromNullable` returns the payload type, not `T | null`. */
export const from_nullable_payload_is_not_nullable = () => {
  // @ts-expect-error — `unwrap()` is `number`, which is not `string`
  const _wrong: string = OptionNS.fromNullable(() => 5).unwrap();
};
