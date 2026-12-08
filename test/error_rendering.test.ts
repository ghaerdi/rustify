/**
 * Pins how the library renders a value inside its own error messages.
 *
 * `toString()` (src/utils.ts) is on the **error path**: `MatchImpl.exhaustive()`,
 * `Err.unwrap()` and `Err.expect()` all interpolate it into the thrown message.
 * If that render throws, the user loses both the diagnostic and the payload —
 * they get `TypeError: Cannot convert object to primitive value` instead of the
 * library's own message.
 *
 * Non-vacuity: mutating `src/utils.ts`'s `value === "[object Object]"` branch
 * (never serialising) kills the plain-object cases below. The null-prototype
 * cases were red when written.
 *
 * @module
 */
import { describe, test } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { Err, match, P } from "../src/index.ts";

/** The documented prefix of the no-match diagnostic. */
const NO_MATCH = "No pattern matched the value";

/**
 * Builds a match whose only case can never fire, so `exhaustive()` throws.
 *
 * The input is cast to `string` for the type system only — `P.when`'s predicate
 * lies about what it accepts, which is the point: the types claim the case
 * covers `string`, the runtime never matches, and `exhaustive()` is the safety
 * net that throws. Same shape as `test/match.test.ts`'s "lying type-guard" case.
 */
const neverMatches = (value: unknown) =>
  match(value as string)
    .with(P.when((_v): _v is string => false), () => 1)
    .exhaustive();

describe("error rendering — match()", () => {
  test("exhaustive() names a plain-object payload instead of [object Object]", () => {
    expect(() => neverMatches({ a: 1 })).toThrow(
      `${NO_MATCH} {"a":1}.`,
    );
  });

  test("exhaustive() serialises a nested plain object", () => {
    expect(() => neverMatches({ a: { b: [1, 2] } })).toThrow(
      `${NO_MATCH} {"a":{"b":[1,2]}}.`,
    );
  });

  test("exhaustive() falls back on a circular payload, still naming the value", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    // JSON.stringify throws on the cycle; the documented fallback is String().
    expect(() => neverMatches(circular)).toThrow(
      `${NO_MATCH} [object Object].`,
    );
  });

  test("exhaustive() renders a null-prototype payload, not a TypeError", () => {
    // `Object.create(null)` has no toString/valueOf, so `String()` throws. The
    // library must still report *its* diagnostic **and keep the payload**: a
    // bare `[object Object]` here is the same loss the plain-object cases above
    // guard against, just reached through the catch branch. `src/utils.ts:3`
    // documents the JSON form as the contract.
    const payload = Object.create(null) as Record<string, unknown>;
    payload.reason = "disk full";
    expect(() => neverMatches(payload)).toThrow(
      `${NO_MATCH} {"reason":"disk full"}.`,
    );
  });
});

describe("error rendering — Err", () => {
  test("unwrap() serialises a plain-object error", () => {
    expect(() => Err({ code: "E_NOENT" }).unwrap()).toThrow(
      'Tried to unwrap Error: {"code":"E_NOENT"}',
    );
  });

  test("expect() keeps the caller's message and appends the payload", () => {
    expect(() => Err({ code: "E_NOENT" }).expect("open failed")).toThrow(
      'open failed: {"code":"E_NOENT"}',
    );
  });

  test("unwrap() renders a null-prototype error payload", () => {
    // Same contract as the plain-object case above: the fix must restore the
    // payload, not merely stop throwing.
    const payload = Object.create(null) as Record<string, unknown>;
    payload.reason = "disk full";
    expect(() => Err(payload).unwrap()).toThrow(
      'Tried to unwrap Error: {"reason":"disk full"}',
    );
  });
});
