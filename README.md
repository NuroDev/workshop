# site

🪴 My home on the internet

## 🧰 Built with

-   [Astro](https://astro.build)
-   [Tailwind CSS](https://tailwindcss.com)
-   [PNPM](https://pnpm.io)
-   [TypeScript](https://www.typescriptlang.org)
-   [Cloudflare](https://www.cloudflare.com)

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
├── .github/
├── .vscode/
├── public/
├── src/
│   ├── components/
│   ├── content/
│   ├── layouts/
│   ├── pages/
│   ├── styles/
│   ├── types/
│   └── utils/
├── .eslintrc.cjs
├── astro.config.ts
├── prettier.config.cjs
├── README.md
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page
is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put
any Astro/React/Vue/Svelte/Preact components.

The `src/content/` directory contains "collections" of related Markdown and MDX
documents. Use `getCollection()` to retrieve posts from `src/content/blog/`, and
type-check your frontmatter using an optional schema. See
[Astro's Content Collections docs](https://docs.astro.build/en/guides/content-collections/)
to learn more.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                    | Action                                           |
| :------------------------- | :----------------------------------------------- |
| `pnpm install`             | Installs dependencies                            |
| `pnpm run dev`             | Starts local dev server at `localhost:4321`      |
| `pnpm run build`           | Build your production site to `./dist/`          |
| `pnpm run preview`         | Preview your build locally, before deploying     |
| `pnpm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `pnpm run astro -- --help` | Get help using the Astro CLI                     |

## Credit

This theme is based off of the lovely
[Bear Blog](https://github.com/HermanMartinus/bearblog/).
