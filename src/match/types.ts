/**
 * Internal pattern-marker types and the public pattern type machinery for the
 * match module.
 *
 * The marker interfaces below are **not** part of the public API — they are
 * re-exported only so the sibling modules (`patterns.ts`, `matcher.ts`,
 * `match.ts`) can share them. Use the {@link P} namespace to build patterns.
 */

/**
 * @internal Unique symbol used to tag patterns created by the {@link P}
 * namespace so the runtime can distinguish "guards" from plain shape patterns.
 */
export const PATTERN = Symbol.for("rustify.match.pattern");

// ─── Internal pattern marker types ─────────────────────────────────────────

/** @internal Marker for the `P.any` pattern. */
export interface AnyPattern {
  readonly [PATTERN]: "any";
}
/** @internal Marker for the `P.string` pattern. */
export interface StringPattern {
  readonly [PATTERN]: "string";
}
/** @internal Marker for the `P.number` pattern. */
export interface NumberPattern {
  readonly [PATTERN]: "number";
}
/** @internal Marker for the `P.boolean` pattern. */
export interface BooleanPattern {
  readonly [PATTERN]: "boolean";
}
/** @internal Marker for the `P.bigint` pattern. */
export interface BigintPattern {
  readonly [PATTERN]: "bigint";
}
/** @internal Marker for the `P.symbol` pattern. */
export interface SymbolPattern {
  readonly [PATTERN]: "symbol";
}
/** @internal Marker for the `P.nullish` pattern. */
export interface NullishPattern {
  readonly [PATTERN]: "nullish";
}
/**
 * A class constructor, usable directly as a pattern or via `P.instanceOf`.
 * @internal
 */
export type Constructor<T = unknown> = abstract new (...args: any[]) => T;

/** @internal Marker for the `P.instanceOf(ctor)` pattern. */
export interface InstanceOfPattern<I> {
  readonly [PATTERN]: "instanceOf";
  readonly ctor: Constructor<I>;
}
/** @internal Marker for the `P.union(...)` pattern. */
export interface UnionPattern {
  readonly [PATTERN]: "union";
  readonly patterns: readonly unknown[];
}
/** @internal Marker for the `P.when(guard)` pattern. */
export interface GuardPattern<T> {
  readonly [PATTERN]: "guard";
  readonly guard: (value: unknown) => value is T;
}

/**
 * The result of testing a pattern against a value: either a match carrying
 * the value that should be passed to the handler, or a miss.
 *
 * Most patterns pass the input value through unchanged; *extract* patterns
 * (like {@link Option.some} and {@link Result.ok}) substitute the unwrapped
 * value instead, so handlers never see the container.
 *
 * @internal
 */
export type MatchResult = { ok: true; value: unknown } | { ok: false };

/**
 * @internal Marker for a pattern that matches a value and passes an
 * **extracted** value to the handler instead of the input itself.
 *
 * `K` is a phantom method key: at the type level, the handler parameter is the
 * return type of `TInput[K]` (see {@link Narrow}), so the unwrapped value is
 * fully inferred from the input type without any type arguments.
 *
 * `M` is a phantom "matched" type: the values the pattern can match. It is
 * used by `PatternToValue` so exhaustiveness accounting can remove exactly the
 * covered union members (e.g. `Option.some` is `ExtractPattern<"unwrap",
 * { __tag: "some" }>` and only removes the `Some` member). It defaults to
 * `unknown` — matching any input — for backward compatibility.
 */
// biome-ignore lint/correctness/noUnusedVariables: both parameters are phantom — callers and `PatternToValue` name them, the interface itself never uses them.
export interface ExtractPattern<K extends PropertyKey = never, M = unknown> {
  readonly [PATTERN]: "extract";
  readonly extract: (value: unknown) => MatchResult;
}

/**
 * @internal Marker for a pattern that matches when `test(value)` is true and
 * passes the input value through to the handler (used for absent cases like
 * `Option.none`, where there is nothing to unwrap).
 *
 * `M` is the phantom "matched" type (see {@link ExtractPattern}).
 */
/**
 * An extract pattern that ALSO tests the *extracted* value against a
 * sub-pattern — e.g. `Result.err({ kind: "not_found" })` matches only the `Err`
 * results whose unwrapped error is a `not_found`.
 *
 * Callable: calling it with a sub-pattern returns a `RefinePattern` bound to
 * that sub-pattern. Used bare it behaves exactly like the
 * {@link ExtractPattern} it structurally is, so existing
 * `.with(Result.err, ...)` call sites keep working untouched.
 *
 * `S` is the sub-pattern and drives both handler narrowing ({@link Narrow})
 * and what the pattern removes ({@link Remove}). `M` is the phantom "matched"
 * type from {@link ExtractPattern}, carried through untouched: it says which
 * members of the input union this pattern is allowed to remove.
 *
 * @template K The method key whose return type is the extracted value.
 * @template S The sub-pattern narrowing the extracted value.
 * @template M The values the whole pattern can match.
 */
export interface RefinePattern<
  K extends PropertyKey = never,
  // biome-ignore lint/correctness/noUnusedVariables: `S` is phantom here — it exists so `RefinePattern<K, S, M>` can be named; the callable below rebinds it.
  S = unknown,
  M = unknown,
> {
  // `const P` keeps object-literal discriminants literal (`{ kind: "io" }`, not
  // `{ kind: string }`). `sub` is REQUIRED (decided by the user): the bare
  // pattern is expressed by passing `Result.err` itself, not by calling it with
  // no argument — so a typo'd sub-pattern stays a compile error instead of
  // silently degrading to "match every Err". Verified: `Result.err()` gives
  // TS2554. An optional signature was tried and rejected; see spec 5.2.
  <const P>(sub: P): RefinePattern<K, P, M>;
  readonly [PATTERN]: "extract";
  readonly extract: (value: unknown) => MatchResult;
}

/** @internal The remainder of `TInput` after a {@link RefinePattern} covered
 * part of the union sitting behind its extract key `K`.
 *
 * Only members matching the phantom `M` are refined — for `Result.err` that is
 * the `Err` member alone (`{ isErr(): true }`), because `OkImpl` also exposes
 * `unwrapErr(): E`. The extracted union is then narrowed with `Exclude` and
 * the member rebuilt around what is left; if nothing is left, the member is
 * gone entirely. */
type RemoveExtract<TInput, K extends PropertyKey, S, M> = TInput extends unknown
  ? TInput extends M
    ? TInput extends { [X in K & PropertyKey]: () => infer E }
      ? [Exclude<E, PatternToValue<S>>] extends [never]
        ? never
        : Omit<TInput, K & PropertyKey> & {
            [X in K & PropertyKey]: () => Exclude<E, PatternToValue<S>>;
          }
      : TInput
    : TInput
  : TInput;

/**
 * An `Err` member narrowed by a {@link RefinePattern} still reports
 * `isOk(): false`, so the `isOk()` branch inside `DescribeMissing` would
 * swallow it and the diagnostic would say `{ isOk: false }` instead of naming
 * the missing variant. This branch is therefore tested FIRST, and only for real
 * `Err` members.
 */
type DescribeErrMember<T> = T extends {
  isErr(): true;
  unwrapErr(): infer E;
}
  ? DescribeMissing<E>
  : T extends { isOk(): infer B extends boolean }
    ? `{ isOk: ${B} }`
    : T extends object
      ? "an object"
      : "a value";

/**
 * Names the discriminant of a contained value union — `{ kind: io }`,
 * `{ type: rect }`, `{ __tag: some }` — for the two `Describe*Member` branches
 * below. Returns `never` when there is nothing to name, which is the signal
 * for the caller to fall back to the container's own name.
 *
 * Deliberately NOT recursive: `DescribeMissing` distributes over a union, so
 * recursing into it with `U = any` instantiates every branch and leaves
 * `infer D` unconstrained, which resolves the template literals to nothing and
 * breaks the message's own type-check.
 *
 * The `0 extends (1 & U)` guard is load-bearing: it short-circuits `any`
 * (where `U extends { kind: infer D }` would otherwise match every branch) and
 * sends those inputs to the container-name fallback.
 */
type DescribeOkDiscriminant<U> = 0 extends 1 & U
  ? never
  : U extends { type: infer D extends PropertyKey }
    ? `{ type: ${D & string} }`
    : U extends { kind: infer D extends PropertyKey }
      ? `{ kind: ${D & string} }`
      : U extends { __tag: infer D extends PropertyKey }
        ? `{ __tag: ${D & string} }`
        : never;

/**
 * The `Ok` counterpart of {@link DescribeErrMember}, tested first because a
 * rebuilt `Ok` member keeps `isOk(): true`.
 *
 * Like `DescribeErrMember` it recurses — but through {@link DescribeOkDiscriminant}
 * rather than through the distributive `DescribeMissing`, for the reason given
 * there.
 */
type DescribeOkMember<T> = T extends { isOk(): true; unwrap(): infer U }
  ? [DescribeOkDiscriminant<U>] extends [never]
    ? `{ isOk: true }`
    : DescribeOkDiscriminant<U>
  : T extends { isOk(): infer B extends boolean }
    ? `{ isOk: ${B} }`
    : T extends object
      ? "an object"
      : "a value";

/**
 * The `Option` counterpart: `RemoveExtract` rebuilds a `Some` member around its
 * narrowed `unwrap()`, so without this branch the diagnostic named the
 * container (`{ __tag: some }`) instead of the variant left unhandled — the
 * same asymmetry {@link DescribeOkMember} fixes on the `Result` side.
 */
type DescribeSomeMember<T> = T extends { __tag: "some"; unwrap(): infer U }
  ? [DescribeOkDiscriminant<U>] extends [never]
    ? `{ __tag: some }`
    : DescribeOkDiscriminant<U>
  : T extends { __tag: infer D extends PropertyKey }
    ? `{ __tag: ${D & string} }`
    : T extends object
      ? "an object"
      : "a value";

// biome-ignore lint/correctness/noUnusedVariables: `M` is phantom — it names what the pattern can match for `PatternToValue`.
export interface AbsentPattern<M = unknown> {
  readonly [PATTERN]: "absent";
  readonly test: (value: unknown) => boolean;
}
/** @internal Marker for the `P.array(pattern?)` pattern. */
export interface ArrayMarker<T> {
  readonly [PATTERN]: "array";
  readonly pattern?: Pattern<T>;
}
/** @internal Marker for the `P.not(pattern)` pattern. */
export interface NotPattern {
  readonly [PATTERN]: "not";
  readonly pattern: unknown;
}
/** @internal Marker for the `P.optional(pattern)` pattern. */
export interface OptionalPattern<T> {
  readonly [PATTERN]: "optional";
  readonly pattern: Pattern<T>;
}

/**
 * Any pattern marker object produced by the {@link P} namespace.
 * @internal
 */
export type Marker = {
  readonly [PATTERN]: string;
};

/**
 * A pattern describing values that are acceptable for input type `TInput`.
 *
 * Patterns are either plain values (a literal to compare with `Object.is`, an
 * object whose own properties are matched recursively, an array matched by
 * length and elements) or guards from the {@link P} namespace (`P.any`,
 * `P.string`, `P.instanceOf(...)`, ...).
 *
 * @template TInput The type of the value being matched.
 *
 * @example
 * ```typescript
 * // Valid patterns for a Shape:
 * //   { type: "circle" }
 * //   { type: "rect", width: P.number }
 * //   P.union(P.string, P.number)
 * ```
 */
export type Pattern<TInput> =
  | TInput
  | AnyPattern
  | StringPattern
  | NumberPattern
  | BooleanPattern
  | BigintPattern
  | SymbolPattern
  | NullishPattern
  | InstanceOfPattern<unknown>
  | UnionPattern
  | GuardPattern<unknown>
  | ExtractPattern
  | AbsentPattern
  | ArrayMarker<unknown>
  | NotPattern
  | OptionalPattern<unknown>
  | Constructor
  | (TInput extends readonly unknown[]
      ? readonly Pattern<TInput[number]>[]
      : never)
  | (TInput extends object
      ? { readonly [K in keyof TInput]?: Pattern<TInput[K]> }
      : never);

/**
 * @internal The type of values that match a given `pattern`.
 *
 * Used internally to narrow the handler parameter of `.with()`; exported so
 * advanced users can reason about what a pattern accepts.
 *
 * @template P The pattern type.
 */
export type PatternToValue<P> = P extends AnyPattern
  ? unknown
  : P extends StringPattern
    ? string
    : P extends NumberPattern
      ? number
      : P extends BooleanPattern
        ? boolean
        : P extends BigintPattern
          ? bigint
          : P extends SymbolPattern
            ? symbol
            : P extends NullishPattern
              ? null | undefined
              : P extends InstanceOfPattern<infer I>
                ? I
                : P extends {
                      readonly [PATTERN]: "guard";
                      readonly guard: infer G;
                    }
                  ? G extends (value: unknown) => value is infer T
                    ? T
                    : unknown
                  : P extends UnionPattern
                    ? UnionToValue<P["patterns"]>
                    : P extends ExtractPattern<infer _, infer M>
                      ? M
                      : P extends AbsentPattern<infer M2>
                        ? M2
                        : P extends OptionalPattern<infer T>
                          ? PatternToValue<T> | undefined
                          : P extends ArrayMarker<infer T>
                            ? PatternToValue<T>[]
                            : P extends NotPattern
                              ? unknown
                              : P extends Constructor<infer I>
                                ? I
                                : P extends readonly unknown[]
                                  ? MapArray<P>
                                  : P extends object
                                    ? {
                                        readonly [K in keyof P]: PatternToValue<
                                          P[K]
                                        >;
                                      }
                                    : P;

/** Maps a union pattern's member patterns to the union of their value types. */
type UnionToValue<Ps extends readonly unknown[]> = Ps extends readonly [
  infer H,
  ...infer T,
]
  ? PatternToValue<H> | UnionToValue<T>
  : never;

/**
 * Maps an array pattern to a tuple (for tuple patterns) or an array type (for
 * plain array patterns).
 */
type MapArray<P extends readonly unknown[]> = P extends readonly [
  infer H,
  ...infer T,
]
  ? [PatternToValue<H>, ...MapArray<T>]
  : PatternToValue<P[number]>[];

/**
 * The type of the value passed to a handler when `pattern` matches an input of
 * type `TInput`: the input type intersected with what the pattern requires, so
 * handlers see both the narrowed discriminant and any extra properties the
 * input actually carries at runtime.
 *
 * @template TInput The input type of the matcher.
 * @template P The pattern type.
 */
export type Narrow<TInput, P> =
  P extends RefinePattern<infer K, infer S, any>
    ? ExtractMethod<TInput, K> & PatternToValue<S>
    : P extends ExtractPattern<infer K>
      ? ExtractMethod<TInput, K>
      : P extends AbsentPattern
        ? TInput
        : TInput & PatternToValue<P>;

/** Return type of `TInput[K]` when it is a method — the extracted handler value. */
type ExtractMethod<TInput, K extends PropertyKey> = K extends keyof TInput
  ? TInput[K] extends (...args: unknown[]) => infer R
    ? R
    : never
  : never;

/**
 * Removes the members of the input type that `pattern` can match, leaving the
 * type that still needs handling — the engine behind compile-time
 * exhaustiveness.
 *
 * Distributes over union members: a member is removed when it is assignable
 * to what the pattern matches (`[member] extends [PatternToValue<P>]`), i.e.
 * when the pattern can match *every* value of that member.
 *
 * @template TInput The type to subtract from.
 * @template P The pattern whose matches are removed.
 * @internal
 */
export type Remove<TInput, P> = TInput extends unknown
  ? P extends RefinePattern<infer K, infer S, infer M>
    ? RemoveExtract<TInput, K, S, M>
    : [TInput] extends [PatternToValue<P>]
      ? never
      : TInput
  : never;

/**
 * Renders an unhandled input type as a short, human-readable string used in
 * the `exhaustive()` compile error — e.g. `{ type: rect }` for a
 * discriminated-union member, `42` for a number literal, or `string` for a
 * wide primitive.
 *
 * @template T The remaining (unhandled) input type.
 * @internal
 */
export type DescribeMissing<T> = T extends {
  isErr(): true;
  unwrapErr(): unknown;
}
  ? DescribeErrMember<T>
  : T extends { isOk(): true; unwrap(): unknown }
    ? DescribeOkMember<T>
    : T extends { __tag: "some"; unwrap(): unknown }
      ? DescribeSomeMember<T>
      : T extends string
        ? string extends T
          ? "a string"
          : `${T & string}`
        : T extends number
          ? number extends T
            ? "a number"
            : `${T & number}`
          : T extends boolean
            ? "a boolean"
            : T extends bigint
              ? "a bigint"
              : T extends symbol
                ? "a symbol"
                : T extends null | undefined
                  ? "null or undefined"
                  : T extends { type: infer D extends PropertyKey }
                    ? `{ type: ${D & string} }`
                    : T extends { kind: infer D extends PropertyKey }
                      ? `{ kind: ${D & string} }`
                      : T extends { __tag: infer D extends PropertyKey }
                        ? `{ __tag: ${D & string} }`
                        : T extends { isOk(): infer B extends boolean }
                          ? `{ isOk: ${B} }`
                          : T extends object
                            ? "an object"
                            : "a value";

/**
 * The type of the `exhaustive` property when some input members are still
 * unhandled: a **non-callable** object carrying the custom error message, so
 * calling `.exhaustive()` itself fails to type-check with an error like
 * `NeverCase<"NonExhaustive: unhandled case { type: rect }">` — at the call
 * site, regardless of how the result is used.
 *
 * @template M The message string literal.
 * @internal
 */
export type NeverCase<M extends string> = { __nonExhaustive: M };
