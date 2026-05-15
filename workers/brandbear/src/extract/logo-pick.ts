import type { LogoCandidate } from '~/lib/types';

/**
 * Score logo candidates and return them sorted best-first.
 *
 * Heuristic, intentionally simple:
 * - SVG wins everything (vector, scales cleanly).
 * - Otherwise, larger explicit `sizes` is better.
 * - `mark` and `symbol` kinds rank below `logo` and `icon`.
 * - Apple-touch-icons (kind=icon, format=png) rank above bare favicons.
 *
 * Returns up to `max` entries with duplicates (by sourceUrl) collapsed.
 */
export function pickLogos(
	candidates: ReadonlyArray<LogoCandidate>,
	max = 8,
): Array<LogoCandidate> {
	const seen = new Set<string>();
	const deduped = new Array<LogoCandidate>();
	for (const c of candidates) {
		if (seen.has(c.sourceUrl)) continue;
		seen.add(c.sourceUrl);
		deduped.push(c);
	}

	return [...deduped].sort((a, b) => score(b) - score(a)).slice(0, max);
}

function score(c: LogoCandidate): number {
	let s = 0;

	if (c.format === 'svg') s += 1000;
	else if (c.format === 'png') s += 200;
	else if (c.format === 'webp') s += 180;
	else if (c.format === 'jpg') s += 100;
	else if (c.format === 'ico') s += 50;

	if (c.kind === 'logo') s += 100;
	else if (c.kind === 'icon') s += 40;
	else if (c.kind === 'mark') s += 20;

	const largest = largestSize(c.sizesHint);
	if (largest) s += Math.min(largest, 1024) / 10;

	return s;
}

function largestSize(sizes: string | null): number | null {
	if (!sizes) return null;

	const tokens = sizes.toLowerCase().split(/\s+/);

	let largest = 0;
	for (const token of tokens) {
		if (token === 'any') return 9999;

		const dims = token.match(/^(\d+)x(\d+)$/);
		if (!dims) continue;

		const dim = Math.max(Number(dims[1]), Number(dims[2]));
		if (dim > largest) largest = dim;
	}

	return largest || null;
}
