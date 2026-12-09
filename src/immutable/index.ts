/**
 * Deeply immutable version of a type.
 *
 * - `Array` → `ReadonlyArray` (tuples keep their positions)
 * - `Map` → `ReadonlyMap`
 * - `Set` → `ReadonlySet`
 * - Plain objects → all properties made `readonly` recursively
 * - Primitives, functions, `Date`, `RegExp`, `Promise`, `WeakMap`,
 *   `WeakSet`, and non-array readonly collections pass through unchanged.
 *
 * @module
 */

type Fn = (...args: never[]) => unknown;
type KeepMutable =
  | Fn
  | WeakMap<object, unknown>
  | WeakSet<object>
  | Date
  | RegExp
  | Promise<unknown>
  | ReadonlyMap<unknown, unknown>
  | ReadonlySet<unknown>;

/**
 * Deeply immutable version of a type. Recursively makes all properties
 * `readonly` and converts mutable collections to their readonly counterparts.
 *
 * @typeParam T - The type to make deeply immutable.
 *
 * @example
 * ```ts
 * type User = { name: string; tags: string[] };
 * type Frozen = Immutable<User>;
 * // { readonly name: string; readonly tags: readonly string[] }
 * ```
 */
export type Immutable<T> = T extends readonly unknown[]
  ? ImmutableArrayLike<T>
  : T extends Map<infer K, infer V>
    ? ImmutableMap<K, V>
    : T extends Set<infer Item>
      ? ImmutableSet<Item>
      : T extends KeepMutable
        ? T
        : T extends object
          ? ImmutableObject<T>
          : T;

type ImmutableArrayLike<T extends readonly unknown[]> = {
  readonly [Key in keyof T]: Immutable<T[Key]>;
};
type ImmutableMap<K, V> = ReadonlyMap<Immutable<K>, Immutable<V>>;
type ImmutableSet<T> = ReadonlySet<Immutable<T>>;
type ImmutableObject<T> = { readonly [Key in keyof T]: Immutable<T[Key]> };

/**
 * Deeply mutable version of a type. Recursively removes `readonly` modifiers
 * and converts readonly collections to their mutable counterparts.
 *
 * This is the inverse of `Immutable<T>`.
 *
 * @typeParam T - The type to make deeply mutable.
 *
 * @example
 * ```ts
 * type Frozen = Immutable<{ readonly name: string; readonly tags: readonly string[] }>;
 * type MutableUser = Mutable<Frozen>;
 * // { name: string; tags: string[] }
 * ```
 */
export type Mutable<T> = T extends readonly unknown[]
  ? MutableArrayLike<T>
  : T extends ReadonlyMap<infer K, infer V>
    ? MutableMap<K, V>
    : T extends ReadonlySet<infer Item>
      ? MutableSet<Item>
      : T extends KeepMutable
        ? T
        : T extends object
          ? MutableObject<T>
          : T;

type MutableArrayLike<T extends readonly unknown[]> = {
  -readonly [Key in keyof T]: Mutable<T[Key]>;
};
type MutableMap<K, V> = Map<Mutable<K>, Mutable<V>>;
type MutableSet<T> = Set<Mutable<T>>;
type MutableObject<T> = { -readonly [Key in keyof T]: Mutable<T[Key]> };
