/**
 * Negative type test — N4: a sub-pattern that matches no variant of the error
 * union removes nothing, so `.exhaustive()` still fails — and the message
 * names the variants that were actually left over.
 *
 * Expected error: `TS2349` —
 * `NeverCase<"NonExhaustive: unhandled case { kind: not_found }" | "NonExhaustive: unhandled case { kind: io }">`.
 *
 * Note the handler deliberately never reads `e`: with a sub-pattern that no
 * variant of `E` can satisfy, the narrowed parameter is `never`, so touching a
 * property of it would raise `TS2339` here instead and mask the exhaustiveness
 * error we are actually asserting.
 *
 * @module
 */

import { match } from "../../src/match/index.ts";
import { Err, Result } from "../../src/result/index.ts";

type AppError =
  | { kind: "not_found"; id: string }
  | { kind: "io"; code: number };

export const label = (r: Result<number, AppError>): string =>
  match(r)
    .with(Result.ok, (v) => `ok ${v}`)
    // "permission_denied" is not a variant of AppError, so this case covers
    // nothing and both Err variants stay unhandled.
    .with(Result.err({ kind: "permission_denied" }), () => "denied")
    // @ts-expect-error — both Err variants remain unhandled
    .exhaustive();

export const sample: Result<number, AppError> = Err({ kind: "io", code: 13 });
