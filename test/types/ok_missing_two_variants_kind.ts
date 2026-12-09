/**
 * G4 regression guard (Ok side, TWO variants left): the residual is a
 * rebuilt member whose `unwrap()` is a union of the surviving variants,
 * so the message is a union of two exact strings, in declaration order.
 *
 * This is the case that exercises the *rebuild* in `RemoveExtract`; the
 * single-variant files never narrow the contained union at all.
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
  | { kind: "a"; n: 1 }
  | { kind: "b"; n: 2 }
  | {
      kind: "c";
      n: 3;
    };

/**
 * The same case WITHOUT calling `.exhaustive()`. Reading the property is not
 * an error, so the type survives for the pin below to read — a
 * `@ts-expect-error` on the call would erase it into `any`.
 */
const chain = (p: Result<Payload, string>) =>
  match(p)
    .with(Result.ok({ kind: "a" }), (a) => `a ${a.n}`)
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
  | "NonExhaustive: unhandled case { kind: b }"
  | "NonExhaustive: unhandled case { kind: c }"
> = true;

/**
 * The same case, called — this is the error a user actually sees, pinned to
 * TS2349 on the non-callable `NeverCase`.
 */
export const label = (p: Result<Payload, string>) =>
  match(p)
    .with(Result.ok({ kind: "a" }), (a) => `a ${a.n}`)
    .with(Result.err, (e) => `failed ${e}`)
    // @ts-expect-error — the unhandled variant of the value union
    .exhaustive();
