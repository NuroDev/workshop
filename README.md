<div align="center">

# 🧰 Workshop

**A personal monorepo of Cloudflare Workers, and the TypeScript packages that they share.**

[![CI](https://github.com/NuroDev/workshop/actions/workflows/ci.yml/badge.svg)](https://github.com/NuroDev/workshop/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
[![Runs on Cloudflare Workers](https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-f38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![Built with Vite+](https://img.shields.io/badge/built%20with-Vite%2B-646cff)](https://viteplus.dev/)

[Packages](#packages) · [Workers](#workers) · [Setup](#setup) · [Commands](#commands) · [Documentation](#documentation) · [Releasing](#releasing) · [Contributing](#contributing) · [License](#license)

</div>

## Packages

Each package is published to npm, and has its own README with setup and usage.

| Package                                                                             | Version                                                                                                                                   | What it does                                                                                                                                              |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@nurodev/workspace`](./packages/@nurodev/workspace)                               | [![npm](https://img.shields.io/npm/v/@nurodev/workspace)](https://www.npmjs.com/package/@nurodev/workspace)                               | Shared tooling for a [Vite+](https://viteplus.dev/) monorepo: task helpers, format and lint presets, a test config, a lint plugin, and a base `tsconfig`. |
| [`@nurodev/workers-utils`](./packages/@nurodev/workers-utils)                       | [![npm](https://img.shields.io/npm/v/@nurodev/workers-utils)](https://www.npmjs.com/package/@nurodev/workers-utils)                       | Utilities for Workers: `fetch` and `JSON.parse` wrappers that return a `Result`, a typed logger, and typed controllers for Queues and Cron Triggers.      |
| [`@nurodev/durable-discord-presence`](./packages/@nurodev/durable-discord-presence) | [![npm](https://img.shields.io/npm/v/@nurodev/durable-discord-presence)](https://www.npmjs.com/package/@nurodev/durable-discord-presence) | A Durable Object that holds a Discord Gateway session and serves the live presence of chosen users.                                                       |
| [`@nurodev/synology-registry`](./packages/@nurodev/synology-registry)               | [![npm](https://img.shields.io/npm/v/@nurodev/synology-registry)](https://www.npmjs.com/package/@nurodev/synology-registry)               | A package source for Synology Package Center, served from a Worker.                                                                                       |
| [`@nurodev/vlr-gg`](./packages/@nurodev/vlr-gg)                                     | [![npm](https://img.shields.io/npm/v/@nurodev/vlr-gg)](https://www.npmjs.com/package/@nurodev/vlr-gg)                                     | Reads Valorant esports matches and events from [VLR.gg](https://www.vlr.gg), and follows matches live.                                                    |

## Workers

Each Worker documents its own setup and secrets in its README.

| Worker                                                   | What it does                                                                                                                |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [`build-notifier`](./workers/build-notifier)             | Posts finished [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) to Discord.                        |
| [`cf-careers-forwarder`](./workers/cf-careers-forwarder) | Posts new Cloudflare roles to Discord.                                                                                      |
| [`discord-presence`](./workers/discord-presence)         | Serves live Discord presence. It hosts `@nurodev/durable-discord-presence`.                                                 |
| [`pds`](./workers/pds)                                   | A single-user [AT Protocol](https://atproto.com) Personal Data Server.                                                      |
| [`release-notifier`](./workers/release-notifier)         | Posts staged npm releases, and whether each was then released or rejected, to Discord.                                      |
| [`site-classic`](./workers/site-classic)                 | The classic design of the personal website, built with [Astro](https://astro.build).                                        |
| [`site`](./workers/site)                                 | The gateway of the personal website at [nuro.dev](https://nuro.dev). It forwards each request to one of the site's designs. |
| [`synology-registry`](./workers/synology-registry)       | A package source for Synology Package Center. It hosts `@nurodev/synology-registry`.                                        |
| [`valor`](./workers/valor)                               | Follows the matches of the Valorant Champions Tour in a Discord forum.                                                      |

## Setup

Use the Node.js version in `engines` and the [pnpm](https://pnpm.io/) version in `packageManager`, both in the root `package.json`. If you use [Corepack](https://github.com/nodejs/corepack) to select that version, install it separately because Node.js 26 doesn't bundle it.

```bash
pnpm install
```

Workspaces live in `packages/*`, `packages/@nurodev/*`, and `workers/*`.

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

## Documentation

- [Architecture](./docs/ARCHITECTURE.md) explains the ideas behind the repository that no single file states.
- [Conventions](./docs/CONVENTIONS.md) explains where each check lives, and what no check enforces.
- [`AGENTS.md`](./AGENTS.md) holds the instructions for coding agents.

## Releasing

Each package in [Packages](#packages) has its own version, and [changesets](https://changesets.dev) decides the next one.

1. Run `pnpm changeset` with a change that affects users of a package. Commit the file that it writes to `.changeset/`.
2. Push to `main`. CI opens or updates a release pull request with the new versions and changelogs.
3. Merge the release pull request. CI [stages](https://docs.npmjs.com/staged-publishing) each new version on npm, then creates its tag and GitHub release.
4. Run `pnpm stage approve` and select the staged versions, or approve them on npmjs.com. Approval needs 2FA, and no version is public before it.

Approve each version before you push to `main` again. While one waits, a push with no pending changeset fails the Release workflow, because npm refuses to stage the same version twice. If only some packages were staged, approve those, then rerun the workflow for the rest.

To replace a bad version, reject it and delete its tag and GitHub release. Then push the fix with a new changeset, which moves the package to the next version. Without a changeset, the next push stages the rejected version again.

The release pull request needs **Allow GitHub Actions to create and approve pull requests**, under **Settings > Actions > General**. GitHub holds the CI of a pull request that a workflow opens until you approve the run.

## Contributing

Issues are welcome. Pull requests are open to collaborators only, so open an issue to suggest a change.

## License

[MIT](./LICENSE). The icons of the site are the exception: they come from [Nucleo](https://nucleoapp.com) and stay under the Nucleo license. Read [Icons](./workers/site-classic/README.md#icons) in the site README.
