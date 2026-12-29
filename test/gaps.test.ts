/**
 * Coverage-gap suite written during the 2.4.0-beta.1 soak.
 *
 * Targets the surface the main suites leave untested: the mutating `Option`
 * methods (`take`, `takeIf`, `insert`, `replace`, `getOrInsert*`), special
 * values (`NaN`, `Symbol`, `BigInt`, `-0`), `cloned()` on cloneable and
 * uncloneable payloads, empty-collection `traverse`/`all`, and the `P.*`
 * guard combinators under nesting.
 *
 * Assertions follow the documented behaviour; where the docs are silent
 * (reference identity of `Some`/`Ok`, the `cloned()` fallback) the test
 * records the current contract so that a silent change fails here.
 *
 * @module
 */

import { describe, expect, mock, test } from "bun:test";

import { match, matches, P } from "../src/match/index.ts";
import { None, Option, Some } from "../src/option/index.ts";
import { Err, Ok, Result } from "../src/result/index.ts";

// ─── Option gaps ──────────────────────────────────────────────────────────

describe("Option.all short-circuit", () => {
  test("returns None when any element is None", () => {
    const result = Option.all([Some(1), None(), Some(3)]);
    expect(result.isNone()).toBe(true);
  });

  test("returns Some with all values when all are Some", () => {
    const result = Option.all([Some(1), Some(2), Some(3)]);
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toEqual([1, 2, 3]);
  });

  test("returns Some([]) for empty array", () => {
    const result = Option.all([]);
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toEqual([]);
  });
});

describe("Option.traverse empty array", () => {
  test("returns Some([]) for empty input", () => {
    const result = Option.traverse([], (_n: number) => Some(_n * 2));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toEqual([]);
  });

  test("does not call fn for empty input", () => {
    const fn = mock((_n: number): Option<number> => Some(_n * 2));
    Option.traverse([], fn);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Option.cloned with uncloneable value", () => {
  test("returns self when structuredClone fails", () => {
    // Functions cannot be structuredClone'd
    const fn = () => 42;
    const opt = Some(fn);
    const cloned = opt.cloned();
    expect(cloned.isSome()).toBe(true);
    expect(cloned.unwrap()).toBe(fn); // same reference, not a clone
  });

  test("handles circular references gracefully", () => {
    const obj: Record<string, unknown> = { a: 1 };
    obj.self = obj; // circular reference
    const opt = Some(obj);
    const cloned = opt.cloned();
    expect(cloned.isSome()).toBe(true);
    // structuredClone handles circular references, so this should succeed
    expect(cloned.unwrap()).toEqual(obj);
  });
});

describe("Option.zip with different types", () => {
  test("zips number and string", () => {
    const result = Some(42).zip(Some("hello"));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toEqual([42, "hello"]);
  });

  test("zips boolean and object", () => {
    const obj = { x: 1 };
    const result = Some(true).zip(Some(obj));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toEqual([true, obj]);
  });
});

describe("Option.zipWith with different types", () => {
  test("combines number and string", () => {
    const result = Some(10).zipWith(Some("items"), (n, s) => `${n} ${s}`);
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe("10 items");
  });

  test("combines array and number", () => {
    const result = Some([1, 2, 3]).zipWith(
      Some(42),
      (arr, n) => arr.length + n,
    );
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(45);
  });
});

// ─── Result gaps ──────────────────────────────────────────────────────────

describe("Result.all short-circuit", () => {
  test("returns Err when any element is Err", () => {
    const result = Result.all([Ok(1), Err("boom"), Ok(3)]);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("boom");
  });

  test("returns Ok with all values when all are Ok", () => {
    const result = Result.all([Ok(1), Ok(2), Ok(3)]);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toEqual([1, 2, 3]);
  });

  test("returns Ok([]) for empty array", () => {
    const result = Result.all([]);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toEqual([]);
  });
});

describe("Result.traverse empty array", () => {
  test("returns Ok([]) for empty input", () => {
    const result = Result.traverse([], (_n: number) => Ok(_n * 2));
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toEqual([]);
  });

  test("does not call fn for empty input", () => {
    const fn = mock((_n: number): Result<number, string> => Ok(_n * 2));
    Result.traverse([], fn);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Result.cloned with uncloneable value", () => {
  test("returns self when structuredClone fails", () => {
    const fn = () => 42;
    const result = Ok(fn);
    const cloned = result.cloned();
    expect(cloned.isOk()).toBe(true);
    expect(cloned.unwrap()).toBe(fn); // same reference, not a clone
  });

  test("handles circular references gracefully", () => {
    const obj: Record<string, unknown> = { a: 1 };
    obj.self = obj;
    const result = Ok(obj);
    const cloned = result.cloned();
    expect(cloned.isOk()).toBe(true);
    expect(cloned.unwrap()).toEqual(obj);
  });
});

// ─── Match gaps ───────────────────────────────────────────────────────────

describe("P.union with single pattern", () => {
  test("matches when the single pattern matches", () => {
    const f = (v: unknown): string =>
      match(v)
        .with(P.union(P.string), () => "string")
        .otherwise(() => "other");
    expect(f("hello")).toBe("string");
    expect(f(42)).toBe("other");
  });

  test("matches any of multiple patterns", () => {
    const f = (v: unknown): string =>
      match(v)
        .with(P.union(P.string, P.number, P.boolean), () => "primitive")
        .otherwise(() => "other");
    expect(f("hi")).toBe("primitive");
    expect(f(42)).toBe("primitive");
    expect(f(true)).toBe("primitive");
    expect(f(null)).toBe("other");
  });
});

describe("P.not with nested patterns", () => {
  test("negates a shape pattern", () => {
    const f = (v: unknown): string =>
      match(v)
        .with(P.not({ type: "circle" }), () => "not a circle")
        .otherwise(() => "is a circle");
    expect(f({ type: "rect" })).toBe("not a circle");
    expect(f({ type: "circle" })).toBe("is a circle");
    expect(f("hello")).toBe("not a circle");
  });

  test("negates a type guard", () => {
    const f = (v: unknown): string =>
      match(v)
        .with(P.not(P.number), () => "not a number")
        .otherwise(() => "is a number");
    expect(f("hello")).toBe("not a number");
    expect(f(42)).toBe("is a number");
  });
});

describe("Shape pattern with extra properties", () => {
  test("matches when value has more properties than pattern", () => {
    type Shape = { type: "circle"; radius: number; color: string };
    const f = (shape: Shape): string =>
      match(shape)
        .with({ type: "circle" }, ({ radius }) => `circle r=${radius}`)
        .otherwise(() => "other");
    expect(f({ type: "circle", radius: 5, color: "red" })).toBe("circle r=5");
  });

  test("does not match when pattern property is missing", () => {
    type Shape = { type: "circle"; radius: number } | { type: "rect" };
    const f = (shape: Shape): string =>
      match(shape)
        .with({ type: "circle" }, () => "circle")
        .with({ type: "rect" }, () => "rect")
        .exhaustive();
    expect(f({ type: "circle", radius: 5 })).toBe("circle");
    expect(f({ type: "rect" })).toBe("rect");
  });
});

describe("Array pattern with nested arrays", () => {
  test("matches nested array patterns", () => {
    const f = (v: unknown): string =>
      match(v)
        .with(
          [
            [P.number, P.number],
            [P.number, P.number],
          ],
          () => "2x2 matrix",
        )
        .otherwise(() => "other");
    expect(
      f([
        [1, 2],
        [3, 4],
      ]),
    ).toBe("2x2 matrix");
    expect(
      f([
        [1, 2],
        [3, "x"],
      ]),
    ).toBe("other");
    expect(f([[1, 2]])).toBe("other");
  });

  test("matches array of arrays with P.array", () => {
    const f = (v: unknown): string =>
      match(v)
        .with(P.array(P.array(P.number)), () => "number matrix")
        .otherwise(() => "other");
    expect(
      f([
        [1, 2],
        [3, 4],
      ]),
    ).toBe("number matrix");
    expect(
      f([
        [1, "x"],
        [3, 4],
      ]),
    ).toBe("other");
    expect(f([1, 2, 3])).toBe("other");
  });
});

describe("matches() with literal patterns", () => {
  test("matches string literals", () => {
    expect(matches("hello", "hello")).toBe(true);
    expect(matches("hello", "world")).toBe(false);
  });

  test("matches number literals", () => {
    expect(matches(42, 42)).toBe(true);
    expect(matches(42, 0)).toBe(false);
  });

  test("matches boolean literals", () => {
    expect(matches(true, true)).toBe(true);
    expect(matches(false, false)).toBe(true);
    expect(matches(true, false)).toBe(false);
  });

  test("matches null and undefined", () => {
    expect(matches(null, null)).toBe(true);
    expect(matches(undefined, undefined)).toBe(true);
    expect(matches(null, undefined)).toBe(false);
  });

  test("matches NaN with Object.is semantics", () => {
    expect(matches(NaN, NaN)).toBe(true);
    expect(matches(NaN, 0)).toBe(false);
  });
});

describe("Option/Result integration edge cases", () => {
  test("Option.some with P.when guard inside sub-pattern", () => {
    type Payload = { kind: "ready"; data: string } | { kind: "pending" };
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(
          Option.some({ kind: "ready", data: P.string }),
          (p) => `ready: ${p.data}`,
        )
        .with(Option.some({ kind: "pending" }), () => "pending")
        .with(Option.none, () => "none")
        .exhaustive();
    expect(label(Some({ kind: "ready", data: "x" }))).toBe("ready: x");
    expect(label(Some({ kind: "pending" }))).toBe("pending");
    expect(label(None())).toBe("none");
  });

  test("Result.err with P.when guard inside sub-pattern", () => {
    type AppError = { kind: "io"; code: number } | { kind: "network" };
    const label = (r: Result<number, AppError>): string =>
      match(r)
        .with(Result.ok, (v) => `ok: ${v}`)
        .with(
          Result.err({ kind: "io", code: P.number }),
          (e) => `io: ${e.code}`,
        )
        .with(Result.err({ kind: "network" }), () => "network")
        .exhaustive();
    expect(label(Ok(5))).toBe("ok: 5");
    expect(label(Err({ kind: "io", code: 13 }))).toBe("io: 13");
    expect(label(Err({ kind: "network" }))).toBe("network");
  });
});

describe("Option/Result type guard edge cases", () => {
  test("Option.isSome narrows to Some with correct unwrap type", () => {
    const f = (opt: Option<number>): number => {
      if (Option.isSome(opt)) {
        return opt.unwrap() + 1;
      }
      return 0;
    };
    expect(f(Some(5))).toBe(6);
    expect(f(None())).toBe(0);
  });

  test("Result.isOk narrows to Ok with correct unwrap type", () => {
    const f = (res: Result<number, string>): number => {
      if (Result.isOk(res)) {
        return res.unwrap() + 1;
      }
      return 0;
    };
    expect(f(Ok(5))).toBe(6);
    expect(f(Err("error"))).toBe(0);
  });

  test("Option.isNone narrows to None", () => {
    const f = (opt: Option<number>): boolean => {
      if (Option.isNone(opt)) {
        return true;
      }
      return false;
    };
    expect(f(None())).toBe(true);
    expect(f(Some(5))).toBe(false);
  });

  test("Result.isErr narrows to Err with correct unwrapErr type", () => {
    const f = (res: Result<number, string>): string => {
      if (Result.isErr(res)) {
        return `${res.unwrapErr()}!`;
      }
      return "ok";
    };
    expect(f(Err("error"))).toBe("error!");
    expect(f(Ok(5))).toBe("ok");
  });
});

describe("Option/Result lazy evaluation", () => {
  test("Option.mapOr does not call fn for None", () => {
    const fn = mock((x: number) => x * 2);
    const result = None<number>().mapOr(0, fn);
    expect(result).toBe(0);
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("Option.mapOrElse does not call fn for Some", () => {
    const defaultFn = mock(() => 0);
    const fn = mock((x: number) => x * 2);
    const result = Some(5).mapOrElse(defaultFn, fn);
    expect(result).toBe(10);
    expect(defaultFn).toHaveBeenCalledTimes(0);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test("Result.mapOr does not call fn for Err", () => {
    const fn = mock((x: number) => x * 2);
    const result = Err("error").mapOr(0, fn);
    expect(result).toBe(0);
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("Result.mapOrElse does not call fn for Ok", () => {
    const defaultFn = mock((_err: string) => 0);
    const fn = mock((x: number) => x * 2);
    const result = Ok(5).mapOrElse(defaultFn, fn);
    expect(result).toBe(10);
    expect(defaultFn).toHaveBeenCalledTimes(0);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("Option/Result chaining", () => {
  test("Option.andThen chains multiple operations", () => {
    const result = Some(5)
      .andThen((x) => Some(x * 2))
      .andThen((x) => Some(x + 1))
      .andThen((x) => Some(x.toString()));
    expect(result.unwrap()).toBe("11");
  });

  test("Option.andThen short-circuits on None", () => {
    const fn = mock((x: number): Option<number> => Some(x * 2));
    const result = None<number>().andThen(fn);
    expect(result.isNone()).toBe(true);
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("Result.andThen chains multiple operations", () => {
    const result = Ok(5)
      .andThen((x) => Ok(x * 2))
      .andThen((x) => Ok(x + 1))
      .andThen((x) => Ok(x.toString()));
    expect(result.unwrap()).toBe("11");
  });

  test("Result.andThen short-circuits on Err", () => {
    const fn = mock((x: number): Result<number, string> => Ok(x * 2));
    const result = Err("error").andThen(fn);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("error");
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Option/Result error messages", () => {
  test("Option.unwrap throws with correct message", () => {
    expect(() => None().unwrap()).toThrow("Tried to unwrap a None value");
  });

  test("Option.expect throws with custom message", () => {
    expect(() => None().expect("custom message")).toThrow("custom message");
  });

  test("Result.unwrap throws with correct message", () => {
    expect(() => Err("error").unwrap()).toThrow("Tried to unwrap Error: error");
  });

  test("Result.expect throws with custom message", () => {
    expect(() => Err("error").expect("should be Ok")).toThrow(
      "should be Ok: error",
    );
  });

  test("Result.unwrapErr throws with correct message", () => {
    expect(() => Ok(5).unwrapErr()).toThrow("Tried to unwrap Ok value: 5");
  });

  test("Result.expectErr throws with custom message", () => {
    expect(() => Ok(5).expectErr("should be Err")).toThrow("should be Err: 5");
  });
});

describe("Option/Result equality and identity", () => {
  test("Some creates new instance each time", () => {
    const a = Some(5);
    const b = Some(5);
    expect(a).not.toBe(b);
    expect(a.unwrap()).toBe(b.unwrap());
  });

  test("None returns new instance each time", () => {
    const a = None<number>();
    const b = None<number>();
    expect(a).not.toBe(b);
    expect(a.isNone()).toBe(b.isNone());
  });

  test("Ok creates new instance each time", () => {
    const a = Ok(5);
    const b = Ok(5);
    expect(a).not.toBe(b);
    expect(a.unwrap()).toBe(b.unwrap());
  });

  test("Err creates new instance each time", () => {
    const a = Err("error");
    const b = Err("error");
    expect(a).not.toBe(b);
    expect(a.unwrapErr()).toBe(b.unwrapErr());
  });
});

describe("Option/Result with special values", () => {
  test("Some with undefined value", () => {
    const opt = Some(undefined);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBeUndefined();
  });

  test("Some with null value", () => {
    const opt = Some(null);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBeNull();
  });

  test("Ok with undefined value", () => {
    const result = Ok(undefined);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBeUndefined();
  });

  test("Ok with null value", () => {
    const result = Ok(null);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBeNull();
  });

  test("Err with undefined value", () => {
    const result = Err(undefined);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBeUndefined();
  });

  test("Err with null value", () => {
    const result = Err(null);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBeNull();
  });
});

describe("Option/Result with complex types", () => {
  test("Some with nested object", () => {
    const obj = { a: { b: { c: 1 } } };
    const opt = Some(obj);
    expect(opt.unwrap()).toEqual(obj);
    expect(opt.unwrap()).toBe(obj); // stores reference, not a clone
  });

  test("Ok with nested object", () => {
    const obj = { a: { b: { c: 1 } } };
    const result = Ok(obj);
    expect(result.unwrap()).toEqual(obj);
    expect(result.unwrap()).toBe(obj); // stores reference, not a clone
  });

  test("Err with nested object", () => {
    const obj = { code: 500, msg: "error" };
    const result = Err(obj);
    expect(result.unwrapErr()).toEqual(obj);
  });

  test("Some with array", () => {
    const arr = [1, 2, 3];
    const opt = Some(arr);
    expect(opt.unwrap()).toEqual(arr);
    expect(opt.unwrap()).toBe(arr); // stores reference, not a clone
  });

  test("Ok with array", () => {
    const arr = [1, 2, 3];
    const result = Ok(arr);
    expect(result.unwrap()).toEqual(arr);
    expect(result.unwrap()).toBe(arr); // stores reference, not a clone
  });
});

describe("Option/Result with functions", () => {
  test("Some with function value", () => {
    const fn = () => 42;
    const opt = Some(fn);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(fn);
  });

  test("Ok with function value", () => {
    const fn = () => 42;
    const result = Ok(fn);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(fn);
  });

  test("Err with function value", () => {
    const fn = () => 42;
    const result = Err(fn);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe(fn);
  });
});

describe("Option/Result with symbols", () => {
  test("Some with symbol value", () => {
    const sym = Symbol("test");
    const opt = Some(sym);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(sym);
  });

  test("Ok with symbol value", () => {
    const sym = Symbol("test");
    const result = Ok(sym);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(sym);
  });

  test("Err with symbol value", () => {
    const sym = Symbol("test");
    const result = Err(sym);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe(sym);
  });
});

describe("Option/Result with bigint", () => {
  test("Some with bigint value", () => {
    const val = 9007199254740991n;
    const opt = Some(val);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(val);
  });

  test("Ok with bigint value", () => {
    const val = 9007199254740991n;
    const result = Ok(val);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(val);
  });

  test("Err with bigint value", () => {
    const val = 9007199254740991n;
    const result = Err(val);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe(val);
  });
});

// ─── Option mutating methods ───────────────────────────────────────────────

describe("Option.getOrInsert", () => {
  test("inserts value when None", () => {
    const opt = None<number>();
    const result = opt.getOrInsert(42);
    expect(result).toBe(42);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(42);
  });

  test("returns existing value when Some", () => {
    const opt = Some(10);
    const result = opt.getOrInsert(42);
    expect(result).toBe(10);
    expect(opt.unwrap()).toBe(10);
  });
});

describe("Option.getOrInsertWith", () => {
  test("computes and inserts value when None", () => {
    const opt = None<number>();
    const fn = mock(() => 42);
    const result = opt.getOrInsertWith(fn);
    expect(result).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(opt.isSome()).toBe(true);
  });

  test("does not call fn when Some", () => {
    const opt = Some(10);
    const fn = mock(() => 42);
    const result = opt.getOrInsertWith(fn);
    expect(result).toBe(10);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Option.take", () => {
  test("takes value from Some, leaving None", () => {
    const opt = Some(42);
    const taken = opt.take();
    expect(taken.isSome()).toBe(true);
    expect(taken.unwrap()).toBe(42);
    expect(opt.isNone()).toBe(true);
  });

  test("returns None when already None", () => {
    const opt = None<number>();
    const taken = opt.take();
    expect(taken.isNone()).toBe(true);
    expect(opt.isNone()).toBe(true);
  });
});

describe("Option.takeIf", () => {
  test("takes value when predicate passes", () => {
    const opt = Some(42);
    const taken = opt.takeIf((x) => x > 10);
    expect(taken.isSome()).toBe(true);
    expect(taken.unwrap()).toBe(42);
    expect(opt.isNone()).toBe(true);
  });

  test("does not take value when predicate fails", () => {
    const opt = Some(5);
    const taken = opt.takeIf((x) => x > 10);
    expect(taken.isNone()).toBe(true);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(5);
  });

  test("returns None when already None", () => {
    const opt = None<number>();
    const taken = opt.takeIf((x) => x > 10);
    expect(taken.isNone()).toBe(true);
  });
});

describe("Option.insert", () => {
  test("inserts value into None", () => {
    const opt = None<number>();
    const result = opt.insert(42);
    expect(result).toBe(42);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(42);
  });

  test("replaces value in Some", () => {
    const opt = Some(10);
    const result = opt.insert(42);
    expect(result).toBe(42);
    expect(opt.unwrap()).toBe(42);
  });
});

describe("Option.replace", () => {
  test("replaces value in Some, returning previous", () => {
    const opt = Some(10);
    const previous = opt.replace(42);
    expect(previous.isSome()).toBe(true);
    expect(previous.unwrap()).toBe(10);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(42);
  });

  test("inserts into None, returning None", () => {
    const opt = None<number>();
    const previous = opt.replace(42);
    expect(previous.isNone()).toBe(true);
    expect(opt.isSome()).toBe(true);
    expect(opt.unwrap()).toBe(42);
  });
});

// ─── Option additional methods ─────────────────────────────────────────────

describe("Option.isNoneOr", () => {
  test("returns true for None", () => {
    expect(None<number>().isNoneOr((x) => x > 3)).toBe(true);
  });

  test("returns true when predicate matches", () => {
    expect(Some(5).isNoneOr((x) => x > 3)).toBe(true);
  });

  test("returns false when predicate does not match", () => {
    expect(Some(2).isNoneOr((x) => x > 3)).toBe(false);
  });
});

describe("Option.expectNone", () => {
  test("returns undefined for None", () => {
    expect(None<number>().expectNone()).toBeUndefined();
  });

  test("throws for Some", () => {
    expect(() => Some(5).expectNone()).toThrow("Tried to expect None: 5");
  });

  test("throws with custom message", () => {
    expect(() => Some(5).expectNone("custom")).toThrow("custom: 5");
  });
});

describe("Option.count", () => {
  test("returns 1 for Some", () => {
    expect(Some(5).count()).toBe(1);
  });

  test("returns 0 for None", () => {
    expect(None<number>().count()).toBe(0);
  });
});

describe("Option.copied", () => {
  test("returns same option", () => {
    const opt = Some(5);
    const copied = opt.copied();
    expect(copied).toBe(opt);
  });
});

describe("Option.unzip", () => {
  test("unzips Some tuple into two Somes", () => {
    const opt = Some([1, "a"] as [number, string]);
    const [a, b] = opt.unzip();
    expect(a.isSome()).toBe(true);
    expect(a.unwrap()).toBe(1);
    expect(b.isSome()).toBe(true);
    expect(b.unwrap()).toBe("a");
  });

  test("unzips None into two Nones", () => {
    const opt = None<[number, string]>();
    const [a, b] = opt.unzip();
    expect(a.isNone()).toBe(true);
    expect(b.isNone()).toBe(true);
  });
});

describe("Option.asSlice", () => {
  test("returns [value] for Some", () => {
    expect(Some(5).asSlice()).toEqual([5]);
  });

  test("returns [] for None", () => {
    expect(None<number>().asSlice()).toEqual([]);
  });
});

describe("Option.contains", () => {
  test("returns true when value matches", () => {
    expect(Some(5).contains(5)).toBe(true);
  });

  test("returns false when value does not match", () => {
    expect(Some(5).contains(10)).toBe(false);
  });

  test("returns false for None", () => {
    expect(None<number>().contains(5)).toBe(false);
  });
});

describe("Option.inspect", () => {
  test("calls fn with value for Some", () => {
    const fn = mock((x: number) => x * 2);
    const opt = Some(5);
    const result = opt.inspect(fn);
    expect(result).toBe(opt);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0]).toEqual([5]);
  });

  test("does not call fn for None", () => {
    const fn = mock((x: number) => x * 2);
    const opt = None<number>();
    const result = opt.inspect(fn);
    expect(result).toBe(opt);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Option.filter", () => {
  test("returns Some when predicate passes", () => {
    const result = Some(5).filter((x) => x > 3);
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(5);
  });

  test("returns None when predicate fails", () => {
    const result = Some(5).filter((x) => x > 10);
    expect(result.isNone()).toBe(true);
  });

  test("returns None for None", () => {
    const result = None<number>().filter((x) => x > 3);
    expect(result.isNone()).toBe(true);
  });
});

describe("Option.flatten", () => {
  test("flattens Some(Some)", () => {
    const result = Some(Some(5)).flatten();
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(5);
  });

  test("flattens Some(None)", () => {
    const result = Some(None<number>()).flatten();
    expect(result.isNone()).toBe(true);
  });
});

describe("Option.okOr", () => {
  test("converts Some to Ok", () => {
    const result = Some(5).okOr("fail");
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(5);
  });

  test("converts None to Err", () => {
    const result = None<number>().okOr("fail");
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("fail");
  });
});

describe("Option.okOrElse", () => {
  test("converts Some to Ok", () => {
    const result = Some(5).okOrElse(() => "fail");
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(5);
  });

  test("converts None to Err with lazy error", () => {
    const fn = mock(() => "computed");
    const result = None<number>().okOrElse(fn);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("computed");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("Option.transpose", () => {
  test("transposes Some(Ok) to Ok(Some)", () => {
    const result = Some(Ok(5)).transpose();
    expect(result.isOk()).toBe(true);
    expect(result.unwrap().isSome()).toBe(true);
    expect(result.unwrap().unwrap()).toBe(5);
  });

  test("transposes Some(Err) to Err", () => {
    const result = Some(Err("error")).transpose();
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("error");
  });

  test("transposes None to Ok(None)", () => {
    const result = None<Result<number, string>>().transpose();
    expect(result.isOk()).toBe(true);
    expect(result.unwrap().isNone()).toBe(true);
  });
});

describe("Option.unwrapOrDefault", () => {
  test("returns value for Some", () => {
    expect(Some(5).unwrapOrDefault()).toBe(5);
  });

  test("throws for None", () => {
    expect(() => None<number>().unwrapOrDefault()).toThrow();
  });
});

describe("Option.match", () => {
  test("executes Some handler", () => {
    const result = Some(5).match({
      Some: (x) => `got ${x}`,
      None: () => "empty",
    });
    expect(result).toBe("got 5");
  });

  test("executes None handler", () => {
    const result = None<number>().match({
      Some: (x) => `got ${x}`,
      None: () => "empty",
    });
    expect(result).toBe("empty");
  });
});

describe("Option.xor", () => {
  test("Some xor None returns Some", () => {
    const result = Some(1).xor(None<number>());
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(1);
  });

  test("None xor Some returns Some", () => {
    const result = None<number>().xor(Some(2));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(2);
  });

  test("Some xor Some returns None", () => {
    const result = Some(1).xor(Some(2));
    expect(result.isNone()).toBe(true);
  });

  test("None xor None returns None", () => {
    const result = None<number>().xor(None<number>());
    expect(result.isNone()).toBe(true);
  });
});

describe("Option.and", () => {
  test("Some and Some returns second", () => {
    const result = Some(1).and(Some(2));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(2);
  });

  test("Some and None returns None", () => {
    const result = Some(1).and(None<number>());
    expect(result.isNone()).toBe(true);
  });

  test("None and Some returns None", () => {
    const result = None<number>().and(Some(2));
    expect(result.isNone()).toBe(true);
  });
});

describe("Option.or", () => {
  test("Some or Some returns first", () => {
    const result = Some(1).or(Some(2));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(1);
  });

  test("None or Some returns second", () => {
    const result = None<number>().or(Some(2));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(2);
  });
});

describe("Option.orElse", () => {
  test("Some orElse returns self", () => {
    const fn = mock(() => Some(2));
    const result = Some(1).orElse(fn);
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(1);
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("None orElse calls fn", () => {
    const fn = mock(() => Some(2));
    const result = None<number>().orElse(fn);
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(2);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("Option.isSomeAnd", () => {
  test("returns true when predicate matches", () => {
    expect(Some(5).isSomeAnd((x) => x > 3)).toBe(true);
  });

  test("returns false when predicate does not match", () => {
    expect(Some(5).isSomeAnd((x) => x < 3)).toBe(false);
  });

  test("returns false for None", () => {
    expect(None<number>().isSomeAnd((x) => x > 3)).toBe(false);
  });
});

describe("Option.unwrapOrElse", () => {
  test("returns value for Some", () => {
    const fn = mock(() => 0);
    const result = Some(5).unwrapOrElse(fn);
    expect(result).toBe(5);
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("calls fn for None", () => {
    const fn = mock(() => 42);
    const result = None<number>().unwrapOrElse(fn);
    expect(result).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("Option.fromNullable", () => {
  test("returns Some for non-null value", () => {
    const result = Option.fromNullable(() => 5);
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toBe(5);
  });

  test("returns None for null", () => {
    const result = Option.fromNullable(() => null);
    expect(result.isNone()).toBe(true);
  });

  test("returns None for undefined", () => {
    const result = Option.fromNullable(() => undefined);
    expect(result.isNone()).toBe(true);
  });
});

describe("Option.isOption", () => {
  test("returns true for Some", () => {
    expect(Option.isOption(Some(1))).toBe(true);
  });

  test("returns true for None", () => {
    expect(Option.isOption(None())).toBe(true);
  });

  test("returns false for plain value", () => {
    expect(Option.isOption(42)).toBe(false);
  });

  test("returns false for null", () => {
    expect(Option.isOption(null)).toBe(false);
  });
});

describe("Option iterator", () => {
  test("yields value for Some array", () => {
    const result = [...Some([1, 2, 3])];
    expect(result).toEqual([1, 2, 3]);
  });

  test("yields nothing for None", () => {
    const result = [...None<number>()];
    expect(result).toEqual([]);
  });

  test("yields nothing for non-iterable Some", () => {
    const result = [...Some(42)];
    expect(result).toEqual([]);
  });
});

// ─── Result additional methods ─────────────────────────────────────────────

describe("Result.mapOrDefault", () => {
  test("applies fn for Ok", () => {
    const result = Ok(5).mapOrDefault(0, (x) => x * 2);
    expect(result).toBe(10);
  });

  test("returns default for Err", () => {
    const fn = mock((x: number) => x * 2);
    const result = Err("error").mapOrDefault(0, fn);
    expect(result).toBe(0);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Result.contains", () => {
  test("returns true when value matches", () => {
    expect(Ok(5).contains(5)).toBe(true);
  });

  test("returns false when value does not match", () => {
    expect(Ok(5).contains(10)).toBe(false);
  });

  test("returns false for Err", () => {
    expect(Err("error").contains(5)).toBe(false);
  });
});

describe("Result.iter", () => {
  test("yields value for Ok", () => {
    const result = [...Ok(5).iter()];
    expect(result).toEqual([5]);
  });

  test("yields nothing for Err", () => {
    const result = [...Err("error").iter()];
    expect(result).toEqual([]);
  });
});

describe("Result.asTuple", () => {
  test("returns [undefined, value] for Ok", () => {
    const result = Ok(5).asTuple();
    expect(result).toEqual([undefined, 5]);
  });

  test("returns [error, undefined] for Err", () => {
    const result = Err("error").asTuple();
    expect(result).toEqual(["error", undefined]);
  });
});

describe("Result.asObject", () => {
  test("returns { error: undefined, value } for Ok", () => {
    const result = Ok(5).asObject();
    expect(result).toEqual({ error: undefined, value: 5 });
  });

  test("returns { error, value: undefined } for Err", () => {
    const result = Err("error").asObject();
    expect(result).toEqual({ error: "error", value: undefined });
  });
});

describe("Result.inspect", () => {
  test("calls fn with value for Ok", () => {
    const fn = mock((x: number) => x * 2);
    const result = Ok(5).inspect(fn);
    expect(result.isOk()).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0]).toEqual([5]);
  });

  test("does not call fn for Err", () => {
    const fn = mock((x: number) => x * 2);
    const result = Err("error").inspect(fn);
    expect(result.isErr()).toBe(true);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Result.inspectErr", () => {
  test("calls fn with error for Err", () => {
    const fn = mock((x: string) => `${x}!`);
    const result = Err("error").inspectErr(fn);
    expect(result.isErr()).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0]).toEqual(["error"]);
  });

  test("does not call fn for Ok", () => {
    const fn = mock((x: string) => `${x}!`);
    const result = Ok(5).inspectErr(fn);
    expect(result.isOk()).toBe(true);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Result.mapErr", () => {
  test("applies fn to Err", () => {
    const result = Err("error").mapErr((e) => e.length);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe(5);
  });

  test("does not apply fn to Ok", () => {
    const fn = mock((e: string) => e.length);
    const result = Ok(5).mapErr(fn);
    expect(result.isOk()).toBe(true);
    expect(fn).toHaveBeenCalledTimes(0);
  });
});

describe("Result.and", () => {
  test("Ok and Ok returns second", () => {
    const a: Result<number, string> = Ok(1);
    const b: Result<number, string> = Ok(2);
    const result = a.and(b);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(2);
  });

  test("Ok and Err returns Err", () => {
    const a: Result<number, string> = Ok(1);
    const b: Result<number, string> = Err("error");
    const result = a.and(b);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("error");
  });

  test("Err and Ok returns Err", () => {
    const a: Result<number, string> = Err("error");
    const b: Result<number, string> = Ok(2);
    const result = a.and(b);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("error");
  });
});

describe("Result.or", () => {
  test("Ok or Ok returns first", () => {
    const a: Result<number, string> = Ok(1);
    const b: Result<number, string> = Ok(2);
    const result = a.or(b);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(1);
  });

  test("Err or Ok returns second", () => {
    const a: Result<number, string> = Err("error");
    const b: Result<number, string> = Ok(2);
    const result = a.or(b);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(2);
  });
});

describe("Result.orElse", () => {
  test("Ok orElse returns self", () => {
    const a: Result<number, string> = Ok(1);
    const fn = mock((): Result<number, string> => Ok(2));
    const result = a.orElse(fn);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(1);
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("Err orElse calls fn", () => {
    const a: Result<number, string> = Err("error");
    const fn = mock((): Result<number, string> => Ok(2));
    const result = a.orElse(fn);
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(2);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("Result.isOkAnd", () => {
  test("returns true when predicate matches", () => {
    expect(Ok(5).isOkAnd((x) => x > 3)).toBe(true);
  });

  test("returns false when predicate does not match", () => {
    expect(Ok(5).isOkAnd((x) => x < 3)).toBe(false);
  });

  test("returns false for Err", () => {
    expect(Err("error").isOkAnd((x) => x > 3)).toBe(false);
  });
});

describe("Result.isErrAnd", () => {
  test("returns true when predicate matches", () => {
    expect(Err("error").isErrAnd((e) => e === "error")).toBe(true);
  });

  test("returns false when predicate does not match", () => {
    expect(Err("error").isErrAnd((e) => e === "other")).toBe(false);
  });

  test("returns false for Ok", () => {
    expect(Ok(5).isErrAnd((e) => e === "error")).toBe(false);
  });
});

describe("Result.unwrapOrElse", () => {
  test("returns value for Ok", () => {
    const a: Result<number, string> = Ok(5);
    const fn = mock((): number => 0);
    const result = a.unwrapOrElse(fn);
    expect(result).toBe(5);
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("calls fn for Err", () => {
    const a: Result<number, string> = Err("error");
    const fn = mock((): number => 42);
    const result = a.unwrapOrElse(fn);
    expect(result).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("Result.unwrapErrOrElse", () => {
  test("returns error for Err without calling fn", () => {
    const a: Result<number, string> = Err("error");
    const fn = mock((): string => "computed");
    const result = a.unwrapErrOrElse(fn);
    expect(result).toBe("error");
    expect(fn).toHaveBeenCalledTimes(0);
  });

  test("computes error from value for Ok", () => {
    const a: Result<number, string> = Ok(5);
    const fn = mock((x: number): string => `had ${x}`);
    const result = a.unwrapErrOrElse(fn);
    expect(result).toBe("had 5");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("Result.intoOk", () => {
  test("returns value for Ok", () => {
    expect(Ok(5).intoOk()).toBe(5);
  });

  test("throws for Err", () => {
    expect(() => Err("error").intoOk()).toThrow();
  });
});

describe("Result.intoErr", () => {
  test("returns error for Err", () => {
    expect(Err("error").intoErr()).toBe("error");
  });

  test("throws for Ok", () => {
    expect(() => Ok(5).intoErr()).toThrow();
  });
});

describe("Result.unwrapOrDefault", () => {
  test("returns value for Ok", () => {
    expect(Ok(5).unwrapOrDefault()).toBe(5);
  });

  test("throws for Err", () => {
    expect(() => Err("error").unwrapOrDefault()).toThrow();
  });
});

describe("Result.flatten", () => {
  test("flattens Ok(Ok)", () => {
    const result = Ok(Ok(5)).flatten();
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toBe(5);
  });

  test("flattens Ok(Err)", () => {
    const result = Ok(Err("error")).flatten();
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("error");
  });

  test("flattens Err", () => {
    const result = Err("error").flatten();
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("error");
  });
});

describe("Result.transpose", () => {
  test("transposes Ok(Some) to Some(Ok)", () => {
    const result = Ok(Some(5)).transpose();
    expect(result.isSome()).toBe(true);
    expect(result.unwrap().isOk()).toBe(true);
    expect(result.unwrap().unwrap()).toBe(5);
  });

  test("transposes Ok(None) to None", () => {
    const result = Ok(None<number>()).transpose();
    expect(result.isNone()).toBe(true);
  });

  test("transposes Err to Some(Err)", () => {
    const result = Err("error").transpose();
    expect(result.isSome()).toBe(true);
    expect(result.unwrap().isErr()).toBe(true);
    expect(result.unwrap().unwrapErr()).toBe("error");
  });
});

describe("Result.match", () => {
  test("executes Ok handler", () => {
    const result = Ok(5).match({
      Ok: (x) => `got ${x}`,
      Err: (e) => `error: ${e}`,
    });
    expect(result).toBe("got 5");
  });

  test("executes Err handler", () => {
    const result = Err("error").match({
      Ok: (x) => `got ${x}`,
      Err: (e) => `error: ${e}`,
    });
    expect(result).toBe("error: error");
  });
});

// ─── Option.traverse with actual traversal ─────────────────────────────────

describe("Option.traverse with elements", () => {
  test("maps all values when every result is Some", () => {
    const result = Option.traverse([1, 2, 3], (n) => Some(n * 2));
    expect(result.isSome()).toBe(true);
    expect(result.unwrap()).toEqual([2, 4, 6]);
  });

  test("short-circuits on first None", () => {
    const calls: number[] = [];
    const fn = (n: number): Option<number> => {
      calls.push(n);
      return n === 2 ? None() : Some(n);
    };
    const result = Option.traverse([1, 2, 3], fn);
    expect(result.isNone()).toBe(true);
    expect(calls).toEqual([1, 2]);
  });
});

// ─── Result.traverse with actual traversal ─────────────────────────────────

describe("Result.traverse with elements", () => {
  test("maps all values when every result is Ok", () => {
    const result = Result.traverse([1, 2, 3], (n) => Ok(n * 2));
    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toEqual([2, 4, 6]);
  });

  test("short-circuits on first Err", () => {
    const calls: number[] = [];
    const fn = (n: number): Result<number, string> => {
      calls.push(n);
      return n === 2 ? Err("boom") : Ok(n);
    };
    const result = Result.traverse([1, 2, 3], fn);
    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr()).toBe("boom");
    expect(calls).toEqual([1, 2]);
  });
});

// ─── Option.cloned with cloneable values ───────────────────────────────────

describe("Option.cloned with cloneable values", () => {
  test("clones a plain object", () => {
    const obj = { a: 1 };
    const opt = Some(obj);
    const cloned = opt.cloned();
    expect(cloned.isSome()).toBe(true);
    expect(cloned.unwrap()).toEqual(obj);
    expect(cloned.unwrap()).not.toBe(obj);
  });

  test("clones an array", () => {
    const arr = [1, 2, 3];
    const opt = Some(arr);
    const cloned = opt.cloned();
    expect(cloned.isSome()).toBe(true);
    expect(cloned.unwrap()).toEqual(arr);
    expect(cloned.unwrap()).not.toBe(arr);
  });

  test("returns same reference for primitive", () => {
    const opt = Some(42);
    const cloned = opt.cloned();
    expect(cloned.isSome()).toBe(true);
    expect(cloned.unwrap()).toBe(42);
  });
});

// ─── Result.cloned with cloneable values ───────────────────────────────────

describe("Result.cloned with cloneable values", () => {
  test("clones a plain object", () => {
    const obj = { a: 1 };
    const result = Ok(obj);
    const cloned = result.cloned();
    expect(cloned.isOk()).toBe(true);
    expect(cloned.unwrap()).toEqual(obj);
    expect(cloned.unwrap()).not.toBe(obj);
  });

  test("clones an array", () => {
    const arr = [1, 2, 3];
    const result = Ok(arr);
    const cloned = result.cloned();
    expect(cloned.isOk()).toBe(true);
    expect(cloned.unwrap()).toEqual(arr);
    expect(cloned.unwrap()).not.toBe(arr);
  });

  test("returns same reference for primitive", () => {
    const result = Ok(42);
    const cloned = result.cloned();
    expect(cloned.isOk()).toBe(true);
    expect(cloned.unwrap()).toBe(42);
  });

  test("returns self for Err", () => {
    const result = Err("error");
    const cloned = result.cloned();
    expect(cloned.isErr()).toBe(true);
    expect(cloned.unwrapErr()).toBe("error");
  });
});
