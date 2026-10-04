/**
 * @module result
 *
 * Provides the `Result` type for representing operations that may succeed or fail.
 *
 * A `Result<T, E>` is either `Ok(value)` (containing a success value of type `T`)
 * or `Err(error)` (containing a failure value of type `E`). This enables explicit
 * error handling without throwing exceptions.
 *
 * ## Creating Results
 *
 * ```typescript
 * import { Ok, Err, Result } from "@ghaerdi/rustify/result";
 *
 * const success: Result<number, string> = Ok(42);
 * const failure: Result<number, string> = Err("something went wrong");
 *
 * // From a throwing function
 * const parsed = Result.from(() => JSON.parse("{\"x\": 1}"));
 *
 * // From an async function
 * const data = await Result.fromAsync(() => fetch("/api/data"));
 * ```
 *
 * ## Working with Results
 *
 * Results support functional chaining for error propagation:
 *
 * ```typescript
 * Ok(5)
 *   .map(x => x * 2)          // Ok(10)
 *   .andThen(x => x > 15 ? Err("too large") : Ok(x)) // Ok(10)
 *   .mapErr(e => new Error(e)) // Ok(10)
 *   .unwrap();                 // 10
 * ```
 *
 * ## Pattern Matching
 *
 * ```typescript
 * const message = result.match({
 *   Ok: (value) => `Success: ${value}`,
 *   Err: (error) => `Failed: ${error}`,
 * });
 * ```
 *
 * @see {@link Ok} to create a success value
 * @see {@link Err} to create a failure value
 */

import { OkImpl } from "./ok.ts";
import { ErrImpl } from "./err.ts";
import { PATTERN } from "../match/types.ts";
import { matchesPattern } from "../match/patterns.ts";
import type { RefinePattern } from "../match/types.ts";
/**
 * Represents the successful case (`Ok`) of a {@link Result}.
 * Contains the successful value of type `T`.
 * @template T The type of the successful value.
 * @template E The error type (typically `never` for Ok).
 * @example
 * ```typescript
 * Ok(10).unwrap(); // 10
 * ```
 */
export type Ok<T, E = never> = OkImpl<T, E>;

/**
 * Creates a new `Ok` result containing the given success value.
 * @template T The type of the success value.
 * @param value The success value to wrap in a Result.
 * @returns An `Ok<T>` result containing `value`.
 * @example
 * ```typescript
 * Ok(42).unwrap(); // 42
 * ```
 */
export const Ok = <T>(value: T): Ok<T, never> => new OkImpl(value);

/**
 * Represents the failure case (`Err`) of a {@link Result}.
 * Contains the error value of type `E`.
 * @template E The type of the error value.
 * @template T The type of the success value (usually `never` for Err).
 * @example
 * ```typescript
 * Err("fail").unwrapErr(); // "fail"
 * ```
 */
export type Err<T = never, E = unknown> = ErrImpl<T, E>;

/**
 * Creates a new `Err` result containing the given error value.
 * @template E The type of the error value.
 * @param value The error value to wrap in a Result.
 * @returns An `Err<E>` result containing `value`.
 * @example
 * ```typescript
 * Err("something went wrong").unwrapErr(); // "something went wrong"
 * ```
 */
export const Err = <E>(value: E): Err<never, E> => new ErrImpl(value);

/**
 * `Result<T, E>` is a type that represents either success (`Ok<T>`) or failure (`Err<E>`).
 * It's commonly used for error handling without resorting to exceptions.
 * @template T The type of the successful result.
 * @template E The type of the error result.
 */
export type Result<T, E> = Ok<T, E> | Err<T, E>;

/** @internal Success value types of a tuple of Results, preserving tuple shape. */
type ResultAllValues<T extends readonly Result<unknown, unknown>[]> = {
  -readonly [K in keyof T]: T[K] extends Result<infer V, unknown> ? V : never;
};

/** @internal Union of the error types of a tuple of Results. */
type ResultAllError<T extends readonly Result<unknown, unknown>[]> =
  T[number] extends Result<unknown, infer E> ? E : never;

/**
 * Default error transformation function used by `Result.from` and `Result.fromAsync`.
 * Extracts the `message` property if the error is an `Error` instance, otherwise returns the error as is.
 * @param error The caught error.
 * @returns The transformed error, typically a string or the original error.
 * @note Not a standard Rust Result method. Helper for `Result.from` and `Result.fromAsync`.
 * @example
 * ```typescript
 * defaultErrorTransform(new Error("Failed")); // "Failed"
 * defaultErrorTransform("Just string"); // "Just string"
 * ```
 */
function defaultErrorTransform<E = unknown>(error: unknown): E {
  return (error instanceof Error ? error.message : error) as E;
}

/** Static methods for creating and checking `Result` values. */
interface ResultTypeStatics {
  /**
   * Wraps a synchronous function that might throw an error or return a Result,
   * returning its outcome as a `Result<T, E>`. Executes the function immediately.
   * - If `fn()` returns a `Result`, it's returned directly.
   * - If `fn()` returns a value `v`, it's wrapped in `Ok(v)`.
   * - If `fn()` throws an error, it's caught and returned as `Err(transformedError)`.
   *
   * @template T The type of the successful result of `fn` (if it doesn't return a Result).
   * @template E The type of the error value in the returned `Err`. Defaults to `unknown`.
   * @param fn The synchronous function to wrap and execute.
   * @param errorTransform An optional function to transform a caught error into the desired error type `E`.
   * Defaults to extracting `error.message` if it's an Error instance, otherwise uses the error directly.
   * @returns A `Result<T, E>` representing the outcome.
   * @note Not a standard Rust Result method. Convenience for converting throwing functions or existing Results.
   * @example
   * ```typescript
   * Result.from(() => JSON.parse('{"a": 1}')).unwrap(); // { a: 1 }
   * Result.from(() => JSON.parse('invalid')).isErr(); // true
   * Result.from(() => Ok(10)).unwrap(); // 10
   * Result.from(() => { throw "err"; }, (e) => ({ m: e })).unwrapErr(); // { m: "err" }
   * ```
   */
  from<T, E = unknown>(
    fn: () => T | Result<T, any>,
    errorTransform?: (error: unknown) => E,
  ): Result<T, E>;

  /**
   * Wraps an asynchronous function (returning a Promise) that might throw, reject,
   * or resolve with a Result, returning its outcome as a `Promise<Result<T, E>>`.
   * Executes the function immediately and awaits its result.
   * - If the promise resolves with a `Result`, it's returned directly.
   * - If the promise resolves with a value `v`, it's wrapped in `Ok(v)`.
   * - If the function throws synchronously or the promise rejects, the error is caught and returned as `Err(transformedError)`.
   *
   * @template T The type of the successful resolved value (if it's not a Result).
   * @template E The type of the error value in the returned `Err`. Defaults to `unknown`.
   * @param fn The asynchronous function to wrap and execute. It should return `Promise<T>` or `Promise<Result<T, any>>`.
   * @param errorTransform An optional function to transform a caught error (sync or async) into the desired error type `E`.
   * Defaults to extracting `error.message` if it's an Error instance, otherwise uses the error directly.
   * @returns A `Promise<Result<T, E>>` representing the eventual outcome.
   * @note Not a standard Rust Result method. Convenience for handling Promises.
   * @example
   * ```typescript
   * // Assuming async functions:
   * // await Result.fromAsync(async () => 5); // Resolves to Ok(5)
   * // await Result.fromAsync(async () => { throw "err"; }); // Resolves to Err("err")
   * // await Result.fromAsync(async () => Ok(10)); // Resolves to Ok(10)
   * ```
   */
  fromAsync<T, E = unknown>(
    fn: () => Promise<T | Result<T, any>>,
    errorTransform?: (error: unknown) => E,
  ): Promise<Result<T, E>>;

  /**
   * Combines an array (or tuple) of Results into a single Result, short-circuiting
   * on the first `Err`.
   *
   * - If every element is `Ok`, returns `Ok` containing the unwrapped values.
   * - If any element is `Err`, returns that `Err` immediately — later elements
   *   are not evaluated.
   *
   * For literal arrays the tuple type is preserved (`Promise.all`-style), and the
   * error types across elements are unified into a union.
   *
   * @template T The tuple/array of Results to combine.
   * @param results The Results to combine.
   * @returns A `Result` containing all unwrapped values, or the first error.
   * @note Not a standard Rust Result method. Rust achieves this via iterator `.collect()`.
   * @example
   * ```typescript
   * Result.all([Ok(1), Ok("a")]).unwrap(); // [1, "a"] — typed [number, string]
   * Result.all([Ok(1), Err("boom")]).unwrapErr(); // "boom"
   * Result.all([]).unwrap(); // []
   * ```
   */
  all<const T extends readonly Result<unknown, unknown>[]>(
    results: T,
  ): Result<ResultAllValues<T>, ResultAllError<T>>;

  /**
   * Maps each element of an array through a function returning a `Result`, then
   * combines the results into a single `Result` (map + `all`).
   *
   * Short-circuits: `fn` stops being called as soon as one element yields `Err`.
   *
   * @template T The element type of the input array.
   * @template U The value type produced by `fn`.
   * @template E The error type produced by `fn`.
   * @param items The array of values to map.
   * @param fn The function mapping each value to a `Result`.
   * @returns A `Result` containing all mapped values, or the first error.
   * @note Not a standard Rust Result method. Equivalent to `iter().map(fn).collect()` in Rust.
   * @example
   * ```typescript
   * Result.traverse(["1", "2"], (s) => Result.from(() => JSON.parse(s))).unwrap();
   * // [1, 2]
   * ```
   */
  traverse<T, U, E>(
    items: readonly T[],
    fn: (item: T) => Result<U, E>,
  ): Result<U[], E>;

  /**
   * Checks if a value is a Result (either Ok or Err) created by this library.
   * Useful for type guards or conditional logic based on whether a value is a Result.
   * @param value The value to check.
   * @returns True if the value is an Ok or Err instance, false otherwise.
   * @note Not a standard Rust Result method. Utility for type checking.
   * @example
   * ```typescript
   * Result.isResult(Ok(1)); // true
   * Result.isResult(Err("error")); // true
   * Result.isResult(123); // false
   * Result.isResult(null); // false
   * ```
   */
  isResult<T, E>(value: unknown): value is Result<T, E>;

  /**
   * Type guard that narrows a value to the `Ok` variant of `Result<T, E>` —
   * the imperative counterpart of the {@link Result.ok} match pattern.
   *
   * After `Result.isOk(value)`, `value` has type `Ok<T, E>` (and the false
   * branch is narrowed to `Err<T, E>`).
   *
   * ```typescript
   * const message = (res: Result<number, string>): string => {
   *   if (Result.isOk(res)) return `ok: ${res.unwrap()}`; // res: Ok
   *   return `err: ${res.unwrapErr()}`; // res: Err
   * };
   * ```
   */
  isOk: <T, E>(value: unknown) => value is Ok<T, E>;

  /**
   * Type guard that narrows a value to the `Err` variant of `Result<T, E>` —
   * the imperative counterpart of the {@link Result.err} match pattern.
   *
   * ```typescript
   * const failed = (res: Result<number, string>): boolean => Result.isErr(res);
   * ```
   */
  isErr: <T, E>(value: unknown) => value is Err<T, E>;

  /**
   * A pattern for `match()` that matches `Ok` and passes the **unwrapped
   * value** to the handler.
   *
   * **Call it with a sub-pattern** to handle one variant of a discriminated
   * value union per case: `Result.ok({ status: "ready" })` matches only the
   * `Ok` results whose unwrapped value matches that sub-pattern, and the
   * handler receives the value narrowed by it. Each case removes the variants
   * it covers from the exhaustiveness accounting, so `.exhaustive()` stays a
   * compile error until every variant of `T` has one.
   *
   * Used bare — `Result.ok` — it matches every `Ok`, exactly as before.
   *
   * @example
   * ```typescript
   * type Payload = { status: "ready"; data: string } | { status: "pending" };
   *
   * const label = (r: Result<Payload, string>) =>
   *   match(r)
   *     .with(Result.ok({ status: "ready" }), (p) => `ready: ${p.data}`)
   *     .with(Result.ok({ status: "pending" }), () => "pending")
   *     .with(Result.err, (e) => `failed: ${e}`)
   *     .exhaustive();
   * ```
   */
  ok: RefinePattern<"unwrap", unknown, { isOk(): true }>;

  /**
   * A pattern for `match()` that matches `Err` and passes the **unwrapped
   * error** to the handler.
   *
   * **Call it with a sub-pattern** to handle one variant of a discriminated
   * error union per case: `Result.err({ kind: "not_found" })` matches only the
   * `Err` results whose unwrapped error matches that sub-pattern, and the
   * handler receives the error narrowed by it. Each case removes the variants
   * it covers from the exhaustiveness accounting, so `.exhaustive()` stays a
   * compile error — naming the variant — until every variant of `E` has one.
   *
   * Used bare — `Result.err` — it matches every `Err`, exactly as before.
   *
   * @example
   * ```typescript
   * type AppError = { kind: "not_found"; id: string } | { kind: "io"; code: number };
   *
   * const label = (r: Result<number, AppError>) =>
   *   match(r)
   *     .with(Result.ok, (v) => `ok: ${v}`)
   *     .with(Result.err({ kind: "not_found" }), (e) => `missing ${e.id}`)
   *     .with(Result.err({ kind: "io" }), (e) => `io ${e.code}`)
   *     .exhaustive();
   * ```
   */
  err: RefinePattern<"unwrapErr", unknown, { isErr(): true }>;
}

/**
 * Provides static methods for creating and handling Result instances.
 */
export const Result: ResultTypeStatics = {
  /** @inheritDoc */
  from<T, E = unknown>(
    fn: () => T | Result<T, any>,
    errorTransform: (error: unknown) => E = defaultErrorTransform,
  ): Result<T, E> {
    try {
      const value = fn();
      if (Result.isResult<T, E>(value)) {
        return value as Result<T, E>;
      }
      return Ok(value as T);
    } catch (error) {
      return Err(errorTransform(error));
    }
  },

  /** @inheritDoc */
  async fromAsync<T, E = unknown>(
    fn: () => Promise<T | Result<T, any>>,
    errorTransform: (error: unknown) => E = defaultErrorTransform,
  ): Promise<Result<T, E>> {
    try {
      const value = await fn();
      if (Result.isResult<T, E>(value)) {
        return value as Result<T, E>;
      }
      return Ok(value as T);
    } catch (error) {
      return Err(errorTransform(error));
    }
  },

  /** @inheritDoc */
  all<const T extends readonly Result<unknown, unknown>[]>(
    results: T,
  ): Result<ResultAllValues<T>, ResultAllError<T>> {
    for (const result of results) {
      if (result.isErr()) {
        return result as unknown as Result<
          ResultAllValues<T>,
          ResultAllError<T>
        >;
      }
    }
    return Ok(
      results.map((result) => result.unwrap()) as ResultAllValues<T>,
    );
  },

  /** @inheritDoc */
  traverse<T, U, E>(
    items: readonly T[],
    fn: (item: T) => Result<U, E>,
  ): Result<U[], E> {
    const values: U[] = [];
    for (const item of items) {
      const result = fn(item);
      if (result.isErr()) {
        return result as unknown as Result<U[], E>;
      }
      values.push(result.unwrap());
    }
    return Ok(values);
  },

  /** @inheritDoc */
  isResult<T, E>(value: unknown): value is Result<T, E> {
    return value instanceof OkImpl || value instanceof ErrImpl;
  },

  /** @inheritDoc */
  isOk: <T, E>(value: unknown): value is Ok<T, E> =>
    Result.isResult(value) && value.isOk(),

  /** @inheritDoc */
  isErr: <T, E>(value: unknown): value is Err<T, E> =>
    Result.isResult(value) && value.isErr(),

  ok: resultPattern("unwrap", isOkVariant),

  err: resultPattern("unwrapErr", isErrVariant),
};

/** `Result.isOk` as a plain predicate, for {@link resultPattern}. */
function isOkVariant(value: unknown): boolean {
  return Result.isResult(value) && value.isOk();
}

/** `Result.isErr` as a plain predicate, for {@link resultPattern}. */
function isErrVariant(value: unknown): boolean {
  return Result.isResult(value) && value.isErr();
}

/**
 * Builds a callable extract-marker for `Result`: `resultPattern(key, test)` is
 * the bare pattern, and calling it with a sub-pattern returns one bound to that
 * sub-pattern.
 *
 * Callable while carrying own properties is fine — the pattern is a function
 * object with `[PATTERN]` and `extract` attached. Both `Result.ok` and
 * `Result.err` are built here so the two stay symmetric by construction.
 *
 * With no sub-pattern the type parameter is `unknown`, so `Narrow` yields the
 * plain unwrapped value and `Remove` removes every matching member — exactly
 * the pre-existing bare behaviour.
 *
 * @param key The method that extracts the value to hand to the handler.
 * @param test Whether the input is the variant this pattern matches.
 */
function resultPattern<K extends "unwrap" | "unwrapErr">(
  key: K,
  test: (value: unknown) => boolean,
  sub?: unknown,
): RefinePattern<K, unknown, { isOk(): true } | { isErr(): true }> {
  const pattern =
    ((next: unknown) => resultPattern(key, test, next)) as unknown as
      & RefinePattern<K, unknown, { isOk(): true } | { isErr(): true }>
      & {
        [PATTERN]: "extract";
        extract: (value: unknown) => { ok: boolean; value?: unknown };
      };
  return Object.assign(pattern, {
    [PATTERN]: "extract" as const,
    extract: (value: unknown) => {
      if (!test(value)) return { ok: false };
      const extracted = (value as Record<K, () => unknown>)[key]();
      if (sub === undefined) return { ok: true, value: extracted };
      // Delegate to the match engine so a sub-pattern behaves identically
      // here and as a standalone `.with(...)` pattern.
      return matchesPattern(sub, extracted);
    },
  });
}
