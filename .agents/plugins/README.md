# Plugins

Repository-local agent plugins, registered in [`marketplace.json`](./marketplace.json).

## pstack

[pstack](https://github.com/cursor/plugins/tree/main/pstack) uses the portable root `plugin.json` from upstream's generated Claude Code tree. That tree includes the skills, agent definitions, and guide without the Cursor-only automations. Host-specific instructions still require the corresponding host.

- Source: `cursor/plugins`, directory `harness/pstack/claude-code`
- Commit: [`ca782ed8b3c2c521cead8e1720d55c3a5dbf2347`](https://github.com/cursor/plugins/tree/ca782ed8b3c2c521cead8e1720d55c3a5dbf2347/harness/pstack/claude-code)
- Version: 0.15.48
- License: MIT, kept in [`pstack/LICENSE`](./pstack/LICENSE)

Plugin hosts resolve skills inside the plugin, while Capy discovers repository skills at `.agents/skills/<name>/`. The updater keeps the plugin intact and writes regular files at the Capy paths rather than relying on symlink support. It adjusts links to the guide and README in the Capy copies so they still point to the vendored docs.

Do not edit the vendored plugin or Capy copies by hand. [`pstack-skills.json`](./pstack-skills.json) lists the generated folders; the updater can remove retired pstack skills without touching other skills, and format and lint skip only the managed paths.

### Update pstack

1. Pick a commit on upstream `main`. From the repository root, run this with Node 24, substituting the new commit:

    ```bash
    node .agents/plugins/update-pstack.mjs ca782ed8b3c2c521cead8e1720d55c3a5dbf2347
    ```

2. Update the commit link and version above. Review the vendored diff before committing; the plugin is installed by default when the marketplace is enabled.
3. Run `pnpm check`, `pnpm typecheck`, and `pnpm test`.
