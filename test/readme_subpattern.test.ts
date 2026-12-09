/**
 * Executes what `README.md` claims about sub-patterns and checks the output
 * against the comments in the document.
 *
 * Why this file is not a string-grep of the README: a grep proves the text is
 * present, not that it is TRUE. Commit `5a2dc53` on this repo exists because
 * three published examples produced different output than they claimed — a
 * grep would have passed all three. So each case below:
 *
 *   1. asserts the documented sentence is still in the README (the doc has not
 *      drifted away from the claim being tested), and
 *   2. EXECUTES the same code and asserts the exact output the README's own
 *      inline comments declare.
 *
 * The two halves are pinned to each other by `expect(readme).toContain(...)` on
 * the literal output string, so a behaviour change that the README never
 * mentioned fails here, and a README edit that changes a declared output fails
 * here too.
 *
 * @module
 */
import { describe, expect, test } from "bun:test";
import readme from "../README.md" with { type: "text" };
import { match, matches } from "../src/match/index.ts";
import { None, Option, Some } from "../src/option/index.ts";
import { Err, Ok, Result } from "../src/result/index.ts";

describe("README — Discriminated unions: one case per variant", () => {
  test("the documented section exists", () => {
    expect(readme).toContain("## Discriminated unions: one case per variant");
  });

  describe("the errLabel example", () => {
    type AppError =
      | { kind: "not_found"; id: string }
      | {
          kind: "io";
          code: number;
        };

    // README lines: errLabel(Ok(1)); // "ok: 1"
    //               errLabel(Err({ kind: "not_found", id: "u7" })); // "missing u7"
    //               errLabel(Err({ kind: "io", code: 13 })); // "io 13"
    const errLabel = (r: Result<number, AppError>): string =>
      match(r)
        .with(Result.ok, (v) => `ok: ${v}`)
        .with(Result.err({ kind: "not_found" }), (e) => `missing ${e.id}`)
        .with(Result.err({ kind: "io" }), (e) => `io ${e.code}`)
        .exhaustive();

    test("produces exactly the declared output", () => {
      expect(errLabel(Ok(1))).toBe("ok: 1");
      expect(errLabel(Err({ kind: "not_found", id: "u7" }))).toBe("missing u7");
      expect(errLabel(Err({ kind: "io", code: 13 }))).toBe("io 13");
    });

    test("the README still declares those three outputs", () => {
      expect(readme).toContain('errLabel(Ok(1)); // "ok: 1"');
      expect(readme).toContain(
        'errLabel(Err({ kind: "not_found", id: "u7" })); // "missing u7"',
      );
      expect(readme).toContain(
        'errLabel(Err({ kind: "io", code: 13 })); // "io 13"',
      );
    });
  });

  describe("the okLabel example", () => {
    type Payload = { status: "ready"; data: string } | { status: "pending" };

    // README lines: okLabel(Ok({ status: "ready", data: "payload" })); // "ready: payload"
    //               okLabel(Ok({ status: "pending" })); // "pending"
    //               okLabel(Err("boom")); // "failed: boom"
    const okLabel = (r: Result<Payload, string>): string =>
      match(r)
        .with(Result.ok({ status: "ready" }), (p) => `ready: ${p.data}`)
        .with(Result.ok({ status: "pending" }), () => "pending")
        .with(Result.err, (e) => `failed: ${e}`)
        .exhaustive();

    test("produces exactly the declared output", () => {
      expect(okLabel(Ok({ status: "ready", data: "payload" }))).toBe(
        "ready: payload",
      );
      expect(okLabel(Ok({ status: "pending" }))).toBe("pending");
      expect(okLabel(Err("boom"))).toBe("failed: boom");
    });

    test("the README still declares those three outputs", () => {
      expect(readme).toContain(
        'okLabel(Ok({ status: "ready", data: "payload" })); // "ready: payload"',
      );
      expect(readme).toContain(
        'okLabel(Ok({ status: "pending" })); // "pending"',
      );
      expect(readme).toContain('okLabel(Err("boom")); // "failed: boom"');
    });
  });

  describe("the optLabel example", () => {
    type Payload = { status: "ready"; data: string } | { status: "pending" };

    // README lines: optLabel(Some({ status: "ready", data: "payload" })); // "ready: payload"
    //               optLabel(Some({ status: "pending" })); // "pending"
    //               optLabel(None<Payload>()); // "none"
    const optLabel = (o: Option<Payload>): string =>
      match(o)
        .with(Option.some({ status: "ready" }), (p) => `ready: ${p.data}`)
        .with(Option.some({ status: "pending" }), () => "pending")
        .with(Option.none, () => "none")
        .exhaustive();

    test("produces exactly the declared output", () => {
      expect(optLabel(Some({ status: "ready", data: "payload" }))).toBe(
        "ready: payload",
      );
      expect(optLabel(Some({ status: "pending" }))).toBe("pending");
      expect(optLabel(None<Payload>())).toBe("none");
    });

    test("the README still declares those three outputs", () => {
      expect(readme).toContain(
        'optLabel(Some({ status: "ready", data: "payload" })); // "ready: payload"',
      );
      expect(readme).toContain(
        'optLabel(Some({ status: "pending" })); // "pending"',
      );
      expect(readme).toContain('optLabel(None<Payload>()); // "none"');
    });
  });

  describe("rule 1 — bare means every case", () => {
    test("the bare markers match every case of their own container", () => {
      // biome-ignore lint/correctness/noUnusedVariables: both aliases mirror the README snippet being executed, which declares them up front.
      type AppError =
        | { kind: "not_found"; id: string }
        | {
            kind: "io";
            code: number;
          };
      // biome-ignore lint/correctness/noUnusedVariables: see above — mirrors the README snippet.
      type Payload = { status: "ready"; data: string } | { status: "pending" };

      expect(matches(Ok(1), Result.ok)).toBe(true);
      expect(matches(Err({ kind: "io", code: 1 }), Result.err)).toBe(true);
      expect(matches(Err({ kind: "not_found", id: "z" }), Result.err)).toBe(
        true,
      );
      expect(matches(Some({ status: "ready", data: "d" }), Option.some)).toBe(
        true,
      );
      expect(matches(Some({ status: "pending" }), Option.some)).toBe(true);
      expect(matches(None(), Option.none)).toBe(true);

      // …and never the other container's.
      expect(matches(Err({ kind: "io", code: 1 }), Result.ok)).toBe(false);
      expect(matches(Ok(1), Result.err)).toBe(false);
      expect(matches(None(), Option.some)).toBe(false);
      expect(matches(Some({ status: "ready", data: "d" }), Option.none)).toBe(
        false,
      );
      // Keeps AppError / Payload referenced so the shapes stay honest.
      expect([{ kind: "io", code: 1 }, { status: "pending" }]).toHaveLength(2);
    });

    test("the README states the rule", () => {
      expect(readme).toContain("**Bare means every case.**");
    });
  });

  describe("rule 2 — the sub-pattern is required", () => {
    test("the README claims Result.err() is a compile error", () => {
      expect(readme).toContain("**The sub-pattern is required.**");
      expect(readme).toContain("`Result.err()` with no argument is a compile");
      expect(readme).toContain(
        'error, so a misspelled sub-pattern can never silently degrade into "matches\n  everything".',
      );
    });

    test("the guarantee is compile-time ONLY — at runtime a no-arg call IS the bare pattern", () => {
      // Measured, not assumed: the marker is `(next: unknown) => extractPattern(
      // key, test, next)`, and `sub === undefined` is precisely the bare form.
      // So `Result.err()` matches every Err at runtime, exactly like
      // `Result.err`, and so does `Result.err({})`.
      //
      // The README's promise therefore rests ENTIRELY on TS2554. That is why the
      // negatives are pinned in `test/types/err_no_argument.ts` and
      // `test/types/some_no_argument.ts` — they are the only thing standing
      // between a typo and a silent "matches everything".
      //
      // An earlier version of this file asserted `Result.err.length === 1`,
      // which reads like it guards the arity. It does not: the runtime arrow
      // has arity 1 whether or not the TYPE signature makes `sub` optional, so
      // that assertion would survive the exact regression it appeared to catch.
      // Replaced with the behaviour that is actually true.
      const callNoArg = <F extends (...args: never[]) => unknown>(
        f: F,
      ): unknown => (f as unknown as () => unknown)();

      const anyErr = Err({ kind: "io", code: 13 });
      const anySome = Some({ kind: "ready" });

      expect(matches(anyErr, Result.err)).toBe(true);
      expect(matches(anyErr, callNoArg(Result.err) as never)).toBe(true);
      expect(matches(anyErr, Result.err({}) as never)).toBe(true);

      expect(matches(anySome, Option.some)).toBe(true);
      expect(matches(anySome, callNoArg(Option.some) as never)).toBe(true);
      expect(matches(anySome, Option.some({}) as never)).toBe(true);

      // An EMPTY object still matches a real value: structural matching treats
      // `{}` as "constrain nothing", which is the second silent-degrade path.
      expect(matches(Err({ kind: "io", code: 13 }), Result.err({}))).toBe(true);
      expect(matches(Some({ kind: "ready", data: "d" }), Option.some({}))).toBe(
        true,
      );
    });

    test("a real sub-pattern is what constrains anything", () => {
      // The contrast that makes the previous test meaningful: with an actual
      // sub-pattern, both markers do constrain, and the empty subset does not.
      expect(
        matches(Err({ kind: "io", code: 13 }), Result.err({ kind: "io" })),
      ).toBe(true);
      expect(
        matches(Err({ kind: "io", code: 13 }), Result.err({ kind: "other" })),
      ).toBe(false);
      expect(
        matches(
          Some({ kind: "ready", data: "d" }),
          Option.some({ kind: "ready" }),
        ),
      ).toBe(true);
      expect(
        matches(
          Some({ kind: "ready", data: "d" }),
          Option.some({ kind: "pending" }),
        ),
      ).toBe(false);
    });
  });

  describe("rule 3 — structural matching over the listed subset", () => {
    type Detailed = { code: number; msg: string };

    // README: "Result.err({ code: 13 }) matches an error carrying `code: 13`
    // whether or not it has a discriminant".
    test("matches without a discriminant", () => {
      expect(
        matches(Err({ code: 13, msg: "x" }), Result.err({ code: 13 })),
      ).toBe(true);
      expect(
        matches(Err({ code: 14, msg: "x" }), Result.err({ code: 13 })),
      ).toBe(false);
    });

    test("a misspelled discriminant never matches", () => {
      // README: "a misspelled discriminant (`{ kynd: "io" }`) simply never
      // matches at runtime, and `.exhaustive()` will not compile until the real
      // variants are covered."
      const label = (r: Result<number, { kind: "io"; code: number }>): string =>
        match(r)
          .with(Result.err({ kynd: "io" }), () => "typo")
          .with(Result.err, (e) => `real ${e.kind}`)
          .with(Result.ok, (v) => `ok ${v}`)
          .otherwise(() => "unreachable");

      expect(label(Err({ kind: "io", code: 13 }))).toBe("real io");
    });

    test("the README states the rule", () => {
      // The bullets are hard-wrapped at 80 columns, so these assertions match
      // the wrapped text, not a reflowed version of it. A README re-wrap would
      // fail here — deliberately, since a silently edited doc claim should be
      // a decision and not a no-op.
      expect(readme).toContain(
        "**Matching is structural over the listed subset.**",
      );
      expect(readme).toContain(
        "`Result.err({ code: 13 })`\n  matches an error carrying `code: 13`",
      );
      expect(readme).toContain(
        'misspelled discriminant (`{ kynd: "io" }`) simply never matches at runtime,',
      );
    });

    test("the subset type it names still exists", () => {
      // Keeps `Detailed` referenced and documents that the subset form is the
      // reason `sub` cannot be bound to `Pattern<T>`.
      const r: Result<number, Detailed> = Err({ code: 13, msg: "x" });
      expect(matches(r, Result.err({ code: 13 }))).toBe(true);
    });
  });
});
