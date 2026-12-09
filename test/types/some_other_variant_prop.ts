/**
 * G1 negative: the handler is narrowed to the sub-pattern's variant, so a
 * property of a DIFFERENT variant of the same union is a compile error —
 * no accidental widening back to `T`.
 *
 * Expected error: `TS2339` — `Property 'since' does not exist on type
 * '{ status: "ready"; ... }'`.
 *
 * @module
 */

import { match } from "../../src/match/index.ts";
import { Option } from "../../src/option/index.ts";

type Payload =
  | { status: "ready"; data: string }
  | {
      status: "pending";
      since: number;
    };

export const label = (o: Option<Payload>) =>
  match(o)
    .with(Option.some({ status: "ready" }), (p) => {
      // @ts-expect-error — `since` belongs to the "pending" variant
      return `ready ${p.since}`;
    })
    .with(Option.some({ status: "pending" }), (p) => `pending ${p.since}`)
    .with(Option.none, () => "none")
    .exhaustive();
