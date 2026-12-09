/**
 * Compile-time assertions for the test suite.
 *
 * Replaces `@std/testing/types` (JSR-only) with the same two pieces, so
 * `test/immutable.test.ts` keeps asserting type identity that the runtime can
 * never observe. Bun has no type-test API of its own, and these run under
 * `tsc -p tsconfig.json` — "./support/" is pulled in by `include: ["test"]`,
 * so nothing has to import them for them to be checked.
 *
 * @module
 */

/**
 * True only when `A` and `B` are the same type — not merely assignable to each
 * other, which would hide `readonly`/optional/`any` differences.
 */
export type IsExact<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

/**
 * Asserts (at compile time) that `value` has type `T` exactly.
 *
 * The parameter type is what carries the assertion: a mismatch is an argument
 * error, so the call cannot type-check.
 */
export function assertType<T>(value: T): void {
  void value;
}
