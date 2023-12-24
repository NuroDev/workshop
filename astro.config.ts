import { defineConfig } from "astro/config";

import mdx from "@astrojs/mdx";
import robots from "astro-robots-txt";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import vercel from "@astrojs/vercel/serverless";

import { getSite } from "./src/utils/site";

// https://astro.build/config
export default defineConfig({
  adapter: vercel({
    speedInsights: { enabled: true },
    webAnalytics: { enabled: true },
  }),
  integrations: [mdx(), robots(), sitemap(), tailwind()],
  output: "server",
  site: getSite(),
});
