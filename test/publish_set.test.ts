/**
 * Guards the set of files that JSR receives.
 *
 * The published tarball is the artifact nobody reviews: `deno publish` takes
 * whatever `deno.json` `publish.include` matches, and until 2.4.0 the package
 * shipped CI workflows and the internal `.agents/skills` tree because nothing
 * asserted what the tarball contained (jsr.io `@ghaerdi/rustify@2.3.0_meta.json`
 * listed 38 files, 20 of them outside `src/`).
 *
 * `include` is an allowlist in `deno.json`, but an allowlist with no verifier
 * is a convention: one appended entry, or a `deno publish` semantics change,
 * and the artifact changes silently. This test is that verifier. It reads the
 * real dry-run output instead of `deno.json`, so it asserts the artifact and
 * not the configuration that is supposed to produce it.
 *
 * Both directions matter:
 *   - over-inclusion (something extra enters the tarball) is what this test
 *     catches, and `toEqual` on the exact set is deliberate: a subset check
 *     would stay green while files leak in.
 *   - under-inclusion is already fail-closed by `deno publish` itself, which
 *     errors with "Found N problems" when a module referenced by a package
 *     export is missing from the publish set.
 *
 * The expected set is written out by hand on purpose. Deriving it from
 * `deno.json` would test the config against itself and could never fail.
 */
import { test } from "@std/testing/bdd";
import { expect } from "@std/expect";

/** Repo root: this file lives in `test/`. */
const REPO_ROOT = new URL("../", import.meta.url).pathname;

/** Exact files JSR should receive: `src/**` plus the six root files. */
const EXPECTED_PUBLISH_SET: readonly string[] = [
  "CHANGELOG.md",
  "LICENSE",
  "README.md",
  "deno.json",
  "deno.lock",
  "package.json",
  "src/immutable/index.ts",
  "src/index.ts",
  "src/match/index.ts",
  "src/match/match.ts",
  "src/match/matcher.ts",
  "src/match/patterns.ts",
  "src/match/types.ts",
  "src/option/index.ts",
  "src/option/none.ts",
  "src/option/option.ts",
  "src/option/some.ts",
  "src/option/types.ts",
  "src/result/err.ts",
  "src/result/index.ts",
  "src/result/ok.ts",
  "src/result/result.ts",
  "src/result/types.ts",
  "src/utils.ts",
];

/** `deno publish` colors its progress lines; the file lines are plain. */
const ESC = String.fromCharCode(27);
const ANSI = new RegExp(`${ESC}\\[[0-9;]*m`, "g");

/** A file line looks like `   file:///abs/path/file.ts (1.05KB)`. */
const FILE_LINE = /file:\/\/(\S+) \(\d/;

/**
 * Extracts the simulated publish set from `deno publish --dry-run` output.
 *
 * The list is printed on stderr, as absolute `file://` URLs, under a header
 * that also contains `Check <relative path>` progress lines. Parsing stdout,
 * or treating every path-looking token as a published file, yields a set that
 * is empty or inflated — both of which a subset assertion would happily accept.
 */
export function publishedSet(output: string, root: string): string[] {
  return output
    .replace(ANSI, "")
    .split("\n")
    .map((line) => FILE_LINE.exec(line)?.[1])
    .filter((path): path is string => typeof path === "string")
    .map((path) => decodeURIComponent(path).replace(root, ""))
    .sort();
}

test("JSR tarball contains exactly the source tree and its six root files", async () => {
  const result = await new Deno.Command("deno", {
    args: ["publish", "--dry-run", "--allow-dirty"],
    cwd: REPO_ROOT,
    stdout: "piped",
    stderr: "piped",
  }).output();

  const stderr = new TextDecoder().decode(result.stderr);
  expect(
    result.code,
    `deno publish --dry-run failed:\n${stderr}`,
  ).toBe(0);

  const published = publishedSet(
    new TextDecoder().decode(result.stdout) + stderr,
    REPO_ROOT,
  );

  // Without this, a parse failure (output moved to stdout, format changed)
  // would compare an empty set against nothing and mask itself.
  expect(
    published.length,
    `deno publish --dry-run listed ${published.length} files, expected 24`,
  ).toBe(EXPECTED_PUBLISH_SET.length);

  const unexpected = published.filter((path) =>
    !EXPECTED_PUBLISH_SET.includes(path)
  );
  expect(
    unexpected,
    `these files would be published to JSR but are not in the allowlist: ${
      unexpected.join(", ")
    }`,
  ).toEqual([]);

  const missing = EXPECTED_PUBLISH_SET.filter((path) =>
    !published.includes(path)
  );
  expect(
    missing,
    `these files are missing from the JSR tarball: ${missing.join(", ")}`,
  ).toEqual([]);
});

test("ANSI-colored file lines parse to the same relative paths", () => {
  const root = "/repo/";
  // `deno publish` wraps its progress labels in color codes. The file lines are
  // plain today, but the parser strips ANSI so a future colored file line does
  // not silently drop out of the set and shrink it below the expected count.
  const colored = [
    `Simulating publish of @scope/pkg@1.0.0 with files:`,
    `   ${ESC}[32mfile:///repo/src/index.ts${ESC}[0m (1.00KB)`,
    `   ${ESC}[0m${ESC}[32mCheck${ESC}[0m src/index.ts`,
    `   file:///repo/README.md (8.75KB)`,
  ].join("\n");

  expect(publishedSet(colored, root)).toEqual([
    "README.md",
    "src/index.ts",
  ]);
});
