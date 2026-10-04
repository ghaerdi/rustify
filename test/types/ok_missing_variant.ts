/**
 * Negative type test — N2: an unhandled variant of a discriminated *value*
 * union must be a compile error too (`ok(sub)` is not just an `err(sub)`
 * mirror at the type level).
 *
 * Expected error: `TS2349` —
 * `NeverCase<"NonExhaustive: unhandled case { isOk: true }" | ...>`.
 *
 * KNOWN ASYMMETRY (documented debt, do not "fix" without investigation): the
 * `err` case names the missing variant (`{ kind: io }`); the `ok` case cannot
 * and reports the container instead (`{ isOk: true }`). Detection is correct
 * either way — only the description is less precise. A symmetric
 * `DescribeOkMember` was attempted and broke the type-check of the message
 * itself (the template literal stopped resolving to `string`), so it was
 * reverted.
 *
 * @module
 */
import { Ok, Result } from "../../src/result/index.ts";
import { match } from "../../src/match/index.ts";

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
