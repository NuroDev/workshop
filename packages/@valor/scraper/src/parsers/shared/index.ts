import type { Element } from 'domhandler';
import {
	extractIdFromUrl,
	getAttribute,
	getText,
	parseNumber,
	querySelector,
} from '../../dom';

/** Map VLR.gg region abbreviations to full names. */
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

/** Extract a numeric VLR ID from an anchor element's href. */
export function extractIdFromAnchor(el: Element): number | null {
	const href = getAttribute(el, 'href');
	if (!href) return null;
	return extractIdFromUrl(href);
}

/**
 * Normalize whitespace in a string: collapse runs of
 * whitespace to a single space and trim.
 */
export function normalizeText(text: string): string {
	return text.replace(/\s+/g, ' ').trim();
}

/** Parse a VLR.gg status string to our status enum. */
export function parseMatchStatus(text: string): 'upcoming' | 'live' | 'completed' {
	const lower = text.toLowerCase().trim();
	if (lower === 'live') return 'live';
	if (lower === 'final' || lower === 'completed') return 'completed';
	return 'upcoming';
}

/** Parse an event status string. */
export function parseEventStatus(text: string): 'upcoming' | 'ongoing' | 'completed' {
	const lower = text.toLowerCase().trim();
	if (lower === 'ongoing' || lower === 'live') return 'ongoing';
	if (lower === 'completed') return 'completed';
	return 'upcoming';
}
