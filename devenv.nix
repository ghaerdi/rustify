{pkgs, ...}: {
  # Bun runs the code, the tests, the scripts and the package manager. Linting,
  # formatting and type-checking come from the lockfile (`bun install`), not
  # from nix, so a local check is byte-identical to CI.
  packages = [pkgs.git pkgs.worktrunk];

  languages = {
    nix = {
      enable = true;
      lsp.enable = true;
      lsp.package = pkgs.nil;
    };
    javascript = {
      enable = true;
      bun.enable = true;
    };
  };

  enterShell = ''
    if [ ! -d node_modules ]; then
      echo "node_modules is missing — run 'bun install' before the hooks/checks."
    fi
    echo "Welcome to rustify!" | ${pkgs.lolcat}/bin/lolcat
  '';

  enterTest = ''
    echo "Running checks"
    bun install --frozen-lockfile
    bun run check
  '';

  # https://devenv.sh/git-hooks/
  git-hooks.hooks = {
    alejandra.enable = true;
    deadnix.enable = true;
    biome = {
      enable = true;
      name = "biome";
      # Format + lint + import order, the same command CI runs.
      entry = "bunx --no-install biome check --write --no-errors-on-unmatched --files-ignore-unknown=true";
      files = "\\.(ts|mjs|json)$";
      excludes = ["^\\.agents/"];
    };
    tsc = {
      enable = true;
      name = "tsc";
      entry = "bunx --no-install tsc -p tsconfig.json";
      files = "\\.ts$";
      pass_filenames = false;
      excludes = ["^\\.agents/"];
    };
  };
}
