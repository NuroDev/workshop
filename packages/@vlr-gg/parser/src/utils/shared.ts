import { BASE_URL } from '@vlr-gg/vlr-client/constants';
import type { Element } from 'domhandler';

import type { EventDateRange, EventPrize, EventStatus } from '#/types/events.ts';
import { extractIdFromUrl, getAttribute } from '#/utils/dom.ts';

/**
 * Normalizes a URL to an absolute form.
 *
 * - Protocol-relative (`//owcdn.net/...`) becomes `https://owcdn.net/...`
 * - Site-relative (`/596426/...`) becomes `https://www.vlr.gg/596426/...`
 * - Already absolute stays unchanged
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
 * @param str - The duration string (for example, `"50:13"`).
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
	return text.replaceAll(/\s+/g, ' ').trim();
}

/**
 * Converts a VLR.gg `data-utc-ts` timestamp to a UTC ISO 8601 string.
 *
 * Despite the attribute name, VLR.gg stores timestamps in US Eastern time
 * (`America/New_York`). This function determines the correct UTC offset
 * (EST = UTC-5, EDT = UTC-4) and returns the true UTC time.
 *
 * @param raw - The raw timestamp string (for example, `"2026-03-07 12:00:00"`).
 *
 * @returns An ISO 8601 UTC string, or `undefined` if the input is empty.
 */
export function parseVlrTimestamp(raw: string | undefined): string | undefined {
	if (!raw) return undefined;

	// Try EST (UTC-5) first
	const isoEST = `${raw.replace(' ', 'T')}-05:00`;
	const dateEST = new Date(isoEST);
	if (Number.isNaN(dateEST.getTime())) return undefined;

	// Verify the hour in `America/New_York` matches the original
	const formatter = new Intl.DateTimeFormat('en-US', {
		hour: 'numeric',
		hour12: false,
		timeZone: 'America/New_York',
	});

	const hourInEastern = Number.parseInt(formatter.format(dateEST), 10);
	const originalHour = Number.parseInt(raw.split(' ')[1] ?? '', 10);
	if (hourInEastern !== originalHour) {
		// EDT (UTC-4) applies instead
		const isoEDT = `${raw.replace(' ', 'T')}-04:00`;
		return new Date(isoEDT).toISOString();
	}

	return dateEST.toISOString();
}

/**
 * Parses a VLR.gg event status string into a normalized status value.
 *
 * @param text - The raw status text (for example, `'ongoing'`, `'completed'`).
 *
 * @returns One of `'upcoming'`, `'ongoing'`, or `'completed'`.
 */
export function parseEventStatus(text: string): EventStatus {
	const lower = text.toLowerCase().trim();
	if (lower === 'ongoing') return 'ongoing';
	if (lower === 'completed') return 'completed';
	return 'upcoming';
}

/**
 * Extracts a region code from a VLR.gg flag element.
 *
 * Flag elements use the pattern `<i class="flag mod-{code}">` where
 * `{code}` is a two-letter region/country code (for example, `"br"`, `"us"`).
 *
 * @param el - The flag element, or `null`.
 *
 * @returns The extracted region code, or `null` if not found.
 */
export function extractRegionFromFlag(el: Element | null): string | null {
	if (!el) return null;
	const className = getAttribute(el, 'class') ?? '';
	const match = className.match(/\bmod-([\w]+)\b/);
	return match?.[1] ?? null;
}

/**
 * Parses a raw date range string into an {@link EventDateRange}.
 *
 * Handles two formats:
 * - Detail format: `"Jan 28, 2026 - Mar 30, 2026"` (space-dash-space separator)
 * - List format: `"Jan 28—Mar 30"` (em-dash separator, year inferred from current date)
 *
 * Falls back to `{ raw }` when the format is unrecognizable.
 *
 * @param raw - The raw date range string.
 *
 * @returns A parsed {@link EventDateRange}.
 */
export function parseEventDateRange(raw: string): EventDateRange {
	// Detail format: "Jan 28, 2026 - Mar 30, 2026"
	if (raw.includes(' - ')) {
		const parts = raw.split(' - ');
		if (parts.length === 2 && parts[0] && parts[1]) {
			const start = new Date(parts[0].trim());
			const end = new Date(parts[1].trim());
			if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
				return { end, start };
			}
		}
		return { raw };
	}

	// List format: "Jan 28—Mar 30" (em-dash, no year)
	if (raw.includes('\u2014')) {
		const parts = raw.split('\u2014');
		if (parts.length === 2 && parts[0] && parts[1]) {
			const currentYear = new Date().getFullYear();
			const start = new Date(`${parts[0].trim()}, ${currentYear}`);
			const end = new Date(`${parts[1].trim()}, ${currentYear}`);

			if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
				// Handle year boundary: if end month < start month, end is next year
				if (end.getMonth() < start.getMonth()) {
					end.setFullYear(currentYear + 1);
				}
				return { end, start };
			}
		}
		return { raw };
	}

	return { raw };
}

/**
 * Parses a single currency amount string like `"$67,091"` or `"405,000 BRL"`.
 *
 * @returns An object with `currency` and `value`, or `null` if unrecognizable.
 */
function parseCurrencyAmount(str: string): { currency: string; value: number } | null {
	const trimmed = str.trim();
	const match = trimmed.match(/^\$?([\d,]+)\s*([A-Z]{3})?$/);
	if (!match?.[1]) return null;

	const hasDollarSign = trimmed.startsWith('$');
	const value = Number(match[1].replaceAll(',', ''));
	const currency = match[2] ?? (hasDollarSign ? 'USD' : null);

	if (currency === null || Number.isNaN(value)) return null;

	return { currency, value };
}

/**
 * Parses a raw prize string into a structured {@link EventPrize}.
 *
 * Handles formats:
 * - `"TBD"` becomes `'TBD'`
 * - `"$67,091"` becomes `{ currency: 'USD', value: 67091 }`
 * - `"405,000 BRL ~ $67,091 USD"` becomes `{ currency: 'USD', value: 67091, local: { currency: 'BRL', value: 405000 } }`
 * - Unrecognizable text becomes `{ raw: "..." }`
 *
 * @param raw - The raw prize text.
 *
 * @returns A parsed {@link EventPrize}.
 */
export function parseEventPrize(raw: string): EventPrize {
	const trimmed = raw.trim();

	if (trimmed.toLowerCase() === 'tbd') return 'TBD';

	// Dual-currency format: "405,000 BRL ~ $67,091 USD"
	if (trimmed.includes(' ~ ')) {
		const parts = trimmed.split(' ~ ');
		if (parts.length === 2 && parts[0] && parts[1]) {
			const left = parseCurrencyAmount(parts[0]);
			const right = parseCurrencyAmount(parts[1]);

			if (left && right) {
				// The side with USD becomes the primary
				const leftIsUsd =
					parts[0].trim().startsWith('$') || left.currency === 'USD';
				const rightIsUsd =
					parts[1].trim().startsWith('$') || right.currency === 'USD';

				if (rightIsUsd) {
					return { currency: right.currency, local: left, value: right.value };
				}
				if (leftIsUsd) {
					return { currency: left.currency, local: right, value: left.value };
				}
				// Neither is USD, so the first is primary
				return { currency: left.currency, local: right, value: left.value };
			}

			// Only one side parsed
			if (left) return { currency: left.currency, value: left.value };
			if (right) return { currency: right.currency, value: right.value };

			return { raw: trimmed };
		}
	}

	// Single currency format
	const parsed = parseCurrencyAmount(trimmed);
	if (parsed) return { currency: parsed.currency, value: parsed.value };

	return { raw: trimmed };
}

/**
 * Parses a VLR.gg match status string into a normalized status value.
 *
 * @param text - The raw status text (for example, `'live'`, `'final'`).
 *
 * @returns One of `'upcoming'`, `'live'`, or `'completed'`.
 */
export function parseMatchStatus(text: string): 'upcoming' | 'live' | 'completed' {
	const lower = text.toLowerCase().trim();
	if (lower === 'live') return 'live';
	if (lower === 'final' || lower === 'completed') return 'completed';
	return 'upcoming';
}
