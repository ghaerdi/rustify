/**
 * Negative type test — N1: an unhandled variant of a discriminated error union
 * must be a compile error, and the message must NAME the missing variant.
 *
 * One `@ts-expect-error` per file on purpose: a directive swallows *every*
 * error on the following line, so bundling cases in one file lets a directive
 * intended for error A quietly absorb error B and pass.
 *
 * Expected error: `TS2349` —
 * `NeverCase<"NonExhaustive: unhandled case { kind: io }">`.
 *
 * @module
 */

import { match } from "../../src/match/index.ts";
import { Err, Ok, Result } from "../../src/result/index.ts";

type AppError =
  | { kind: "not_found"; id: string }
  | { kind: "io"; code: number };

export const label = (r: Result<number, AppError>): string =>
  match(r)
    .with(Result.err({ kind: "not_found" }), (e) => `missing ${e.id}`)
    // @ts-expect-error — the "io" variant of AppError is unhandled
    .exhaustive();

// Keeps the values referenced so the module has no unused-looking symbols.
export const sample: Result<number, AppError> = Err({ kind: "io", code: 13 });
export const ok: Result<number, AppError> = Ok(1);
