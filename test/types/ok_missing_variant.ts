/**
 * Negative type test — N2: an unhandled variant of a discriminated *value*
 * union must be a compile error too (`ok(sub)` is not just an `err(sub)`
 * mirror at the type level).
 *
 * Expected error: `TS2349` —
 * `NeverCase<"NonExhaustive: unhandled case { isOk: true }" | ...>`.
 *
 * WHY THIS FILE STILL SAYS `{ isOk: true }` — it used to claim the `ok` side
 * *could not* name the missing variant, which stopped being true when
 * `DescribeOkMember` landed. The payload here is discriminated on `status`,
 * which `DescribeMissing` does not recognise: it only knows `type` / `kind` /
 * `__tag`. So the message names the container for THIS input, while a `kind-`
 * or `type`-discriminated payload names its variant. The remaining imprecision
 * is the discriminant KEY, not the side of the match.
 *
 * `DescribeOkMember` exists and works. See
 * `test/types/ok_missing_variant_kind.ts` for the case that proves it, and
 * `test/types/ok_unrecognised_discriminant_status.ts` for its no-regression
 * counterpart, which pins this very message on purpose.
 *
 * @module
 */

import { match } from "../../src/match/index.ts";
import { Ok, Result } from "../../src/result/index.ts";

type Payload =
  | { status: "ready"; data: string }
  | { status: "pending"; since: number };

export const label = (r: Result<Payload, string>): string =>
  match(r)
    .with(Result.ok({ status: "ready" }), (p) => `ready ${p.data}`)
    // @ts-expect-error — the "pending" variant of Payload is unhandled
    .exhaustive();

export const sample: Result<Payload, string> = Ok({
  status: "pending",
  since: 5,
});
