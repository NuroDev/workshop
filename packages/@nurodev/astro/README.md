# @nurodev/astro

The content of [nuro.dev](https://nuro.dev): its posts, events, social links, icons, and site details. An Astro app that depends on this package gets all of them, so every design of the site shows the same content.

The package is private. It exports its source, so it has no build.

## Setup

```bash
pnpm install
```

To use the content in an Astro app, add `@nurodev/astro` to its dependencies as `workspace:*`. Then export the collections from the `src/content.config.ts` of the app.

```ts
export { collections } from '@nurodev/astro/content';
```

| Import                   | What it gives                                            |
| ------------------------ | -------------------------------------------------------- |
| `@nurodev/astro/content` | The `events`, `posts`, and `socialLinks` collections.    |
| `@nurodev/astro/icons`   | The `icons` map, from an icon name to its SVG component. |
| `@nurodev/astro/site`    | The title, description, URL, and owner of the site.      |

## Content

Each collection is a folder in `src/content`. `src/schemas/content.schema.ts` holds the schema of each one, and an entry that does not match its schema fails the build.

- **A post** is a Markdown file in `src/content/posts`, or a folder with an `index.md` when the post has images. The name of the file or folder is the slug of the post.
- **An event** is a JSON file in `src/content/events`, named after its date.
- **A social link** is a JSON file in `src/content/social-links`.

The `$schema` of a JSON entry points at a file that `astro sync` writes in `workers/site-classic/.astro`. An editor uses it to check the entry, and the build does not read it.

## Icons

A post, event or social link names its icon after a file in `src/icons`, such as `rocket` for `rocket.svg`. An unknown name fails the build. A new icon needs `currentColor` instead of a fixed colour, so that it shows in light and dark.

The icons come from [Nucleo](https://nucleoapp.com). They stay under the [Nucleo licence](https://nucleoapp.com/license), and the MIT licence of this repository does not cover them. To use them in your own project, get a Nucleo licence. The Nucleo licence allows up to 100 icons in public source files, so count the icons here and in `workers/site-classic/src/components/widget-icons.tsx` before you add one.

## Tests

```bash
pnpm test
```

The tests check the schemas, and that a post can use every icon.
