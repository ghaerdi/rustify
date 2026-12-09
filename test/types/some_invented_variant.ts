/**
 * G3 negative (documented debt, pinned): a sub-pattern naming a variant
 * that does not exist removes nothing, so `.exhaustive()` still fails.
 *
 * `status` is NOT one of the keys `DescribeMissing` knows, so the leftover
 * `pending` variant is described by its container. That imprecision is
 * accepted for now (binding `sub` to `Pattern<T>` would reject the subset
 * form `Option.some({ code: 13 })` outright) — but it is pinned here so a
 * change to it has to be deliberate.
 *
 * The runtime half of this case is in `test/match.test.ts`: the case never
 * matches, and the next one takes over.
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
    .with(Option.some({ status: "ready" }), (p) => `ready ${p.data}`)
    .with(Option.some({ status: "failed" }), () => "failed")
    .with(Option.none, () => "none")
    // @ts-expect-error — the unhandled variant of the value union
    .exhaustive();
