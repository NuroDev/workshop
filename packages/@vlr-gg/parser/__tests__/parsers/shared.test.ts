import { describe, expect, it } from 'vite-plus/test';

import {
	normalizeText,
	normalizeUrl,
	parseDuration,
	parseEventDateRange,
	parseEventPrize,
	parseMatchStatus,
	parseVlrTimestamp,
} from '#/utils/shared.ts';

describe('normalizeUrl', () => {
	it('should prepend https: to protocol-relative URLs', () => {
		expect(normalizeUrl('//owcdn.net/img/abc.png')).toBe(
			'https://owcdn.net/img/abc.png',
		);
	});

	it('should prepend base URL to site-relative paths', () => {
		expect(normalizeUrl('/596426/some-match')).toBe(
			'https://www.vlr.gg/596426/some-match',
		);
	});

	it('should return absolute URLs unchanged', () => {
		expect(normalizeUrl('https://example.com/img.png')).toBe(
			'https://example.com/img.png',
		);
	});

	it('should return null for undefined', () => {
		expect(normalizeUrl(undefined)).toBeNull();
	});

	it('should return null for null', () => {
		expect(normalizeUrl(null)).toBeNull();
	});

	it('should return null for empty string', () => {
		expect(normalizeUrl('')).toBeNull();
	});
});

describe('parseDuration', () => {
	it('should parse MM:SS to total seconds', () => {
		expect(parseDuration('50:13')).toBe(3013);
	});

	it('should parse single-digit minutes', () => {
		expect(parseDuration('1:30')).toBe(90);
	});

	it('should parse zero duration', () => {
		expect(parseDuration('0:00')).toBe(0);
	});

	it('should return null for undefined', () => {
		expect(parseDuration(undefined)).toBeNull();
	});

	it('should return null for null', () => {
		expect(parseDuration(null)).toBeNull();
	});

	it('should return null for empty string', () => {
		expect(parseDuration('')).toBeNull();
	});

	it('should return null for invalid format', () => {
		expect(parseDuration('abc')).toBeNull();
		expect(parseDuration('12')).toBeNull();
		expect(parseDuration('12:34:56')).toBeNull();
	});

	it('should trim whitespace', () => {
		expect(parseDuration('  50:13  ')).toBe(3013);
	});
});

describe('normalizeText', () => {
	it('should collapse multiple spaces', () => {
		expect(normalizeText('hello    world')).toBe('hello world');
	});

	it('should trim leading and trailing whitespace', () => {
		expect(normalizeText('  hello  ')).toBe('hello');
	});

	it('should collapse newlines and tabs', () => {
		expect(normalizeText('hello\n\t\tworld')).toBe('hello world');
	});

	it('should return empty string for whitespace-only input', () => {
		expect(normalizeText('   ')).toBe('');
	});
});

describe('parseMatchStatus', () => {
	it('should return live for "live"', () => {
		expect(parseMatchStatus('live')).toBe('live');
	});

	it('should return completed for "final"', () => {
		expect(parseMatchStatus('final')).toBe('completed');
	});

	it('should return completed for "completed"', () => {
		expect(parseMatchStatus('completed')).toBe('completed');
	});

	it('should return upcoming for unknown text', () => {
		expect(parseMatchStatus('upcoming')).toBe('upcoming');
		expect(parseMatchStatus('TBD')).toBe('upcoming');
		expect(parseMatchStatus('')).toBe('upcoming');
	});

	it('should be case insensitive', () => {
		expect(parseMatchStatus('LIVE')).toBe('live');
		expect(parseMatchStatus('Final')).toBe('completed');
	});

	it('should trim whitespace', () => {
		expect(parseMatchStatus('  live  ')).toBe('live');
	});
});

describe('parseEventDateRange', () => {
	it('should parse detail format with full dates', () => {
		const result = parseEventDateRange('Jan 28, 2026 - Mar 30, 2026');
		expect('start' in result).toBe(true);
		if ('start' in result) {
			expect(result.start).toEqual(new Date('Jan 28, 2026'));
			expect(result.end).toEqual(new Date('Mar 30, 2026'));
		}
	});

	it('should parse list format with em-dash and no year', () => {
		const result = parseEventDateRange('Jan 28\u2014Mar 30');
		expect('start' in result).toBe(true);
		if ('start' in result) {
			expect(result.start).toBeInstanceOf(Date);
			expect(result.end).toBeInstanceOf(Date);
			expect(result.start.getMonth()).toBe(0); // Jan
			expect(result.start.getDate()).toBe(28);
			expect(result.end.getMonth()).toBe(2); // Mar
			expect(result.end.getDate()).toBe(30);
		}
	});

	it('should handle year boundary (end month < start month)', () => {
		const result = parseEventDateRange('Dec 15\u2014Jan 10');
		expect('start' in result).toBe(true);
		if ('start' in result) {
			const currentYear = new Date().getFullYear();
			expect(result.start.getFullYear()).toBe(currentYear);
			expect(result.end.getFullYear()).toBe(currentYear + 1);
			expect(result.start.getMonth()).toBe(11); // Dec
			expect(result.end.getMonth()).toBe(0); // Jan
		}
	});

	it('should fall back to raw for invalid detail format', () => {
		const result = parseEventDateRange('garbage - nonsense');
		expect('raw' in result).toBe(true);
		if ('raw' in result) {
			expect(result.raw).toBe('garbage - nonsense');
		}
	});

	it('should fall back to raw for single date with no separator', () => {
		const result = parseEventDateRange('Jan 28, 2026');
		expect('raw' in result).toBe(true);
		if ('raw' in result) {
			expect(result.raw).toBe('Jan 28, 2026');
		}
	});

	it('should fall back to raw for unrecognizable format', () => {
		const result = parseEventDateRange('TBD');
		expect('raw' in result).toBe(true);
		if ('raw' in result) {
			expect(result.raw).toBe('TBD');
		}
	});
});

describe('parseEventPrize', () => {
	it('should parse USD amount with dollar sign', () => {
		expect(parseEventPrize('$67,091')).toEqual({
			currency: 'USD',
			value: 67091,
		});
	});

	it('should parse USD amount with explicit code', () => {
		expect(parseEventPrize('$67,091 USD')).toEqual({
			currency: 'USD',
			value: 67091,
		});
	});

	it('should parse non-USD currency', () => {
		expect(parseEventPrize('405,000 BRL')).toEqual({
			currency: 'BRL',
			value: 405000,
		});
	});

	it('should parse dual-currency detail format', () => {
		expect(parseEventPrize('405,000 BRL ~ $67,091 USD')).toEqual({
			currency: 'USD',
			local: { currency: 'BRL', value: 405000 },
			value: 67091,
		});
	});

	it('should return TBD for case-insensitive TBD', () => {
		expect(parseEventPrize('TBD')).toBe('TBD');
		expect(parseEventPrize('tbd')).toBe('TBD');
		expect(parseEventPrize('  Tbd  ')).toBe('TBD');
	});

	it('should parse zero prize', () => {
		expect(parseEventPrize('$0')).toEqual({
			currency: 'USD',
			value: 0,
		});
	});

	it('should return raw for unrecognizable format', () => {
		expect(parseEventPrize('Free entry')).toEqual({ raw: 'Free entry' });
	});
});

describe('parseVlrTimestamp', () => {
	it('should convert EST (winter) timestamps to UTC (+5 hours)', () => {
		// January is always EST (UTC-5)
		expect(parseVlrTimestamp('2026-01-15 12:00:00')).toBe('2026-01-15T17:00:00.000Z');
	});

	it('should convert EDT (summer) timestamps to UTC (+4 hours)', () => {
		// July is always EDT (UTC-4)
		expect(parseVlrTimestamp('2026-07-15 12:00:00')).toBe('2026-07-15T16:00:00.000Z');
	});

	it('should handle the real VLR.gg match timestamp', () => {
		// March 7 is before DST (2nd Sunday of March), so EST applies
		expect(parseVlrTimestamp('2026-03-07 12:00:00')).toBe('2026-03-07T17:00:00.000Z');
	});

	it('should handle midnight Eastern time', () => {
		expect(parseVlrTimestamp('2026-01-15 00:00:00')).toBe('2026-01-15T05:00:00.000Z');
	});

	it('should handle late evening Eastern time rolling to next UTC day', () => {
		// 20:00 EST = 01:00 UTC next day
		expect(parseVlrTimestamp('2026-01-15 20:00:00')).toBe('2026-01-16T01:00:00.000Z');
	});

	it('should return undefined for undefined input', () => {
		expect(parseVlrTimestamp(undefined)).toBeUndefined();
	});

	it('should return undefined for empty string', () => {
		expect(parseVlrTimestamp('')).toBeUndefined();
	});

	it('should return undefined for invalid date string', () => {
		expect(parseVlrTimestamp('not-a-date')).toBeUndefined();
	});
});
