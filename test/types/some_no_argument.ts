/**
 * G1 negative: `Option.some(sub)` requires its sub-pattern, exactly like
 * `Result.err` — `Option.some()` with no argument must be a compile error,
 * so a typo'd sub-pattern can never silently degrade to "match every
 * Some".
 *
 * Expected error: `TS2554` — `Expected 1 arguments, but got 0`.
 *
 * The handler deliberately does not touch its parameter: with no sub-pattern
 * the narrowed type is `unknown`, so reading a property would raise TS2339
 * here instead and mask the TS2554 this file exists to pin.
 *
 * @module
 */

import { match } from "../../src/match/index.ts";
import { None, Option, Some } from "../../src/option/index.ts";

type Payload = { status: "ready"; data: string } | { status: "pending" };

export const label = (o: Option<Payload>): string =>
  match(o)
    .with(
      // @ts-expect-error — `sub` is required; the bare pattern is `Option.some`
      Option.some(),
      () => "ready",
    )
    .with(Option.some({ status: "pending" }), () => "pending")
    .with(Option.none, () => "none")
    .exhaustive();

export const ready: Option<Payload> = Some({ status: "ready", data: "d" });
export const missing: Option<Payload> = None<Payload>();
