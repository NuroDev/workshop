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

## Presence

The Music widget shows the track from the Discord presence that the [`discord-presence`](../discord-presence) Worker keeps. The Worker renders the home page on each request, so the first paint already shows the current presence. The browser then follows changes over a WebSocket at `/presence/<userId>`.

`site` reaches `discord-presence` through a service binding, so deploy that Worker first. When the presence cannot be read within a second, or that Worker is not running locally, the widget is idle.

Cloudflare applies `public/_headers` to static files only. The home page sends the same headers from `src/utils/security-headers.ts`, and a test keeps the two equal.

The Content-Security-Policy is in `astro.config.ts` instead, because Astro adds a hash for each inline script that hydrates the widgets. The dev server sends no policy, so check a change to it with `pnpm test:visual`. Astro does not officially support a policy together with `<ClientRouter />`, so one of those tests moves between pages.

## Theme

The site follows the colour scheme of the system until the visitor uses the toggle in the header. The toggle saves its choice in `localStorage`, under `theme`.

`src/scripts/theme.js` sets the `dark` class on `<html>`. `document.astro` writes the script into the `<head>` as it is, so that it runs before the first paint and a saved theme does not flash. Astro does not hash a script that it does not bundle, so `astro.config.ts` adds the hash of the file to the policy. For the same reason the script is plain JavaScript and imports nothing.

## Confetti

Confetti falls when a page opens on the site owner's birthday, which `site.config.ts` sets. It does not show when the visitor prefers reduced motion.

## Sounds

The toggle in the header turns on a click sound, which plays each time the visitor presses the mouse. The sounds start off. The toggle saves its choice in `localStorage`, under `sound-effects`.

`src/scripts/sound.ts` makes the sound with [`@web-kits/audio`](https://github.com/raphaelsalaja/audio). Astro bundles this script, so the policy needs no hash for it.

## Icons

A post, event or social link names its icon after a file in `src/icons`, such as `rocket` for `rocket.svg`. An unknown name fails the build. A new icon needs `currentColor` instead of a fixed colour, so that it shows in light and dark.

The icons are drawn on a grid of 18 px. `icon.astro` draws one 18 px wide, or 36 px wide with `size={36}`. Any size between those blurs its edges.

The icons in `src/icons` and `src/components/widget-icons.tsx` come from [Nucleo](https://nucleoapp.com). They stay under the [Nucleo licence](https://nucleoapp.com/license), and the MIT licence of this repository does not cover them. To use them in your own project, get a Nucleo licence. The Nucleo licence allows up to 100 icons in public source files, so count the icons in both places before you add one.

## Design system

Every page is one column of rows and cells that share 1 px rules, with square corners. The tokens and the shared styles are in `src/styles/global.css`. Each token changes with the theme, so a component needs no `dark:` variant. A test fails when a component names a palette colour, such as `gray-400`, or a `dark:` variant. The wave of the hero and the confetti are exempt, because they are decoration.

| Token            | Use it for                                                                         |
| ---------------- | ---------------------------------------------------------------------------------- |
| `surface`        | The page.                                                                          |
| `surface-muted`  | A hovered control or link, a code block, and a key.                                |
| `line`           | A border or a rule.                                                                |
| `ink-strong`     | A page heading.                                                                    |
| `ink`            | Text that leads, such as the title of a post, and the text of a hovered control.   |
| `ink-muted`      | All other text, and an icon. It passes WCAG AA on `surface`.                       |
| `accent`         | A link in a post, the focus outline, and selected text.                            |
| `accent-strong`  | A hovered link in a post.                                                          |
| `text-2xs`       | The date of a post or an event in a list, at 11 px. No other text is this small.   |
| `spacing-gutter` | The space beside the content of a row, as `px-gutter`: 24 px, and 40 px from `sm`. |

The shared styles are these utilities.

- `cell` is a square of 64 px, which is the height of the header, the footer and a bar. It centres what it holds, such as an icon.
- `control` is a link or a button that fills a cell or a row. It changes its background and text under the pointer.
- `heading` is the heading of a page: 30 px, semibold, and tightly tracked.
- `expander` opens and closes a `<details>` smoothly.
- `theme-icon-moon` and `theme-icon-sun` swap the two icons of the theme toggle.

No check enforces these rules.

- Draw a rule 1 px wide, in `line`. Two rows share one rule, so give a row a border on one side only.
- Keep corners square. Only an image in a post and a key are rounded.
- Give a hover style to a link only. An element that does not respond to a click must not change under the pointer.
- Do not style the focus outline. Every element gets the same one from `global.css`.

## Tests

```bash
pnpm test
```

The tests build the Worker, start it with `@cloudflare/test-server`, and send it requests.

### Screenshots

```bash
pnpm test:visual
```

This compares each page of the built site with the screenshots in `__tests__/visual/__screenshots__`, in light and dark, on desktop and mobile. It also compares a few of the Open Graph images that link previews show. It also checks that the widgets do not flicker when the live presence arrives, and that the toggles in the header keep their choices. It needs Docker, because the browser runs in Playwright's Linux image so that the screenshots match on every machine and in CI. The first run downloads that image, about 2.5 GB.

When a page changes on purpose, update the screenshots and commit them. The pull request then shows each image before and after.

```bash
pnpm test:visual --update-snapshots
```

After a failure, `pnpm exec playwright show-report` shows what differs. CI uploads the same report as an artifact.

### Types

`pnpm typecheck` checks the `.astro` files with `astro check`, then the TypeScript files with `tsrs`. `astro check` is the only user of the `typescript` package.
