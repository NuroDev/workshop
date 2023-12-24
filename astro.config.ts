import { defineConfig } from "astro/config";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";

import compress from "astro-compress";
import JSON5 from "json5";
import mdx from "@astrojs/mdx";
import robots from "astro-robots-txt";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import vercel from "@astrojs/vercel/static";

import { getSite } from "./src/utils/site";

// These themes are forked / downloaded from the official Tokyo night theme repository
// https://github.com/enkia/tokyo-night-vscode-theme/tree/master/themes
//
// However, the themse use JSON5 / JSONC (JSON with comments) which is not supported by
// by the standard JSON parser. So we use JSON5 to parse the json files.
const [shikiDarkTheme, shikiLightTheme] = await Promise.all([
  readFile("./public/shiki/tokyo-night-color-theme.json", "utf-8").then(
    JSON5.parse,
  ),
  readFile("./public/shiki/tokyo-night-light-color-theme.json", "utf-8").then(
    JSON5.parse,
  ),
]);

const enableVercel =
  import.meta.env.PROD && import.meta.env.VERCEL_ANALYTICS_ID;

// https://astro.build/config
export default defineConfig({
  adapter: vercel({
    speedInsights: { enabled: enableVercel },
    webAnalytics: { enabled: enableVercel },
  }),
  integrations: [
    mdx(),
    robots(),
    sitemap(),
    tailwind(),

    // Make sure this runs last to compress stuff after all other integrations
    compress(),
  ],
  markdown: {
    shikiConfig: {
      theme: shikiDarkTheme,
      experimentalThemes: {
        light: shikiLightTheme,
        dark: shikiDarkTheme,
      },
    },
    remarkPlugins: [
      // @TODO Move to a dedicated file with dedicated / correct types.
      function remarkModifiedAtTime() {
        return (_tree, file) => {
          const filePath = file.history[0];
          const modifiedAtBuffer = execSync(
            `git log -1 --pretty="format:%cI" "${filePath}"`,
          );
          // @ts-expect-error - `file` is not fully typed
          file.data.astro.frontmatter.lastModifiedAt = new Date(
            modifiedAtBuffer.toString(),
          );
        };
      },
    ],
    syntaxHighlight: "shiki",
  },
  site: getSite(),
});
