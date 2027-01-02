# @workers/site-classic

The classic design of the personal website at [nuro.dev](https://nuro.dev), built with [Astro](https://astro.build) and served by a Worker. The [Cloudflare adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) supplies the Worker's entrypoint and its assets binding, so `cloudflare.config.ts` names neither.

This Worker has no domain. The gateway, [`workers/site`](../site), holds the domain and forwards requests here over a service binding. The built assets are under `/_design/classic/`, so that the gateway can tell whose they are.

## Setup

```bash
pnpm install
```

The Worker has no secrets.

## Local development

To work on this design alone, start the dev server from this folder. It listens on http://localhost:4321.

```bash
pnpm dev
```

Build the Worker, then serve the build.

```bash
pnpm build
pnpm preview
```

To see the design through the gateway, as a visitor does, run `pnpm preview` in [`workers/site`](../site). It serves the built Workers, so run it again after a change.

`astro dev` and `astro preview` run in the background when they detect an AI agent. Set `ASTRO_DEV_BACKGROUND` or `ASTRO_PREVIEW_BACKGROUND` to any value to turn that detection off and keep the server in the foreground.

## Presence

The Music widget shows the track from the Discord presence that the [`discord-presence`](../discord-presence) Worker keeps. The Worker renders the home page on each request, so the first paint already shows the current presence. The browser then follows changes over a WebSocket at `/presence/<userId>`.

`site-classic` reaches `discord-presence` through a service binding, so deploy that Worker first. When the presence cannot be read within a second, or that Worker is not running locally, the widget is idle.

Cloudflare applies `public/_headers` to static files only. The home page sends the same headers from `src/utils/security-headers.ts`, and a test keeps the two equal.

The Content-Security-Policy is in `astro.config.ts` instead, because Astro adds a hash for each inline script that hydrates the widgets. The dev server sends no policy, so check a change to it with `pnpm test:visual`. Astro does not officially support a policy together with `<ClientRouter />`, so one of those tests moves between pages.

## Meteors and confetti

Every visitor sees the same meteors at the same moment, without a server. A new wave starts every 8 seconds, and its number since the Unix epoch seeds the random positions, so all browsers with a correct clock agree. A page that opens during a wave joins it partway.

Confetti falls when a page opens on the site owner's birthday, which [`@nurodev/astro`](../../packages/@nurodev/astro) sets in `site.config.ts`. Neither effect shows when the visitor prefers reduced motion.

## Icons

`icon.astro` draws an icon from [`@nurodev/astro`](../../packages/@nurodev/astro#icons) by its name, such as `rocket`. The icons are drawn on a grid of 18 px. `icon.astro` draws one 18 px wide, or 36 px wide with `size={36}`. Any size between those blurs its edges.

The icons in `src/components/widget-icons.tsx` come from [Nucleo](https://nucleoapp.com), as the icons of that package do. They stay under the [Nucleo licence](https://nucleoapp.com/license), and the MIT licence of this repository does not cover them. To use them in your own project, get a Nucleo licence. The Nucleo licence allows up to 100 icons in public source files, so count the icons in both places before you add one.

## Fonts

The build loads Inter from `src/assets/fonts`, so it makes no request to a font API. The files are the latin subset of [`@fontsource/inter`](https://www.npmjs.com/package/@fontsource/inter) 6.0.3. They stay under the SIL Open Font License in `src/assets/fonts/LICENSE`, and the MIT licence of this repository does not cover them.

## Design system

The tokens and the shared styles are in `src/styles/global.css`. Each token changes with the colour scheme, so a component needs no `dark:` variant. A test fails when a component names a palette colour, such as `gray-400`, or a `dark:` variant.

| Token            | Use it for                                                                            |
| ---------------- | ------------------------------------------------------------------------------------- |
| `surface`        | The page, a card, and a control.                                                      |
| `surface-muted`  | A hovered control, a code block, and a key.                                           |
| `line`           | A border or a rule.                                                                   |
| `line-strong`    | The border of a hovered control, and of anything on `surface-muted`.                  |
| `ink-strong`     | A page heading.                                                                       |
| `ink`            | Text that leads, such as a card title, and the text of a hovered link.                |
| `ink-muted`      | All other text. It passes WCAG AA on `surface`.                                       |
| `accent`         | A link in a post, the focus outline, and selected text.                               |
| `accent-strong`  | A hovered link in a post.                                                             |
| `text-2xs`       | The idle note of the Music widget, at 11 px. No other text is this small.             |
| `spacing-gutter` | The space beside a page, as `px-gutter`: 16 px, 24 px from `sm`, and 32 px from `lg`. |

The shared styles are five utilities.

- `card` draws a bordered box. It pads its content by 8 px, and by 20 px at the top to clear its `card-title`. A card that holds one row, such as Music, adds `pb-5`, so that the row sits in the middle.
- `card-title` is the label on the top border of a card.
- `card-capped` makes a card as tall as its row from `md`, and scrolls what does not fit. The other cards in the row set that height. Below `md` the card grows, so that a phone scrolls the page only.
- `heading` is the heading of a page: 36 px, semibold, and tightly tracked. A post makes it 48 px from `sm`.
- `control` is a link with a border in both colour schemes. One that stands alone, such as the back link, is 40 px tall.

No check enforces these rules.

- Draw the border of a box, and a rule, 2 px wide. Only a key is thinner.
- Round a container, such as a card, a code block or an image, with `rounded-xl`. Round a control with `rounded-md`. Round a label or an avatar with `rounded-full`.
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

This compares each page of the built site with the screenshots in `__tests__/visual/__screenshots__`, in light and dark, on desktop and mobile. It also compares a few of the Open Graph images that link previews show. It also checks that the widgets do not flicker when the live presence arrives. It needs Docker, because the browser runs in Playwright's Linux image so that the screenshots match on every machine and in CI. The first run downloads that image, about 2.5 GB.

When a page changes on purpose, update the screenshots and commit them. The pull request then shows each image before and after.

```bash
pnpm test:visual --update-snapshots
```

After a failure, `pnpm exec playwright show-report` shows what differs. CI uploads the same report as an artifact.

### Types

`pnpm typecheck` checks the `.astro` files with `astro check`, then the TypeScript files with `tsrs`. `astro check` is the only user of the `typescript` package.
