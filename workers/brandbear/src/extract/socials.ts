import type { BrandSocial, SocialKind } from '~/lib/types';

interface Matcher {
	handle: (url: URL) => string | null;
	hosts: ReadonlyArray<string>;
	kind: SocialKind;
}

const MATCHERS = [
	{
		handle: (url) => firstSegment(url),
		hosts: ['twitter.com', 'x.com'],
		kind: 'twitter',
	},
	{
		handle: (url) => firstSegment(url),
		hosts: ['github.com'],
		kind: 'github',
	},
	{
		handle: (url) => {
			const seg = firstSegment(url);
			const next = secondSegment(url);
			// /company/<name> or /in/<name>
			if (seg === 'company' || seg === 'in' || seg === 'school') return next;
			return seg;
		},
		hosts: ['linkedin.com'],
		kind: 'linkedin',
	},
	{
		handle: (url) => {
			const seg = firstSegment(url);
			if (seg?.startsWith('@')) return seg.slice(1);
			if (seg === 'c' || seg === 'user' || seg === 'channel')
				return secondSegment(url);
			return seg;
		},
		hosts: ['youtube.com', 'youtu.be'],
		kind: 'youtube',
	},
	{
		handle: (url) => firstSegment(url),
		hosts: ['instagram.com'],
		kind: 'instagram',
	},
	{
		handle: (url) => firstSegment(url),
		hosts: ['facebook.com', 'fb.com'],
		kind: 'facebook',
	},
	{
		handle: (url) => {
			const seg = firstSegment(url);
			return seg?.startsWith('@') ? seg.slice(1) : seg;
		},
		hosts: ['tiktok.com'],
		kind: 'tiktok',
	},
	{
		handle: (url) => firstSegment(url),
		hosts: ['bsky.app'],
		kind: 'bluesky',
	},
	{
		handle: (url) => firstSegment(url),
		hosts: ['mastodon.social', 'mastodon.online', 'fosstodon.org'],
		kind: 'mastodon',
	},
	{
		handle: (url) => firstSegment(url),
		hosts: ['discord.gg', 'discord.com'],
		kind: 'discord',
	},
] satisfies Array<Matcher>;

/**
 * Detect which social platform a URL belongs to and extract the handle.
 *
 * Matches against a hand-curated list of host → platform mappings, then runs
 * a per-platform handle extractor over the path. Returns `null` for hosts we
 * don't recognise, for share/intent URLs, or for inputs that don't parse.
 *
 * @param rawUrl - Absolute URL, typically from an `<a href>` or JSON-LD
 *   `sameAs` entry.
 * @returns A `BrandSocial` (kind, url, handle) or `null` if not a recognised
 *   social profile.
 */
export function classifySocial(rawUrl: string): BrandSocial | null {
	let url: URL;
	try {
		url = new URL(rawUrl);
	} catch {
		return null;
	}

	const host = url.hostname.replace(/^www\./, '').toLowerCase();
	const matcher = MATCHERS.find((m) => m.hosts.includes(host));
	if (!matcher) return null;

	const handle = matcher.handle(url);
	if (!handle) return null;

	// Reject obvious non-profile URLs (search, share, etc).
	if (['intent', 'search', 'share', 'sharer'].includes(handle.toLowerCase())) {
		return null;
	}

	return {
		handle,
		kind: matcher.kind,
		url: rawUrl,
	};
}

function firstSegment(url: URL): string | null {
	const segments = url.pathname.split('/').filter(Boolean);
	return segments[0] ?? null;
}

function secondSegment(url: URL): string | null {
	const segments = url.pathname.split('/').filter(Boolean);
	return segments[1] ?? null;
}
