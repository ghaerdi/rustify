/**
 * Guards the subpath parity between the two registries.
 *
 * `deno.json`'s `exports` map is the JSR surface; `scripts/build_npm.ts`'s
 * `entryPoints` is the npm surface. Nothing in the repo compared them, and they
 * had already drifted: `./immutable` was exported on JSR and absent from the
 * npm build, so `import type { Immutable } from "@ghaerdi/rustify/immutable"`
 * resolved for a Deno user and failed with TS2307 for an npm user — while every
 * documented gate stayed green, because neither `deno check` nor `deno test`
 * ever resolves a published specifier.
 *
 * Both inputs are static imports (`type: "text"` / `type: "json"`), so the guard
 * needs no filesystem permission and keeps running under the documented
 * `deno test` (which passes no permission flags).
 *
 * Non-vacuity: dropping `{ name: "./immutable", … }` from the build script
 * reddens it; renaming a subpath in `deno.json` alone reddens it too.
 *
 * @module
 */
import { describe, test } from "@std/testing/bdd";
import { expect } from "@std/expect";
import denoConfig from "../deno.json" with { type: "json" };
import buildScript from "../scripts/build_npm.ts" with { type: "text" };

/** Subpath names advertised to JSR, exactly as `deno.json` writes them. */
function jsrSubpaths(): { name: string; target: string }[] {
  return Object.entries(denoConfig.exports as Record<string, string>).map(
    ([name, target]) => ({ name, target }),
  );
}

/** Subpath names emitted by the dnt build, plus every source file it builds. */
function npmEntryPoints(): { names: Set<string>; paths: string[] } {
  const open = buildScript.indexOf("entryPoints: [");
  expect(open, "build_npm.ts declares an entryPoints array").toBeGreaterThan(
    -1,
  );
  const close = buildScript.indexOf("\n  ],", open);
  expect(close, "entryPoints array is terminated").toBeGreaterThan(open);
  const block = buildScript.slice(open, close);

  const names = new Set<string>();
  for (const m of block.matchAll(/name:\s*"([^"]+)"/g)) names.add(m[1]);
  const paths = [...block.matchAll(/"([^"]+\.ts)"/g)].map((m) => m[1]);
  // A bare string entry is the package root.
  if (paths.includes("./src/index.ts")) names.add(".");
  return { names, paths };
}

describe("npm build covers the JSR export map", () => {
  test("both surfaces are non-empty — the guard cannot pass on an empty set", () => {
    const jsr = jsrSubpaths();
    const npm = npmEntryPoints();
    // A refactor that renames either field would otherwise make the parity
    // assertion below compare nothing against nothing and report green.
    expect(jsr.length).toBeGreaterThanOrEqual(5);
    expect(npm.names.has(".")).toBe(true);
    expect(npm.names.size).toBeGreaterThanOrEqual(2);
    expect(npm.paths.length).toBeGreaterThanOrEqual(4);
  });

  test("every JSR subpath is an npm entry point", () => {
    const jsr = jsrSubpaths().map((entry) => entry.name);
    const npm = npmEntryPoints().names;
    const missing = jsr.filter((name) => !npm.has(name));
    expect(
      missing,
      `exported on JSR but not built for npm: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  test("every JSR subpath builds from the same source file", () => {
    const jsr = jsrSubpaths();
    const built = new Set(npmEntryPoints().paths);
    expect(jsr.length).toBeGreaterThanOrEqual(5);
    for (const { name, target } of jsr) {
      expect(built.has(target), `${name} → ${target} is in entryPoints`)
        .toBe(true);
    }
  });
});
