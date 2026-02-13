import type { Element } from 'domhandler';

import { extractIdFromUrl, getAttribute } from '~/dom';

/** Maps VLR.gg region abbreviation codes to their full display names. */
export const REGION_MAP: Record<string, string> = {
	apac: 'Asia Pacific',
	br: 'Brazil',
	cn: 'China',
	eu: 'Europe',
	gc: 'Game Changers',
	jp: 'Japan',
	kr: 'Korea',
	la: 'Latin America',
	las: 'Latin America South',
	latam: 'Latin America',
	mena: 'Middle East & North Africa',
	na: 'North America',
	oce: 'Oceania',
	sea: 'Southeast Asia',
};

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

/**
 * Parses a VLR.gg event status string into a normalized status value.
 *
 * @param text - The raw status text (e.g. `'ongoing'`, `'completed'`).
 *
 * @returns One of `'upcoming'`, `'ongoing'`, or `'completed'`.
 */
export function parseEventStatus(text: string): 'upcoming' | 'ongoing' | 'completed' {
	const lower = text.toLowerCase().trim();
	if (lower === 'ongoing' || lower === 'live') return 'ongoing';
	if (lower === 'completed') return 'completed';
	return 'upcoming';
}
