/**
 * Converts any value to its string representation.
 * Objects are serialized to JSON when their default string form would be `[object Object]`.
 * @param val The value to convert to a string.
 * @returns The string representation of `val`.
 * @internal
 */
export function toString(val: unknown): string {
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
