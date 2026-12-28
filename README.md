# Workshop

pnpm + [Vite+](https://viteplus.dev/) monorepo for Cloudflare Workers and shared TypeScript packages.

## Setup

Use the Node.js version in `engines` and the [pnpm](https://pnpm.io/) version in `packageManager`, both in the root `package.json`. If you use [Corepack](https://github.com/nodejs/corepack) to select that version, install it separately because Node.js 26 doesn't bundle it.

```bash
pnpm install
```

## Commands

The root `package.json` scripts are the entry points. Each one runs a Vite+ task defined under `run.tasks` in a workspace's `vite.config.ts`.

```bash
pnpm build         # every workspace
pnpm check         # typecheck, unused code, format check, lint
pnpm dev           # every dev task
pnpm test          # every test project
pnpm test:coverage # every covered workspace, held to the coverage thresholds
pnpm test:visual   # screenshots of the site, needs Docker
```

## Workspaces

Workspaces live in `packages/*`, `packages/@nurodev/*`, and `workers/*`. Each Worker documents its own setup and secrets in its README.

## Documentation

- [Architecture](./docs/ARCHITECTURE.md) explains the ideas behind the repository that no single file states.
- [Conventions](./docs/CONVENTIONS.md) explains where each check lives, and what no check enforces.

## Releasing

`@nurodev/durable-discord-presence`, `@nurodev/synology-registry`, `@nurodev/vlr-gg`, `@nurodev/workers-utils`, and `@nurodev/workspace` are the published packages. Each has its own version, and [changesets](https://changesets.dev) decides the next one.

1. Run `pnpm changeset` with a change that affects users of a package. Commit the file that it writes to `.changeset/`.
2. Push to `main`. CI opens or updates a release pull request with the new versions and changelogs.
3. Merge the release pull request. CI [stages](https://docs.npmjs.com/staged-publishing) each new version on npm, then creates its tag and GitHub release.
4. Run `pnpm stage approve` and select the staged versions, or approve them on npmjs.com. Approval needs 2FA, and no version is public before it.

Approve each version before you push to `main` again. While one waits, a push with no pending changeset fails the Release workflow, because npm refuses to stage the same version twice. If only some packages were staged, approve those, then rerun the workflow for the rest.

To replace a bad version, reject it and delete its tag and GitHub release. Then push the fix with a new changeset, which moves the package to the next version. Without a changeset, the next push stages the rejected version again.

The release pull request needs **Allow GitHub Actions to create and approve pull requests**, under **Settings > Actions > General**. GitHub holds the CI of a pull request that a workflow opens until you approve the run.
