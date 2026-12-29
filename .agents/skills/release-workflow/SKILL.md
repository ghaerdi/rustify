---
name: "release-workflow"
description: 'Release a new version of this repo (rustify): semver bump, CHANGELOG entry covering ALL commits since the last tag, verification, git tag, and a DRAFT GitHub release. Publishing to JSR + npm is automated from the GitHub release via .github/workflows/publish.yml (jsr publish via the jsr CLI; npm via bun run build + trusted publishing OIDC). Use whenever the user says "bump the version", "create a tag", "draft a release", "prepare a release", "publish to npm/JSR", or asks about release notes/CHANGELOG for a new version.'
version: 15
created: "2026-08-10"
updated: "2026-12-29"
---

## When to Use

Trigger when the user asks to bump the version, create a tag, draft/prepare a release, write release notes, or update the CHANGELOG for a new version of this package. Also when about to publish to npm or JSR and a tag/release is needed first.

## Procedure

1. Write release notes to .release-notes.md from the CHANGELOG entry with the CONSISTENT v2.1.x format + EMOJI section headers: `awk '/^## v<version>$/,/^## v<previous>$/' CHANGELOG.md | sed '$d' | sed '1s/^## v<version>$/# Release Notes - v<version>/; s/^### New Features$/## ✨ New Features/; s/^### Improvements$/## 🚀 Improvements/; s/^### Documentation$/## 📚 Documentation/; s/^### Tests$/## ✅ Tests/; s/^### Refactoring$/## 🔧 Refactoring/; s/^### /## /'`, then: gh release create v<version> --title "v<version>" --notes-file .release-notes.md --draft. Then rm .release-notes.md. NEVER mirror the raw CHANGELOG — the notes must start with `# Release Notes - v<version>` and use emoji `##` section headers (the CHANGELOG itself stays plain).
2. Rewrite the generated base as a hand-written NARRATIVE per the release-notes skill (.agents/skills/release-notes): fixed section order with 🔄 Upgrade Guide LAST, no 'previously' references, minimal Upgrade Guide with npm install snippet, honest-but-practical Breaking Changes. Subsequent edits to the draft go through `gh release view <ver> --json body -q .body > .release-notes.md` + `gh release edit <ver> --notes-file .release-notes.md` — do NOT regenerate from the CHANGELOG after the initial draft.
3. Publishing happens via .github/workflows/publish.yml, triggered by the `release: published` event — i.e. only when the GitHub release is actually published (marked live), NOT on tag push. A `verify` job type-checks, tests and builds the npm artifact from the tagged tree first; then two jobs run in parallel: **JSR** (`jsr publish`, the `jsr` CLI as a dev dependency — no Deno CLI) and **npm**. JSR's publish is what generates the SLSA provenance statement on jsr.io. There is NO prerelease-skip guard: GitHub prerelease releases publish too, but the semver prerelease label (e.g. `2.2.1-beta.1`) keeps the version out of JSR's `latest`. Verify the Publish run succeeds after publishing the release; do NOT publish locally (a local `jsr publish` with browser auth produces NO provenance). One-time prerequisite: the package must be linked to the GitHub repo in JSR package settings (jsr.io → package → Settings → Link repository). The `jsr` CLI refuses a dirty working tree, an error you will only see locally (CI checks out clean) — `bun run jsr:check` passes `--allow-dirty` for that reason.
4. The npm job (`.github/workflows/publish.yml`): (a) runs `bun run build` to compile `npm/` with `tsc` and bundle the ESM entries with esbuild (webpack/Next.js SSR compat — see the `npm-esm-bundling` skill; reads version from package.json), (b) publishes with `--tag` derived from the release tag's semver pre-release label (`v2.2.1-beta.1` → `beta` tag, stable → `latest`). npm uses trusted publishing (OIDC), configured once on npmjs.com (package Settings → Trusted publishing: ghaerdi/rustify/publish.yml, action `npm publish`) — no NPM_TOKEN secret. Requires npm CLI >= 11.5.1 (the workflow's "Upgrade npm" step installs `npm@11`; Node 22's bundled npm 10 cannot do the OIDC exchange and fails with a 404).

## Pitfalls

- The CHANGELOG entry MUST cover ALL commits since the last tag — run `git log --oneline <last-tag>..HEAD` and inspect each commit's diff (git show --stat) to describe it accurately. The user explicitly corrected this once: a 2.1.2 entry that only mentioned the most recent commit was wrong.
- Keep `package.json` and `jsr.json` versions in sync — bump both. `test/package_exports.test.ts` fails if they disagree, and the workflow's version guard compares `package.json` against the git tag.
- Check push state before tagging: `git rev-list --left-right --count origin/main...HEAD` must be '0 0'. Fetch first.
- Never mark the release as latest or publish it unless explicitly asked — always `--draft`.
- Release notes format must match the v2.1.x convention: `# Release Notes - vX.Y.Z` header, `##` section headers (promote `###` from the CHANGELOG) with EMOJI headers (✨ New Features, 🚀 Improvements, 📚 Documentation, ✅ Tests, 🔧 Refactoring) — the CHANGELOG stays plain, emojis are added by the sed transform at release time only. Older releases (v1.x with `### ✨ New Features` + `*` bullets, v2.0.0 with emoji headers) are historical — do not backport their style, and do not change published release notes without being asked.
- The user may commit/push themselves between steps; re-check git status before tagging instead of assuming.
- When folding an unpublished version's CHANGELOG section into the current one, merge duplicate section headers (e.g. two `### Improvements`) into one — both the CHANGELOG and the regenerated release notes must have exactly one of each section.
- Delete the temporary .release-notes.md file after creating the release.
- Verify with `gh release list` after creating: the new version should show as Draft, and the previous version should still be marked Latest.
- A stale duplicate draft can linger from earlier aborted release prep — when creating a release for a tag that already had one, delete the old draft (get id via `gh api repos/<org>/<repo>/releases?per_page=30`, filter by tag_name) so you don't end up with two `untagged-*` releases on the same tag.
- Pre-release / beta testing: bump version to `<next>-beta.<n>` in package.json, create + publish a GitHub prerelease. The workflow publishes npm with `--tag` derived from the `-beta.<n>` label, so it goes to the `beta` npm tag, never `latest`. Each beta.`<n>` is a distinct semver version — bump `<n>` on every beta publish (a version already on npm cannot be re-published).
- npm dist-tag is derived from the release tag's pre-release label, NOT the GitHub `prerelease` boolean. `v2.2.1-beta.N` → `beta`; `v2.2.1-rc.N` → `rc`; stable `v2.2.1` → `latest`. Keep the label consistent with npm's expectation.
- The workflow's npm job has a version guard: `package.json` version MUST equal the git tag version (stripped of the leading `v`). A stable `v2.2.1` tag pointing at a commit whose package.json still says `2.2.1-beta.2` FAILS the guard. Bump package.json to the exact release version BEFORE tagging.
- GitHub "Re-run failed jobs" RE-USES the cached workflow from the original run — it does NOT pick up a workflow-fix commit you pushed to the tag afterward. To use a fixed workflow for the same version, DELETE the GitHub release + tag and recreate them (recreate frees `release: published` again). Force-moving just the tag is not enough for a re-run.
- npm trusted publishing (OIDC) requires npm CLI >= 11.5.1. Node 22's default npm (10.x) cannot do the OIDC token exchange and instead falls back to an empty NODE_AUTH_TOKEN, failing with `E404 '<pkg>' is not in this registry`. The workflow's "Upgrade npm" step (`npm install -g npm@11`) is mandatory; don't remove it.
- For moving an existing tag to a new commit (e.g. when a release draft keeps getting updates): `gh api -X PATCH repos/ghaerdi/rustify/git/refs/tags/v2.2.0 -F sha=<FULL 40-char SHA from git rev-parse HEAD> -F force=true` — short SHAs get HTTP 422.
- When auditing several releases for consistency, fetch release bodies with `gh release view --json name,body -q` — a for-loop piping releases into awk + node reading stdin broke on env injection.

## Verification

1. `package.json` and `jsr.json` both show the new version.
2. CHANGELOG.md has an entry covering every commit in `git log <last-tag>..HEAD`.
3. `bun run check`, `bun run test` (which runs `jsr publish --dry-run`), `bun run fmt:check` and `bun run test:artifact` pass.
4. git tag v<version> exists on origin (git ls-remote --tags origin | grep v<version>).
5. gh release list shows v<version> as Draft, and the previous version is still Latest.
6. After a release is published: `gh run list --workflow=publish.yml` shows the `Verify tagged tree`, `Publish to JSR` and `Publish to npm` jobs succeeding; the version appears on JSR (jsr.io) and on npm (`npm view @ghaerdi/rustify versions`), with the correct npm dist-tag (`beta` for a pre-release, `latest` for stable).
