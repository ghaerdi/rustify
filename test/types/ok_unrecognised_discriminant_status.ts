/**
 * NO-REGRESSION guard: `DescribeOkDiscriminant` recognises only `type`,
 * `kind` and `__tag`. A payload discriminated on `status` has no
 * recognised key, so the message MUST still be the container name.
 *
 * This is accepted debt, not an accident — pinned on purpose. Any change to
 * the key list has to come with a deliberate decision about this file.
 *
 * @module
 */

import { match } from "../../src/match/index.ts";
import { Result } from "../../src/result/index.ts";

/**
 * The exact `exhaustive()` diagnostic carried by a `Match`, or `never` when the
 * match is complete and the property is callable.
 */
type Msg<T> = T extends { __nonExhaustive: infer M extends string } ? M : never;

/**
 * Invariant string equality. Rejects a wrong string, a wrong UNION of strings,
 * and — because `Eq` is invariant — `any` on either side, which a plain
 * assignment would accept.
 */
type Eq<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

type Payload =
  | { status: "ready"; data: string }
  | {
      status: "pending";
      since: number;
    };

/**
 * The same case WITHOUT calling `.exhaustive()`. Reading the property is not
 * an error, so the type survives for the pin below to read — a
 * `@ts-expect-error` on the call would erase it into `any`.
 */
const chain = (r: Result<Payload, string>) =>
  match(r)
    .with(Result.ok({ status: "ready" }), (p) => `ready ${p.data}`)
    .with(Result.err, (e) => `failed ${e}`);

/**
 * The diagnostic this match must produce, pinned as an exact string.
 *
 * Asserting only that *an* error exists is what let the symmetric
 * diagnostic land with no protecting test: every message satisfied a
 * bare `@ts-expect-error`, including the container name it replaced.
 * `Eq` is invariant, so this also rejects an `any` or a wider union.
 */
type Actual = Msg<ReturnType<typeof chain>["exhaustive"]>;
export const pinned: Eq<
  Actual,
  "NonExhaustive: unhandled case { isOk: true }"
> = true;

/**
 * The same case, called — this is the error a user actually sees, pinned to
 * TS2349 on the non-callable `NeverCase`.
 */
export const label = (r: Result<Payload, string>) =>
  match(r)
    .with(Result.ok({ status: "ready" }), (p) => `ready ${p.data}`)
    .with(Result.err, (e) => `failed ${e}`)
    // @ts-expect-error — the unhandled variant of the value union
    .exhaustive();
