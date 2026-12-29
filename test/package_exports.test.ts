/**
 * Guards the public subpath surface of **both** registries.
 *
 * Two manifests declare the same five subpaths: `jsr.json` (TypeScript source,
 * published to JSR) and `package.json` (compiled output, published to npm).
 * Nothing links them: `scripts/build_npm.ts` derives its entry points from
 * `package.json`'s `exports` only, and `bun test`/`bun check` never resolve a
 * *published* specifier, so a subpath added to one manifest alone stays green
 * everywhere. That is how `./immutable` once existed on JSR but not in the npm
 * build, so `import type { Immutable } from "@ghaerdi/rustify/immutable"` failed
 * for npm users while every documented gate passed.
 *
 * The expected subpath list is written out by hand on purpose. Deriving it from
 * either manifest would test a file against itself and could never fail.
 *
 * Non-vacuity: renaming a subpath in either manifest, pointing one at a
 * non-existent source, or making a subpath's `import` and `require` targets
 * disagree reddens this.
 *
 * @module
 */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";

import jsr from "../jsr.json" with { type: "json" };
import pkg from "../package.json" with { type: "json" };

interface ExportTargets {
  import: string;
  require: string;
}

/** Subpaths the package publishes, exactly as documented in README.md. */
const EXPECTED_SUBPATHS = [
  ".",
  "./immutable",
  "./match",
  "./option",
  "./result",
];

const exportsMap = pkg.exports as Record<string, ExportTargets>;
const jsrExports = jsr.exports as Record<string, string>;

/** `./esm/option/index.js` / `./script/option/index.js` → `src/option/index.ts`. */
function sourceFor(target: string): string {
  return target
    .replace(/^\.\/(?:esm|script)\//, "src/")
    .replace(/\.js$/, ".ts");
}

/** `./src/option/index.ts` → `src/option/index.ts` (JSR points at the source). */
function jsrSourceFor(target: string): string {
  return target.replace(/^\.\//, "");
}

describe("package.json exports", () => {
  test("advertises exactly the documented subpaths", () => {
    expect(Object.keys(exportsMap).sort()).toEqual(EXPECTED_SUBPATHS);
  });

  test("every subpath builds from a source file that exists", () => {
    for (const [subpath, targets] of Object.entries(exportsMap)) {
      const source = sourceFor(targets.import);
      expect(
        existsSync(new URL(`../${source}`, import.meta.url)),
        `${subpath} → ${source} is missing`,
      ).toBe(true);
      expect(
        sourceFor(targets.require),
        `${subpath}: require target disagrees with import target`,
      ).toBe(source);
    }
  });

  test("targets point into the built trees", () => {
    for (const [subpath, targets] of Object.entries(exportsMap)) {
      expect(targets.import, `${subpath} import`).toMatch(/^\.\/esm\/.+\.js$/);
      expect(targets.require, `${subpath} require`).toMatch(
        /^\.\/script\/.+\.js$/,
      );
    }
  });
});

describe("JSR and npm agree on the surface", () => {
  test("jsr.json exports exactly the documented subpaths", () => {
    expect(Object.keys(jsrExports).sort()).toEqual(EXPECTED_SUBPATHS);
  });

  test("every JSR subpath is built for npm from the same source file", () => {
    for (const [subpath, target] of Object.entries(jsrExports)) {
      const npmTargets = exportsMap[subpath];
      expect(
        npmTargets,
        `${subpath} is missing from package.json exports`,
      ).toBeDefined();
      expect(
        sourceFor(npmTargets.import),
        `${subpath}: jsr.json points at ${jsrSourceFor(target)}, the npm build at ${sourceFor(npmTargets.import)}`,
      ).toBe(jsrSourceFor(target));
    }
  });

  test("both manifests carry the same version", () => {
    // The release workflow checks package.json against the git tag; this keeps
    // the second manifest from drifting away from it.
    expect(jsr.version).toBe(pkg.version);
  });
});
