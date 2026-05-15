import { Result } from 'better-result';
import { fetchHtml, type FetchError } from '~/fetchers/http';
import { homepageUrl } from '~/lib/domain';
import type { BrandResponse, LogoCandidate, Quality } from '~/lib/types';

import { extractHtmlMeta } from './html-meta';
import { extractJsonLd } from './jsonld';
import { pickLogos } from './logo-pick';
import { extractManifest, findManifestLink } from './manifest';

/**
 * Errors `runStaticExtraction` can return. Currently just the fetcher's tagged
 * error union — any extractor parse failures are best-effort (silent fallback
 * to a sparser brand profile), so we don't surface them here.
 */
export type StaticExtractError = FetchError;

/**
 * Run the static (no Browser Rendering, no AI) extraction pipeline against a
 * canonical domain.
 *
 * This is the v1 fast-path: synchronous, fetch + HTMLRewriter only. Returns a
 * complete `BrandResponse` ready to persist and cache. Asset URLs in the
 * response point at the *source* URLs — uploading to R2 and rewriting to our
 * own URLs happens in `routes/brands.ts` so this function stays pure and
 * easy to test.
 */
export async function runStaticExtraction(
	domain: string,
	options: { contactEmail: string },
): Promise<Result<BrandResponse, StaticExtractError>> {
	const homepage = homepageUrl(domain);

	const fetchResult = await fetchHtml(homepage, options);
	if (fetchResult.isErr()) return Result.err(fetchResult.error);

	const baseUrl = fetchResult.value.finalUrl || homepage;
	const html = fetchResult.value.body;

	const meta = await extractHtmlMeta(html, baseUrl);
	const jsonLd = extractJsonLd(html, baseUrl);

	const manifestUrl = findManifestLink(html, baseUrl);
	const manifest = manifestUrl
		? await extractManifest(manifestUrl, options.contactEmail)
		: {
				description: null,
				logos: [],
				name: null,
				themeColor: null,
			};

	const candidates = new Array<LogoCandidate>(...meta.logos, ...manifest.logos);

	if (jsonLd.logoUrl) {
		candidates.unshift({
			format: null,
			height: null,
			kind: 'logo',
			sizesHint: null,
			sourceUrl: jsonLd.logoUrl,
			width: null,
		});
	}

	// OG / Twitter card images are often the only logo signal on sites that
	// don't declare an explicit icon `<link>` — push them in as logo
	// candidates so `pickLogos` can score them alongside everything else.
	for (const url of [meta.ogImage, meta.twitterImage]) {
		if (!url) continue;
		candidates.push({
			format: formatFromUrl(url),
			height: null,
			kind: 'logo',
			sizesHint: null,
			sourceUrl: url,
			width: null,
		});
	}

	const logos = pickLogos(candidates);
	const themeColor = manifest.themeColor ?? meta.themeColor ?? null;
	const name = jsonLd.name ?? meta.name ?? manifest.name ?? null;
	const description =
		jsonLd.description ?? meta.description ?? manifest.description ?? null;

	const socialByKind = new Map<string, BrandResponse['socials'][number]>();
	for (const s of [...jsonLd.socials, ...meta.socials]) {
		if (!socialByKind.has(s.kind)) socialByKind.set(s.kind, s);
	}

	const response: BrandResponse = {
		colors: {
			palette: [],
			primary: null,
			themeColor,
		},
		description,
		domain,
		extractedAt: new Date().toISOString(),
		fonts: [],
		logos: logos.map((c) => ({
			format: c.format ?? 'png',
			height: c.height,
			kind: c.kind,
			sourceUrl: c.sourceUrl,
			theme: null,
			url: c.sourceUrl,
			width: c.width,
		})),
		name,
		quality: scoreQuality({ description, logos, name }),
		socials: Array.from(socialByKind.values()),
		source: 'fresh',
	};

	return Result.ok(response);
}

function formatFromUrl(url: string): LogoCandidate['format'] {
	const lower = url.toLowerCase().split(/[?#]/)[0] ?? '';
	if (lower.endsWith('.svg')) return 'svg';
	if (lower.endsWith('.png')) return 'png';
	if (lower.endsWith('.webp')) return 'webp';
	if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'jpg';
	if (lower.endsWith('.ico')) return 'ico';
	return null;
}

function scoreQuality(args: {
	description: string | null;
	logos: ReadonlyArray<LogoCandidate>;
	name: string | null;
}): Quality {
	let points = 0;
	if (args.name) points += 2;
	if (args.description) points += 1;
	if (args.logos.some((l) => l.format === 'svg')) points += 3;
	else if (args.logos.length > 0) points += 1;

	if (points >= 5) return 'high';
	if (points >= 2) return 'medium';
	return 'low';
}
