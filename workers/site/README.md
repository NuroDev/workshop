# @workers/site

The personal website at [nuro.dev](https://nuro.dev), built with [Astro](https://astro.build) and served by a Worker. The [Cloudflare adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) supplies the Worker's entrypoint and its assets binding, so `cloudflare.config.ts` names neither.

## Setup

```bash
pnpm install
```

The Worker has no secrets.

## Local development

Start the dev server from this folder. It listens on http://localhost:4321.

```bash
pnpm dev
```

Build the Worker, then serve the build.

```bash
pnpm build
pnpm preview
```

`astro dev` and `astro preview` run in the background when they detect an AI agent. Set `ASTRO_DEV_BACKGROUND` or `ASTRO_PREVIEW_BACKGROUND` to any value to turn that detection off and keep the server in the foreground.

## Icons

A post, event or social link names its icon after a file in `src/icons`, such as `rocket` for `rocket.svg`. An unknown name fails the build. A new icon needs `currentColor` instead of a fixed colour, so that it shows in light and dark.

## Tests

```bash
pnpm test
```

The tests build the Worker, start it with `@cloudflare/test-server`, and send it requests.

### Screenshots

```bash
pnpm test:visual
```

This compares each page of the built site with the screenshots in `__tests__/visual/__screenshots__`, in light and dark, on desktop and mobile. It also compares a few of the Open Graph images that link previews show. It needs Docker, because the browser runs in Playwright's Linux image so that the screenshots match on every machine and in CI. The first run downloads that image, about 2.5 GB.

When a page changes on purpose, update the screenshots and commit them. The pull request then shows each image before and after.

```bash
pnpm test:visual --update-snapshots
```

After a failure, `pnpm exec playwright show-report` shows what differs. CI uploads the same report as an artifact.

### Types

`pnpm typecheck` checks the `.astro` files with `astro check`, then the TypeScript files with `tsrs`. `astro check` is the only user of the `typescript` package.
