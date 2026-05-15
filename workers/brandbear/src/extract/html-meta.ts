import type { LogoCandidate, SocialKind } from '~/lib/types';

import { classifySocial } from './socials';

export interface HtmlMetaResult {
	description: string | null;
	logos: Array<LogoCandidate>;
	name: string | null;
	ogImage: string | null;
	socials: Array<{
		handle: string | null;
		kind: SocialKind;
		url: string;
	}>;
	themeColor: string | null;
	twitterImage: string | null;
}

/**
 * Stream the response body through HTMLRewriter, collecting brand-signal fields
 * out of `<head>` plus social anchors from the body. Returns a partial brand
 * shape; callers combine multiple extractor results.
 *
 * We resolve relative URLs against `baseUrl` so callers always see absolute
 * URLs.
 */
export async function extractHtmlMeta(
	html: string,
	baseUrl: string,
): Promise<HtmlMetaResult> {
	const result: HtmlMetaResult = {
		description: null,
		logos: [],
		name: null,
		ogImage: null,
		socials: [],
		themeColor: null,
		twitterImage: null,
	};

	const domainStem = stemFromUrl(baseUrl);
	const seenSocial = new Set<SocialKind>();
	let captureTitle = false;
	let titleBuffer = '';

	const rewriter = new HTMLRewriter()
		.on('title', {
			element(): void {
				captureTitle = true;
				titleBuffer = '';
			},
			text(text): void {
				if (captureTitle) titleBuffer += text.text;
				if (text.lastInTextNode) captureTitle = false;
			},
		})
		.on('meta', {
			element(element): void {
				const name = element.getAttribute('name')?.toLowerCase();
				const property = element.getAttribute('property')?.toLowerCase();
				const content = element.getAttribute('content');
				if (!content) return;

				if (property === 'og:site_name' && !result.name) {
					result.name = content.trim();
				} else if (property === 'og:title' && !result.name) {
					result.name = cleanTitle(content.trim(), domainStem);
				} else if (name === 'application-name' && !result.name) {
					result.name = content.trim();
				}

				if (
					(name === 'description' || property === 'og:description') &&
					!result.description
				) {
					result.description = content.trim();
				}

				if (name === 'theme-color') {
					result.themeColor = normaliseHex(content);
				}

				if (property === 'og:image' && !result.ogImage) {
					result.ogImage = absolute(baseUrl, content);
				}

				if (
					(name === 'twitter:image' || name === 'twitter:image:src') &&
					!result.twitterImage
				) {
					result.twitterImage = absolute(baseUrl, content);
				}
			},
		})
		.on('link', {
			element(element): void {
				const rel = element.getAttribute('rel')?.toLowerCase() ?? '';
				const href = element.getAttribute('href');
				if (!href) return;

				const absHref = absolute(baseUrl, href);
				if (!absHref) return;

				if (rel.includes('apple-touch-icon')) {
					result.logos.push({
						format: guessFormat(absHref),
						height: null,
						kind: 'icon',
						sizesHint: element.getAttribute('sizes'),
						sourceUrl: absHref,
						width: null,
					});
					return;
				}

				if (rel.includes('mask-icon')) {
					result.logos.push({
						format: guessFormat(absHref),
						height: null,
						kind: 'mark',
						sizesHint: null,
						sourceUrl: absHref,
						width: null,
					});
					return;
				}

				if (rel.split(/\s+/).some((r) => r === 'icon' || r === 'shortcut')) {
					result.logos.push({
						format: guessFormat(absHref),
						height: null,
						kind: 'icon',
						sizesHint: element.getAttribute('sizes'),
						sourceUrl: absHref,
						width: null,
					});
				}
			},
		})
		.on('a', {
			element(element): void {
				const href = element.getAttribute('href');
				if (!href) return;
				const abs = absolute(baseUrl, href);
				if (!abs) return;

				const classified = classifySocial(abs);
				if (!classified) return;
				if (seenSocial.has(classified.kind)) return;

				seenSocial.add(classified.kind);
				result.socials.push(classified);
			},
		});

	const response = new Response(html, {
		headers: {
			'content-type': 'text/html',
		},
	});

	// Drain the transformed stream so HTMLRewriter callbacks actually run.
	await rewriter.transform(response).arrayBuffer();

	if (!result.name && titleBuffer.trim()) {
		result.name = cleanTitle(titleBuffer.trim(), domainStem);
	}

	return result;
}

const TITLE_SEPARATOR_PATTERN = /\s*[|\\/–—•·»]\s*|\s+[-:]\s+/;
const GENERIC_PAGE_NAMES: ReadonlySet<string> = new Set([
	'home',
	'homepage',
	'index',
	'main',
	'welcome',
]);

/**
 * Split a `<title>` / `og:title` into segments and pick the one most likely to
 * be the brand name.
 *
 * Heuristic:
 *   1. If a segment contains the domain stem (e.g. "anthropic" in
 *      `anthropic.com`), prefer it. The brand name almost always echoes the
 *      domain, and a per-page title prefix never does.
 *   2. Otherwise drop generic page-name segments ("Home", "Welcome", etc.)
 *      and return the first survivor.
 *   3. Fall back to the raw title if we can't decide.
 *
 * Examples:
 *   "Home \\ Anthropic", "anthropic"  → "Anthropic"
 *   "Pricing | Stripe",  "stripe"     → "Stripe"
 *   "Stripe | Payments", "stripe"     → "Stripe"
 *   "Random thing",      "anything"   → "Random thing"
 */
function cleanTitle(raw: string, domainStem: string): string {
	const segments = raw
		.split(TITLE_SEPARATOR_PATTERN)
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
	if (segments.length <= 1) return raw;

	const stem = domainStem.toLowerCase();
	if (stem) {
		const stemMatch = segments.find((s) => s.toLowerCase().includes(stem));
		if (stemMatch) return stemMatch;
	}

	const filtered = segments.filter((s) => !GENERIC_PAGE_NAMES.has(s.toLowerCase()));
	return filtered[0] ?? segments[0] ?? raw;
}

function stemFromUrl(baseUrl: string): string {
	try {
		const host = new URL(baseUrl).hostname.replace(/^www\./, '').toLowerCase();
		const firstLabel = host.split('.')[0] ?? '';
		return firstLabel;
	} catch {
		return '';
	}
}

function absolute(base: string, href: string): string | null {
	try {
		return new URL(href, base).toString();
	} catch {
		return null;
	}
}

function guessFormat(url: string): LogoCandidate['format'] {
	const lower = url.toLowerCase().split(/[?#]/)[0] ?? '';
	if (lower.endsWith('.svg')) return 'svg';
	if (lower.endsWith('.png')) return 'png';
	if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'jpg';
	if (lower.endsWith('.webp')) return 'webp';
	if (lower.endsWith('.ico')) return 'ico';
	return null;
}

function normaliseHex(input: string): string | null {
	const trimmed = input.trim();

	if (/^#[\da-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
	if (/^#[\da-f]{3}$/i.test(trimmed)) {
		const r = trimmed[1];
		const g = trimmed[2];
		const b = trimmed[3];
		return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
	}

	return null;
}
