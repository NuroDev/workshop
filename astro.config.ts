import { defineConfig } from "astro/config";

import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import vercel from "@astrojs/vercel/serverless";

import { getSite } from "~/utils/site";

// https://astro.build/config
export default defineConfig({
  adapter: vercel({
    speedInsights: { enabled: true },
    webAnalytics: { enabled: true },
  }),
  integrations: [mdx(), sitemap(), tailwind()],
  output: "server",
  site: getSite(),
});
