/**
 * Runtime coverage for the DX gaps closed in 2.4.0 — `Option.some(sub)` (G1),
 * sub-pattern matching semantics (G3) and the documented sub-pattern contract.
 *
 * The type-level half lives in `test/types/`; this file is the runtime half.
 *
 * Type-level notes worth knowing before reading the narrowing annotations:
 *
 *   - `.with(Option.some({ kind: "ready" }), (p) => ...)` narrows `p` to
 *     `Payload & { readonly kind: "ready" }`, so `p.data` is reachable and
 *     `p.since` is not. The annotations are written out rather than left to
 *     inference so that a silent widening to the whole union is a compile error
 *     here too.
 *   - A sub-pattern on a NON-union `T` gives no exhaustiveness relief (there is
 *     nothing to subtract), which is why those cases carry a bare `Option.some`
 *     or `.otherwise()`.
 *
 * @module
 */
import { describe, test } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { match, matches, P } from "../src/match/index.ts";
import { None, Option, Some } from "../src/option/index.ts";
import { Err, Ok, Result } from "../src/result/index.ts";

/** The payload used by the discriminated-union cases, discriminated on `kind`. */
type Payload =
  | { kind: "ready"; data: string }
  | { kind: "pending"; since: number };

describe("G1 — Option.some(sub): one case per variant", () => {
  test("narrows the handler to the sub-pattern's variant", () => {
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(
          Option.some({ kind: "ready" }),
          // `p: Payload & { readonly kind: "ready" }` — `p.since` would not
          // compile here, which is the point.
          (p) => `ready ${p.data}`,
        )
        .with(Option.some({ kind: "pending" }), (p) => `pending ${p.since}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some({ kind: "ready", data: "Ada" }))).toBe("ready Ada");
    expect(label(Some({ kind: "pending", since: 5 }))).toBe("pending 5");
    expect(label(None<Payload>())).toBe("none");
  });

  test("three real outputs, one per container state", () => {
    // The exact block published in the README, executed.
    const optLabel = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ kind: "ready" }), (p) => `ready: ${p.data}`)
        .with(Option.some({ kind: "pending" }), (p) => `pending: ${p.since}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(optLabel(Some({ kind: "ready", data: "payload" }))).toBe(
      "ready: payload",
    );
    expect(optLabel(Some({ kind: "pending", since: 5 }))).toBe("pending: 5");
    expect(optLabel(None<Payload>())).toBe("none");
  });

  test("a sub-pattern that does not match falls through to the next case", () => {
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ kind: "pending" }), (p) => `pending ${p.since}`)
        .with(Option.some, (p) => `other ${p.kind}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some({ kind: "pending", since: 7 }))).toBe("pending 7");
    expect(label(Some({ kind: "ready", data: "d" }))).toBe("other ready");
    expect(label(None<Payload>())).toBe("none");
  });

  test("the first matching case wins — order decides, not the discriminant", () => {
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ kind: "ready" }), (p) => `first ${p.data}`)
        // Same discriminant, no `data` requirement: this one would also match,
        // but the earlier case already claimed the value.
        .with(Option.some({ kind: "ready" }), (p) => `second ${p.data}`)
        .with(Option.some({ kind: "pending" }), (p) => `pending ${p.since}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some({ kind: "ready", data: "d" }))).toBe("first d");
  });

  test("bare Option.some still matches every Some", () => {
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ kind: "ready" }), (p) => `ready ${p.data}`)
        .with(Option.some, (p) => `other ${p.kind}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some({ kind: "ready", data: "d" }))).toBe("ready d");
    expect(label(Some({ kind: "pending", since: 1 }))).toBe("other pending");
    expect(label(None<Payload>())).toBe("none");
  });

  test("matches() honours Option.some(sub) on both sides", () => {
    expect(
      matches(
        Some({ kind: "ready", data: "p" }),
        Option.some({ kind: "ready" }),
      ),
    ).toBe(true);
    expect(
      matches(
        Some({ kind: "pending", since: 1 }),
        Option.some({ kind: "ready" }),
      ),
    ).toBe(false);
    expect(matches(None(), Option.some({ kind: "ready" }))).toBe(false);
    expect(matches(Ok(1), Option.some({ kind: "ready" }))).toBe(false);
    expect(matches(Some({ kind: "ready", data: "p" }), Option.some)).toBe(true);
    expect(matches(None(), Option.some)).toBe(false);
  });

  test("a P.* guard works inside the sub-pattern", () => {
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(
          Option.some({ kind: "ready", data: P.string }),
          (p) => `string ${p.data}`,
        )
        .with(Option.some, (p) => `other ${p.kind}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some({ kind: "ready", data: "d" }))).toBe("string d");
    expect(label(Some({ kind: "pending", since: 1 }))).toBe("other pending");
  });

  test("properties NOT listed in the sub-pattern stay reachable", () => {
    // Structural matching over the listed subset: the sub-pattern constrains
    // `kind` only, and the handler still sees the whole member.
    type Deep = { kind: "a"; inner: { n: number } } | { kind: "b" };
    const label = (o: Option<Deep>): string =>
      match(o)
        .with(Option.some({ kind: "a" }), (p) => `a ${p.inner.n}`)
        .with(Option.some({ kind: "b" }), () => "b")
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some({ kind: "a", inner: { n: 3 } }))).toBe("a 3");
    expect(label(Some({ kind: "b" }))).toBe("b");
    expect(label(None())).toBe("none");
  });

  test("Option.some(sub) is symmetric with Result.ok(sub)/Result.err(sub)", () => {
    // Same sub-patterns, same order, both containers. The symmetry the
    // implementation claims is built "by construction" is asserted here so a
    // future refactor cannot break one side quietly.
    const onOption = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ kind: "ready" }), (p) => `ok ${p.data}`)
        .with(Option.some({ kind: "pending" }), (p) => `ok ${p.since}`)
        .with(Option.none, () => "none")
        .exhaustive();

    const onResult = (r: Result<Payload, string>): string =>
      match(r)
        .with(Result.ok({ kind: "ready" }), (p) => `ok ${p.data}`)
        .with(Result.ok({ kind: "pending" }), (p) => `ok ${p.since}`)
        .with(Result.err, (e) => `err ${e}`)
        .exhaustive();

    expect(onOption(Some({ kind: "ready", data: "x" }))).toBe("ok x");
    expect(onOption(Some({ kind: "pending", since: 2 }))).toBe("ok 2");
    expect(onOption(None<Payload>())).toBe("none");

    expect(onResult(Ok({ kind: "ready", data: "x" }))).toBe("ok x");
    expect(onResult(Ok({ kind: "pending", since: 2 }))).toBe("ok 2");
    expect(onResult(Err("boom"))).toBe("err boom");
  });

  test("a sub-pattern on a non-union T still narrows the handler at runtime", () => {
    // No exhaustiveness relief (nothing to subtract), so the match needs the
    // bare `Option.some` afterwards — but the runtime narrowing is real.
    const label = (o: Option<{ data: string }>): string =>
      match(o)
        .with(Option.some({ data: "x" }), (p) => `x ${p.data}`)
        .with(Option.some, (p) => `some ${p.data}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some({ data: "x" }))).toBe("x x");
    expect(label(Some({ data: "y" }))).toBe("some y");
    expect(label(None())).toBe("none");
  });

  test("a literal sub-pattern narrows too", () => {
    const label = (o: Option<string>): string =>
      match(o)
        .with(Option.some("hi"), (s) => `literal ${s}`)
        .with(Option.some, (s) => `other ${s}`)
        .with(Option.none, () => "none")
        .exhaustive();

    expect(label(Some("hi"))).toBe("literal hi");
    expect(label(Some("bye"))).toBe("other bye");
    expect(label(None())).toBe("none");
  });
});

describe("G3 — sub-pattern semantics", () => {
  test("matching is structural over the listed subset, not by discriminant", () => {
    // README rule 3: `Result.err({ code: 13 })` matches an error carrying
    // `code: 13` whether or not it has a discriminant at all.
    const label = (r: Result<number, { code: number; msg: string }>): string =>
      match(r)
        .with(Result.err({ code: 13 }), (e) => `io ${e.code}`)
        .with(Result.err, (e) => `other ${e.code}`)
        .with(Result.ok, (v) => `ok ${v}`)
        .exhaustive();

    expect(label(Err({ code: 13, msg: "x" }))).toBe("io 13");
    expect(label(Err({ code: 7, msg: "x" }))).toBe("other 7");
    expect(label(Ok(1))).toBe("ok 1");
  });

  test("the subset may list fewer properties than the value carries", () => {
    expect(matches(Err({ code: 13, extra: true }), Result.err({ code: 13 })))
      .toBe(true);
    expect(matches(Err({ code: 14 }), Result.err({ code: 13 }))).toBe(false);
  });

  test("a misspelled discriminant never matches at runtime", () => {
    // README rule 3, second half: a typo cannot silently match everything —
    // it matches NOTHING, and the next case takes over.
    const label = (r: Result<number, { kind: "io"; code: number }>): string =>
      match(r)
        .with(Result.err({ kynd: "io" }), () => "typo")
        .with(Result.err, (e) => `real ${e.kind}`)
        .with(Result.ok, (v) => `ok ${v}`)
        // `.otherwise()` and not `.exhaustive()`: the typo case removes no
        // variant, so the match is provably non-exhaustive — which is exactly
        // the property this test is about. `test/types/some_invented_variant.ts`
        // pins the compile-time half.
        .otherwise(() => "unreachable");

    expect(label(Err({ kind: "io", code: 13 }))).toBe("real io");
    expect(label(Ok(1))).toBe("ok 1");
  });

  test("the same misspelling on the Option side", () => {
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ kynd: "ready" }), () => "typo")
        .with(Option.some, (p) => `real ${p.kind}`)
        .with(Option.none, () => "none")
        .otherwise(() => "unreachable");

    expect(label(Some({ kind: "ready", data: "d" }))).toBe("real ready");
    expect(label(None<Payload>())).toBe("none");
  });

  test("a misspelled discriminant cannot satisfy exhaustiveness", () => {
    // The type-level half is `test/types/some_invented_variant.ts`; this is
    // the runtime proof that the case is genuinely dead rather than
    // accidentally covering everything: the real cases still do the work.
    const label = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ kynd: "ready" }), () => "typo")
        .with(Option.some({ kind: "ready" }), (p) => `ready ${p.data}`)
        .with(Option.some({ kind: "pending" }), (p) => `pending ${p.since}`)
        .with(Option.none, () => "none")
        // Same reason: the typo case covers nothing, so the match cannot be
        // exhaustive no matter what else is added.
        .otherwise(() => "unreachable");

    expect(label(Some({ kind: "ready", data: "d" }))).toBe("ready d");
    expect(label(Some({ kind: "pending", since: 1 }))).toBe("pending 1");
    expect(label(None<Payload>())).toBe("none");
  });

  test("a sub-pattern requires its argument on all three markers", () => {
    // README rule 2. The compile half is `test/types/some_no_argument.ts` and
    // the pre-existing `test/types/err_no_argument.ts`; what is asserted here
    // is that the BARE marker is the way to say "every case", for all three.
    const opt = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some, (p) => `some ${p.kind}`)
        .with(Option.none, () => "none")
        .exhaustive();
    const res = (r: Result<Payload, string>): string =>
      match(r)
        .with(Result.ok, (p) => `ok ${p.kind}`)
        .with(Result.err, (e) => `err ${e}`)
        .exhaustive();

    expect(opt(Some({ kind: "ready", data: "d" }))).toBe("some ready");
    expect(opt(None<Payload>())).toBe("none");
    expect(res(Ok({ kind: "ready", data: "d" }))).toBe("ok ready");
    expect(res(Err("boom"))).toBe("err boom");
  });

  test("a sub-pattern on the wrong container does not match", () => {
    expect(matches(Ok(1), Result.err({ code: 1 }))).toBe(false);
    expect(matches(Err({ code: 1 }), Result.ok({ code: 1 }))).toBe(false);
    expect(matches(Some({ code: 1 }), Option.none)).toBe(false);
  });
});
