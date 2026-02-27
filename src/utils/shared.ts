import { BASE_URL } from '@valor/vlr-client/constants';
import type { Element } from 'domhandler';
import { extractIdFromUrl, getAttribute } from '~/utils/dom';

/**
 * Normalizes a URL to an absolute form.
 *
 * - Protocol-relative (`//owcdn.net/...`) → `https://owcdn.net/...`
 * - Site-relative (`/596426/...`) → `https://www.vlr.gg/596426/...`
 * - Already absolute → unchanged
 *
 * @param url - The raw URL string to normalize.
 *
 * @returns The absolute URL, or `undefined` if the input is empty.
 */
export function normalizeUrl(url: string | undefined | null): string | null {
	if (!url) return null;
	if (url.startsWith('//')) return `https:${url}`;
	if (url.startsWith('/')) return `${BASE_URL}${url}`;
	return url;
}

/**
 * Parses a duration string in `MM:SS` format to total seconds.
 *
 * @param str - The duration string (e.g. `"50:13"`).
 *
 * @returns The total seconds, or `undefined` if the input is invalid.
 */
export function parseDuration(str: string | undefined | null): number | null {
	if (!str) return null;

	const match = str.trim().match(/^(\d+):(\d+)$/);
	if (!match?.[1] || !match[2]) return null;

	return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

/**
 * Extracts a numeric VLR ID from an anchor element's `href` attribute.
 *
 * @param el - The anchor {@link Element} to extract from.
 *
 * @returns The parsed numeric ID, or `null` if the href is missing or has no ID.
 */
export function extractIdFromAnchor(el: Element): number | null {
	const href = getAttribute(el, 'href');
	if (!href) return null;
	return extractIdFromUrl(href);
}

/**
 * Normalizes whitespace in a string by collapsing runs of
 * whitespace to a single space and trimming.
 *
 * @param text - The raw text to normalize.
 *
 * @returns The cleaned string.
 */
export function normalizeText(text: string): string {
	return text.replace(/\s+/g, ' ').trim();
}

/**
 * Parses a VLR.gg match status string into a normalized status value.
 *
 * @param text - The raw status text (e.g. `'live'`, `'final'`).
 *
 * @returns One of `'upcoming'`, `'live'`, or `'completed'`.
 */
export function parseMatchStatus(text: string): 'upcoming' | 'live' | 'completed' {
	const lower = text.toLowerCase().trim();
	if (lower === 'live') return 'live';
	if (lower === 'final' || lower === 'completed') return 'completed';
	return 'upcoming';
}
