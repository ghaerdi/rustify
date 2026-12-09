/**
 * Guards the set of files that JSR receives.
 *
 * The published tarball is the artifact nobody reviews: publishing to JSR hands
 * over whatever `jsr.json`'s `publish.include` matches, and until 2.4.0 the
 * package shipped CI workflows and the internal `.agents/skills` tree because
 * nothing asserted what the tarball contained (jsr.io
 * `@ghaerdi/rustify@2.3.0_meta.json` listed 38 files, 20 of them outside
 * `src/`).
 *
 * `include` is an allowlist, but an allowlist with no verifier is a convention:
 * one appended entry, or a `jsr publish` semantics change, and the artifact
 * changes silently. This test is that verifier. It reads the real dry-run output
 * instead of `jsr.json`, so it asserts the artifact and not the configuration
 * that is supposed to produce it.
 *
 * Both directions matter:
 *   - over-inclusion (something extra enters the tarball) is what this test
 *     catches, and `toEqual` on the exact set is deliberate: a subset check
 *     would stay green while files leak in.
 *   - under-inclusion is already fail-closed by `jsr publish` itself, which
 *     errors when a module referenced by a package export is missing from the
 *     publish set.
 *
 * The repo `package.json` is deliberately not in the set: its `exports` map
 * points at `./esm/*.js` and `./script/*.js`, which only exist in the npm build.
 * Shipping it to JSR would hand consumers a manifest whose export targets are
 * absent from the tarball; JSR resolves through `jsr.json`, so `package.json`
 * adds nothing there.
 *
 * The expected set is written out by hand on purpose. Deriving it from
 * `jsr.json` would test the config against itself and could never fail.
 *
 * The check runs the `jsr` CLI (a dev dependency installed by `bun install`) —
 * JSR's publisher is its own tool, not the Deno CLI, so publishing needs no
 * Deno. The spawn deliberately omits `--allow-dirty`: `jsr publish` refuses a
 * dirty tree, and that refusal is the point — a green run has to mean the
 * committed content is what would ship. Use `bun run jsr:check` (which keeps the
 * flag) for an interactive look at the set while editing.
 */
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Repo root: this file lives in `test/`, so the URL ends with a slash. */
const REPO_ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The `jsr` CLI from `node_modules/.bin` (dev dependency, pinned by bun.lock). */
const JSR_BIN = fileURLToPath(
  new URL("../node_modules/.bin/jsr", import.meta.url),
);

/** Exact files JSR should receive: `src/**` plus the four root files. */
const EXPECTED_PUBLISH_SET: readonly string[] = [
  "CHANGELOG.md",
  "LICENSE",
  "README.md",
  "jsr.json",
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

/** `jsr publish` colors its progress lines; the file lines are plain. */
const ESC = String.fromCharCode(27);
const ANSI = new RegExp(`${ESC}\\[[0-9;]*m`, "g");

/** A file line looks like `   file:///abs/path/file.ts (1.05KB)`. */
const FILE_LINE = /file:\/\/(\S+) \(\d/;

/**
 * Extracts the simulated publish set from `jsr publish --dry-run` output.
 *
 * The list is printed on stderr, as absolute `file://` URLs, under a header
 * that also contains `Check <relative path>` progress lines. Parsing stdout, or
 * treating every path-looking token as a published file, yields a set that is
 * empty or inflated — both of which a subset assertion would happily accept.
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

test("JSR tarball contains exactly the source tree and its four root files", () => {
  const result = spawnSync(JSR_BIN, ["publish", "--dry-run"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    timeout: 180_000,
  });

  expect(
    result.error,
    `could not run ${JSR_BIN} — run \`bun install\`: ${result.error?.message}`,
  ).toBeUndefined();

  const output = `${result.stdout}${result.stderr}`;
  expect(
    result.status,
    `jsr publish --dry-run failed:\n${output}\n` +
      "If it aborted on uncommitted changes, that is this test's job: commit " +
      "first, or use `bun run jsr:check` for a look at the set while editing.",
  ).toBe(0);

  const published = publishedSet(output, REPO_ROOT);

  // A parse failure (output moved to stdout, format changed) must not turn into
  // a comparison of nothing against nothing.
  expect(
    published.length,
    `jsr publish --dry-run listed ${published.length} files, expected ${EXPECTED_PUBLISH_SET.length}`,
  ).toBe(EXPECTED_PUBLISH_SET.length);

  const unexpected = published.filter(
    (path) => !EXPECTED_PUBLISH_SET.includes(path),
  );
  expect(
    unexpected,
    `these files would be published to JSR but are not in the allowlist: ${unexpected.join(
      ", ",
    )}`,
  ).toEqual([]);

  const missing = EXPECTED_PUBLISH_SET.filter(
    (path) => !published.includes(path),
  );
  expect(
    missing,
    `these files are missing from the JSR tarball: ${missing.join(", ")}`,
  ).toEqual([]);
});

test("ANSI-colored file lines parse to the same relative paths", () => {
  const root = "/repo/";
  // `jsr publish` wraps its progress labels in color codes. The file lines are
  // plain today, but the parser strips ANSI so a future colored file line does
  // not silently drop out of the set and shrink it below the expected count.
  const colored = [
    `Simulating publish of @scope/pkg@1.0.0 with files:`,
    `   ${ESC}[32mfile:///repo/src/index.ts${ESC}[0m (1.00KB)`,
    `   ${ESC}[0m${ESC}[32mCheck${ESC}[0m src/index.ts`,
    `   file:///repo/README.md (8.75KB)`,
  ].join("\n");

  expect(publishedSet(colored, root)).toEqual(["README.md", "src/index.ts"]);
});
