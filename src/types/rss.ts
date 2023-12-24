import type { RSSFeedItem as AstroRSSFeedItem } from "@astrojs/rss";

export interface RSSFeedItem extends AstroRSSFeedItem {
  /**
   * The last time the content of the channel changed.
   */
  lastBuildDate: Date | undefined;
}
