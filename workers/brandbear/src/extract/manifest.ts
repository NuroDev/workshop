import { fetchHtml } from '~/fetchers/http';
import type { LogoCandidate } from '~/lib/types';

interface ManifestIcon {
	sizes?: string;
	src: string;
	type?: string;
}

interface WebManifest {
	description?: string;
	icons?: ReadonlyArray<ManifestIcon>;
	name?: string;
	short_name?: string;
	theme_color?: string;
}

export interface ManifestResult {
	description: string | null;
	logos: Array<LogoCandidate>;
	name: string | null;
	themeColor: string | null;
}

/**
 * Fetch a web app manifest (when the homepage declares one) and pull out
 * branding metadata. Failures are silent — manifests are bonus signal.
 */
export async function extractManifest(
	manifestUrl: string,
	contactEmail: string,
): Promise<ManifestResult> {
	const empty: ManifestResult = {
		description: null,
		logos: [],
		name: null,
		themeColor: null,
	};

	const result = await fetchHtml(manifestUrl, { contactEmail });
	if (result.isErr()) return empty;

	let manifest: WebManifest;
	try {
		manifest = JSON.parse(result.value.body) as WebManifest;
	} catch {
		return empty;
	}

	const logos = new Array<LogoCandidate>();
	for (const icon of manifest.icons ?? []) {
		const sourceUrl = absolute(manifestUrl, icon.src);
		if (!sourceUrl) continue;

		logos.push({
			format: formatFromType(icon.type) ?? formatFromUrl(sourceUrl),
			height: null,
			kind: 'icon',
			sizesHint: icon.sizes ?? null,
			sourceUrl,
			width: null,
		});
	}

	return {
		description: manifest.description?.trim() ?? null,
		logos,
		name: (manifest.name ?? manifest.short_name)?.trim() ?? null,
		themeColor: normaliseHex(manifest.theme_color),
	};
}

function absolute(base: string, href: string): string | null {
	try {
		return new URL(href, base).toString();
	} catch {
		return null;
	}
}

function formatFromType(type: string | undefined): LogoCandidate['format'] {
	if (!type) return null;
	if (type.includes('svg')) return 'svg';
	if (type.includes('png')) return 'png';
	if (type.includes('webp')) return 'webp';
	if (type.includes('jpeg')) return 'jpg';
	return null;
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

function normaliseHex(input: string | undefined): string | null {
	if (!input) return null;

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

/**
 * Pull `<link rel="manifest" href="...">` from the raw HTML so we know whether
 * to follow up with a manifest fetch.
 */
export function findManifestLink(html: string, baseUrl: string): string | null {
	const matchA = html.match(
		/<link[^>]+rel=["']manifest["'][^>]*href=["']([^"']+)["']/i,
	);

	const matchB =
		matchA ?? html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']manifest["']/i);
	if (!matchB) return null;

	const href = matchB[1];
	if (!href) return null;

	try {
		return new URL(href, baseUrl).toString();
	} catch {
		return null;
	}
}
