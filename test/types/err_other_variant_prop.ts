/**
 * Negative type test — N5: the handler is narrowed to the sub-pattern's
 * variant, so a property belonging to a DIFFERENT variant of the same union
 * is a compile error — no accidental widening back to `E`.
 *
 * Expected error: `TS2339` — `Property 'code' does not exist on type
 * '{ kind: "not_found"; ... }'`.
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
    .with(Result.err({ kind: "not_found" }), (e) => {
      // @ts-expect-error — "code" belongs to the "io" variant, not "not_found"
      return `missing ${e.code}`;
    })
    .with(Result.err({ kind: "io" }), (e) => `io ${e.code}`)
    .exhaustive();

export const sample: Result<number, AppError> = Err({
  kind: "not_found",
  id: "z",
});
