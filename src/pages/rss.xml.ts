import rss from "@astrojs/rss";
import { getCollection } from "astro:content";

import { SITE_DESCRIPTION, SITE_TITLE } from "~/constants";

import type { APIRoute } from "astro";

import type { RSSFeedItem } from "~/types/rss";

export const GET: APIRoute = async (context) => {
  const posts = await getCollection("notes");

  return rss({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    site: context.site as URL,
    items: posts
      .filter((post) => !post.data.draft)
      .map(
        (post): RSSFeedItem => ({
          description: post.data.description,
          lastBuildDate: post.data.updatedAt,
          link: `/note/${post.slug}/`,
          pubDate: post.data.createdAt,
          title: post.data.title,
        }),
      ),
  });
};
