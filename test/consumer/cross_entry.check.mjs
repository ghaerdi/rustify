/**
 * Cross-entry identity check — runs against the **built** artifact, under Node.
 *
 * `build:npm` emits each entry point separately (`esm/index.js`,
 * `esm/option/index.js`, …), and the esbuild bundling step inlines a private copy
 * of the classes into each one. So `Some` imported from the root is not the same
 * class object as `Some` imported from `./option`, and `instanceof` — which is
 * what the type guards used to ask — returns false across that seam. The type
 * system cannot see it: both entry `.d.ts` files route to the same declarations,
 * so `tsc` is green while `Option.isOption()` lies.
 *
 * Two assertions, per the spec (Argus):
 *
 *  1. the **four** match markers (`Result.ok`, `Result.err`, `Option.some`,
 *     `Option.none`) match a value built by the other entry. Fixing only the
 *     guards leaves these broken, because the markers route through them.
 *  2. the guards **reject** a spread copy (`{...Ok(1)}`) and a duck-typed
 *     `{isOk(){…}}`. Widening the guard to `typeof v.isOk === "function"`, or
 *     replacing the `Object.defineProperty` brand with a class field, makes the
 *     guard accept objects that have no payload — this is the assertion that
 *     reddens when someone "simplifies" it that way.
 *
 * Not discovered by `bun test`: it needs `npm/`, which only exists after
 * `bun run build`, and a clean clone must not fail the documented gate for a
 * missing artifact. Run it with `bun run test:artifact`.
 *
 * `RUSTIFY_ARTIFACT` overrides the artifact root (a directory containing `esm/`
 * and `script/`), so the same file can be pointed at a tarball or at another
 * checkout — that is how it is proven to fail on the pre-fix build.
 *
 * @module
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root =
  process.env.RUSTIFY_ARTIFACT ??
  fileURLToPath(new URL("../../npm/", import.meta.url));

if (
  !existsSync(join(root, "esm/index.js")) ||
  !existsSync(join(root, "script/index.js"))
) {
  throw new Error(
    `no built artifact at ${root} — run \`bun run build\` first ` +
      `(the check must not pass on a missing artifact)`,
  );
}

const require = createRequire(pathToFileURL(join(root, "package.json")));
const cjs = require(join(root, "script/index.js"));
const esm = await import(join(root, "esm/index.js"));

let checks = 0;
const failures = [];
const check = (label, fn) => {
  try {
    fn();
    checks++;
    console.log(`  ok  ${label}`);
  } catch (err) {
    failures.push({ label, err });
    console.log(`  FAIL  ${label} — ${err.message.split("\n")[0]}`);
  }
};

// ── sanity: the two entries really are separate module instances ────────────
// Without this, a future refactor that ships one shared module would make every
// assertion below pass for the wrong reason.
check("the two entries are distinct class objects", () => {
  assert.notEqual(cjs.Ok, esm.Ok);
  assert.notEqual(cjs.Some, esm.Some);
});

// ── 1. guards accept a value from the other entry ───────────────────────────
check("esm.Result.isResult(cjs.Ok(1))", () =>
  assert.equal(esm.Result.isResult(cjs.Ok(1)), true),
);
check("cjs.Result.isResult(esm.Err('e'))", () =>
  assert.equal(cjs.Result.isResult(esm.Err("e")), true),
);
check("esm.Option.isOption(cjs.Some(1))", () =>
  assert.equal(esm.Option.isOption(cjs.Some(1)), true),
);
check("cjs.Option.isOption(esm.None())", () =>
  assert.equal(cjs.Option.isOption(esm.None()), true),
);
check("esm.Result.isOk(cjs.Ok(1))", () =>
  assert.equal(esm.Result.isOk(cjs.Ok(1)), true),
);
check("cjs.Option.isNone(esm.None())", () =>
  assert.equal(cjs.Option.isNone(esm.None()), true),
);

// ── 2. the four match markers accept a value from the other entry ───────────
// `otherwise` instead of `exhaustive` so a miss is reported as "miss", not as a
// thrown diagnostic that could hide which case failed.
const both = [
  [
    "esm match + cjs value: Result.ok",
    esm,
    cjs,
    () => cjs.Ok(1),
    () => esm.Result.ok,
  ],
  [
    "esm match + cjs value: Result.err",
    esm,
    cjs,
    () => cjs.Err("e"),
    () => esm.Result.err,
  ],
  [
    "esm match + cjs value: Option.some",
    esm,
    cjs,
    () => cjs.Some(1),
    () => esm.Option.some,
  ],
  [
    "esm match + cjs value: Option.none",
    esm,
    cjs,
    () => cjs.None(),
    () => esm.Option.none,
  ],
  [
    "cjs match + esm value: Result.ok",
    cjs,
    esm,
    () => esm.Ok(1),
    () => cjs.Result.ok,
  ],
  [
    "cjs match + esm value: Result.err",
    cjs,
    esm,
    () => esm.Err("e"),
    () => cjs.Result.err,
  ],
  [
    "cjs match + esm value: Option.some",
    cjs,
    esm,
    () => esm.Some(1),
    () => cjs.Option.some,
  ],
  [
    "cjs match + esm value: Option.none",
    cjs,
    esm,
    () => esm.None(),
    () => cjs.Option.none,
  ],
];

for (const [label, marcher, _maker, makeValue, makePattern] of both) {
  check(label, () => {
    const outcome = marcher
      .match(makeValue())
      .with(makePattern(), () => "hit")
      .otherwise(() => "miss");
    assert.equal(outcome, "hit");
  });
}

// ── 3. the guards stay narrow: identity, not shape ─────────────────────────
// A spread copy carries every enumerable own property of the instance. If the
// brand were a class field it would be copied and the guard would accept an
// object with no payload; `Object.defineProperty` keeps it off the copy.
check("isResult rejects a spread copy of an Ok", () =>
  assert.equal(esm.Result.isResult({ ...cjs.Ok(1) }), false),
);
check("isResult rejects a spread copy of an Err", () =>
  assert.equal(cjs.Result.isResult({ ...esm.Err("e") }), false),
);
check("isOption rejects a spread copy of a Some", () =>
  assert.equal(esm.Option.isOption({ ...cjs.Some(1) }), false),
);
check("isOption rejects a spread copy of a None", () =>
  assert.equal(cjs.Option.isOption({ ...esm.None() }), false),
);
check("isResult rejects a duck-typed {isOk}", () =>
  assert.equal(esm.Result.isResult({ isOk: () => true }), false),
);
check("isOption rejects a duck-typed {isSome}", () =>
  assert.equal(cjs.Option.isOption({ isSome: () => true }), false),
);

// ── 4. the instances keep their own shape (no enumerable brand leakage) ─────
check("Ok(1) has no enumerable own keys", () =>
  assert.deepEqual(Object.keys(esm.Ok(1)), []),
);
check("Some(1) has no enumerable own keys", () =>
  assert.deepEqual(Object.keys(cjs.Some(1)), []),
);

// ── 5. every exported subpath resolves in both formats ────────────────────
// The manifest ships an `exports` map built from `package.json`, and the build
// derives its entry points from the same map, so this asserts the two agree in
// the thing that actually ships: a subpath advertised here must have both a
// module file and a declaration beside it, in both trees.
const distPkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
for (const [subpath, targets] of Object.entries(distPkg.exports)) {
  check(`export ${subpath} has module + declaration in both trees`, () => {
    for (const target of [targets.import, targets.require]) {
      const file = join(root, target);
      assert.ok(existsSync(file), `missing ${target}`);
      const declaration = file.replace(/\.js$/, ".d.ts");
      assert.ok(
        existsSync(declaration),
        `missing ${declaration.slice(root.length)}`,
      );
    }
  });
}

// ── 6. no shipped file points at a source file ───────────────────────────--
// `tsc` rewrites `.ts` specifiers to `.js` in the JavaScript it emits but not in
// the `.d.ts` files; the build rewrites those itself. A `.ts` specifier surviving
// into the tarball names a file the package does not ship, and consumers get
// `Cannot find module` from their own type check.
for (const tree of ["esm", "script"]) {
  check(`${tree}/ declarations reference no .ts specifier`, () => {
    const offenders = [];
    const walk = (dir) => {
      for (const item of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, item.name);
        if (item.isDirectory()) walk(path);
        else if (
          item.name.endsWith(".d.ts") &&
          /from\s+"\.\.?\/.*\.ts"/.test(readFileSync(path, "utf8"))
        ) {
          offenders.push(path.slice(root.length));
        }
      }
    };
    walk(join(root, tree));
    assert.deepEqual(offenders, []);
  });
}

console.log(
  `\ncross-entry: ${checks} ok, ${failures.length} failed (artifact: ${root})`,
);
if (failures.length > 0) process.exit(1);
