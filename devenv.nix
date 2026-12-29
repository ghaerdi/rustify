{pkgs, ...}: {
  # Bun runs the code, the tests, the scripts and the package manager, and its
  # built-in formatter/type checker cover formatting and type-checking. The npm
  # build still uses TypeScript and esbuild from the lockfile (`bun install`),
  # so a local check is byte-identical to CI.
  packages = [
    pkgs.git
    pkgs.worktrunk
  ];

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
    fmt = {
      enable = true;
      name = "fmt";
      # Format + import order, built into Bun.
      entry = "bun fmt --no-script --no-error-on-unmatched-pattern";
      files = "\\.(ts|mjs|json|toml)$";
      excludes = ["^\\.agents/"];
    };
    check = {
      enable = true;
      name = "check";
      entry = "bun check --no-script -p tsconfig.json";
      files = "\\.ts$";
      pass_filenames = false;
      excludes = ["^\\.agents/"];
    };
  };
}
