/**
 * G4 regression guard (Ok side, `type`): `type` is a recognised
 * discriminant key, so the message names the variant — `{ type: rect }`.
 *
 * Pinned as a separate file from the `kind` case because the key list in
 * `DescribeOkDiscriminant` is fixed (`type` / `kind` / `__tag`) and one
 * file must not carry two `@ts-expect-error` directives.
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

type Shape =
  | { type: "circle"; radius: number }
  | {
      type: "rect";
      width: number;
    };

/**
 * The same case WITHOUT calling `.exhaustive()`. Reading the property is not
 * an error, so the type survives for the pin below to read — a
 * `@ts-expect-error` on the call would erase it into `any`.
 */
const chain = (s: Result<Shape, string>) =>
  match(s)
    .with(Result.ok({ type: "circle" }), (c) => `circle ${c.radius}`)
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
  "NonExhaustive: unhandled case { type: rect }"
> = true;

/**
 * The same case, called — this is the error a user actually sees, pinned to
 * TS2349 on the non-callable `NeverCase`.
 */
export const label = (s: Result<Shape, string>) =>
  match(s)
    .with(Result.ok({ type: "circle" }), (c) => `circle ${c.radius}`)
    .with(Result.err, (e) => `failed ${e}`)
    // @ts-expect-error — the unhandled variant of the value union
    .exhaustive();
