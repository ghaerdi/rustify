---
name: "devenv-environment"
description: "Work with this repo's devenv dev environment: enter the shell, run or debug git-hooks, add packages/hooks to devenv.nix, and validate with devenv test. Use whenever the user mentions devenv, a pre-commit hook fails on commit, the generated .pre-commit-config.yaml, or asks to add a dev tool/package to the environment."
version: 3
created: "2026-08-12"
updated: "2026-12-29"
---

## When to Use

The user mentions devenv, git-hooks/pre-commit hooks failing (alejandra, deadnix, fmt, check), wants to add a package or hook to the dev environment, or asks how to validate the environment.

## Procedure

1. Environment files: `devenv.nix` (config), `devenv.yaml` (inputs: nixpkgs `github:cachix/devenv-nixpkgs/rolling` + git-hooks `github:cachix/git-hooks.nix`), `devenv.lock` (generated). The shell provides nix LSP (nil), Bun (`languages.javascript.bun.enable = true`) and git hooks.
2. Formatting and type-checking are Bun built-ins (`bun fmt`, `bun check`), so the hooks call `bun` directly; the npm build's toolchain (`typescript`, `esbuild`) still comes from `bun.lock` via `bun install`, so a local build cannot disagree with CI. Pass `--no-script` to both commands inside scripts/hooks because `package.json` defines `fmt`/`check` scripts that would otherwise re-enter Bun.
3. Hooks live in `git-hooks.hooks` inside `devenv.nix`: alejandra, deadnix, `fmt` (format + import order, `files = "\\.(ts|mjs|json)$"`, `pass_filenames` default) and `check` (`bun check`, project-wide, `files = "\\.ts$"`, `pass_filenames = false`). Both custom hooks exclude `.agents/`.
4. Validate with `devenv test` — runs `git-hooks:run` then `enterTest` (`bun install --frozen-lockfile` + `bun run check`). A cold build can fail the first run; re-run.
5. Add a package: `packages = [ pkgs.X ];` in `devenv.nix`. For an enterShell greeting, use the absolute path form `${pkgs.lolcat}/bin/lolcat` piped from `echo` — no `packages` entry needed (matches pharoslock).
6. Add a hook: `git-hooks.hooks.<name> = { enable = true; ... };` — custom entries need `name`, `entry`, `files`, and usually `pass_filenames = false` plus `excludes`.
7. `devenv.nix` MUST be alejandra-formatted — the pre-commit hook enforces it (alejandra auto-formats on failure). Check with `alejandra --check devenv.nix` (binary under `/nix/store/*alejandra*/bin/alejandra`).
8. `.pre-commit-config.yaml` is GENERATED — never hand-edit it; change hooks in `devenv.nix` and let devenv regenerate.

## Pitfalls

- `devenv shell -c 'cmd'` does NOT work (no `-c` flag); a positional CMD also silently fails in non-TTY contexts (`bash: cannot set terminal process group`). Use `devenv test`, `prek run --all-files`, or the installed `.git/hooks/pre-commit` instead.
- The check hook needs `node_modules` (type declarations and the build toolchain): run `bun install` after changing `package.json`/`bun.lock`, or `bun check` reports missing modules.
- The generated `.pre-commit-config.yaml` is YAML, not JSON — python `json.load` fails on it. `prek` (at `/nix/store/*prek*/bin/prek`) is the actual runner.
- On hook failure, prek stashes unstaged changes and restores them from a patch in `~/.cache/prek/patches/` — check there if the working tree looks odd.
- "no files to check" / "Skipped" in hook output = no staged/tracked files matched; not an error.
- Do not hand-edit the generated `.pre-commit-config.yaml` — edits get overwritten and lie about the real hook set.
- The repo's own `.agents/` directory is excluded from all hooks — keep it that way when adding new ones.

## Verification

1. `devenv test` exits 0 (hooks pass + `bun run check` runs).
2. A `git commit` runs all four hooks (alejandra, deadnix, fmt, check) and passes.
3. `alejandra --check devenv.nix` reports compliance.
4. `git status` clean after commit (no stray prek patch artifacts).
