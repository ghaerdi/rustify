/**
 * Negative type test — N3: `sub` is REQUIRED on both markers. Calling
 * `Result.err()` with no argument is a compile error, so a typo'd sub-pattern
 * (`{ kynd: "io" }`) can never silently degrade to "match every `Err`".
 *
 * The bare pattern is expressed by passing `Result.err` itself, not by calling
 * it with nothing.
 *
 * Expected error: `TS2554` — `Expected 1 arguments, but got 0`.
 *
 * An optional signature (`<const P = unknown>(sub?: P)`) that made
 * `Result.err()` equivalent to bare WAS tried and rejected by the user: it let
 * a misspelled sub-pattern compile and match everything, with no diagnostic.
 *
 * @module
 */

import { match } from "../../src/match/index.ts";
import { Err, Result } from "../../src/result/index.ts";

type AppError = { kind: "io"; code: number };

export const label = (r: Result<number, AppError>): string =>
  match(r)
    .with(Result.ok, (v) => `ok ${v}`)
    // @ts-expect-error — sub is required; the bare pattern is `Result.err`
    .with(Result.err(), (e) => `io ${e.code}`)
    .exhaustive();

export const sample: Result<number, AppError> = Err({ kind: "io", code: 13 });
