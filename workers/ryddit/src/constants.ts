/**
 * User-Agent substrings used by link-preview crawlers. `bot` alone catches
 * Discordbot / Twitterbot / TelegramBot / Slackbot / LinkedInBot etc.; the
 * rest cover crawlers that don't include "bot".
 */
export const CRAWLER_PATTERNS = [
	'bot',
	'embedly',
	'facebookexternalhit',
	'iframely',
	'redditbot',
	'skypeuripreview',
	'slack',
	'steamchaturllookup',
	'telegram',
	'vkshare',
	'whatsapp',
] satisfies Array<string>;

/**
 * Browser-like headers, as fxreddit uses, to avoid Reddit's automated-client
 * heuristics. `raw_json=1` (added per request) makes Reddit return unescaped
 * JSON. v1 is unauthenticated by design — see `plans/architecture.md`.
 */
export const FETCH_HEADERS = {
	Accept: 'application/json, text/plain, */*',
	'Accept-Language': 'en-US,en;q=0.5',
	'User-Agent':
		'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
} satisfies Record<string, string>;

export const IMAGE_EXTENSION = /\.(?:gif|jpe?g|png|webp)$/i;

export const PERMALINK_PATTERN = /\/r\/([^/]+)\/comments\/([a-z0-9]+)/i;

export const REDDIT_BASE = 'https://www.reddit.com' satisfies string;

export const THEME_COLOR = '#FF4500' satisfies `#${string}`;
