/**
 * Cross-entry identity brand for `Option` instances.
 *
 * A `require()` and an `import` of this package build **two distinct class
 * identities**, so `instanceof` answers `false` for a value created by the
 * other entry, and every public type guard / `match()` marker built on it
 * silently misses. `Symbol.for` is drawn from the realm-wide registry, so both
 * entries resolve the *same* symbol and the brand crosses the boundary.
 *
 * Installed with `Object.defineProperty` (non-enumerable) so a spread copy does
 * not inherit it: `{...Some(1)}` is not an `Option`.
 * @internal
 */
export const OPTION_BRAND: unique symbol = Symbol.for("rustify.option");

/** Cross-entry identity brand for `Result`. See {@link OPTION_BRAND}. @internal */
export const RESULT_BRAND: unique symbol = Symbol.for("rustify.result");

/**
 * Converts any value to its string representation.
 * Objects are serialized to JSON when their default string form would be `[object Object]`.
 * @param val The value to convert to a string.
 * @returns The string representation of `val`.
 * @internal
 */
export function renderValue(val: unknown): string {
  let value: string;
  try {
    value = String(val);
  } catch {
    // Objects without `toString`/`valueOf` (e.g. `Object.create(null)`) throw
    // here. This runs on the error path, so it must never add a second failure.
    value = "[object Object]";
  }
  if (value === "[object Object]") {
    try {
      value = JSON.stringify(val) ?? value;
    } catch {
      // Circular references or non-serializable values: keep the String form.
    }
  }
  return value;
}
