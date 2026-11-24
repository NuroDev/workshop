# Plugins

Repository-local agent plugins, registered in [`marketplace.json`](./marketplace.json).

## pstack

[pstack](https://github.com/cursor/plugins/tree/main/pstack) uses the portable root `plugin.json` from upstream's generated Claude Code tree. That tree includes the skills, agent definitions, and guide without the Cursor-only automations. Host-specific instructions still require the corresponding host.

- Source: `cursor/plugins`, directory `harness/pstack/claude-code`
- Commit: [`ca782ed8b3c2c521cead8e1720d55c3a5dbf2347`](https://github.com/cursor/plugins/tree/ca782ed8b3c2c521cead8e1720d55c3a5dbf2347/harness/pstack/claude-code)
- Version: 0.15.48
- License: MIT, kept in [`pstack/LICENSE`](./pstack/LICENSE)

Do not edit `pstack/` by hand. Format and lint skip it, and the next update replaces it.

### Update pstack

1. Pick a commit on upstream `main`. From the repository root, run this block with Bash, replacing the commit in `rev`:

    ```bash
    (
        set -euo pipefail
        rev=ca782ed8b3c2c521cead8e1720d55c3a5dbf2347
        tmp=$(mktemp -d)
        trap 'rm -rf "$tmp"' EXIT
        curl -fsSL "https://codeload.github.com/cursor/plugins/tar.gz/$rev" |
            tar -xz -C "$tmp" --strip-components=3 "plugins-$rev/harness/pstack/claude-code"
        test -f "$tmp/claude-code/LICENSE"
        version=$(node -p 'require(process.argv[1]).version' "$tmp/claude-code/plugin.json")
        rm -rf .agents/plugins/pstack
        mv "$tmp/claude-code" .agents/plugins/pstack
        printf '%s %s\n' "$rev" "$version"
    )
    ```

2. Update the commit link and version above. Review the vendored diff before committing; the plugin is installed by default when the marketplace is enabled.
3. Run `pnpm check`, `pnpm typecheck`, and `pnpm test`.
