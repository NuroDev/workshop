import { describe, expect, it } from 'vite-plus/test';

import { BIRTHDAY } from '#/constants.ts';
import { isBirthday } from '#/utils/birthday.ts';
import type { BirthdayDate } from '#/utils/birthday.ts';

// Dates are built with the numeric constructor (`new Date(year, monthIndex, day)`),
// which is 0-based in the month position and interpreted in local time. This avoids
// the UTC-parsing timezone drift you get from ISO strings.
const AUG_9: BirthdayDate = { day: 9, month: 8 };

describe('isBirthday', () => {
	it('returns true when both month and day match', () => {
		expect(isBirthday(new Date(2026, 7, 9), AUG_9)).toBe(true);
	});

	it('is year-agnostic', () => {
		expect(isBirthday(new Date(2025, 7, 9), AUG_9)).toBe(true);
		expect(isBirthday(new Date(2031, 7, 9), AUG_9)).toBe(true);
	});

	it('is time-of-day-agnostic', () => {
		expect(isBirthday(new Date(2026, 7, 9, 23, 59, 59), AUG_9)).toBe(true);
		expect(isBirthday(new Date(2026, 7, 8, 23, 59, 59), AUG_9)).toBe(false);
	});

	it('returns false when only the month matches', () => {
		expect(isBirthday(new Date(2026, 7, 10), AUG_9)).toBe(false);
	});

	it('returns false when only the day matches', () => {
		expect(isBirthday(new Date(2026, 6, 9), AUG_9)).toBe(false);
	});

	it('guards against month off-by-one (September 9 is not August 9)', () => {
		// new Date(2026, 8, 9) is September 9 (month index 8). Against a 1-based
		// month of 8 (August) this must be false, proving the getMonth() + 1 shift.
		expect(isBirthday(new Date(2026, 8, 9), AUG_9)).toBe(false);
	});

	describe('year boundaries', () => {
		const NEW_YEARS_DAY: BirthdayDate = { day: 1, month: 1 };
		const NEW_YEARS_EVE: BirthdayDate = { day: 31, month: 12 };

		it('matches January 1 and rejects the adjacent day across the year boundary', () => {
			expect(isBirthday(new Date(2026, 0, 1), NEW_YEARS_DAY)).toBe(true);
			// December 31 of the prior year is the adjacent day and must not match.
			expect(isBirthday(new Date(2025, 11, 31), NEW_YEARS_DAY)).toBe(false);
			// January 2 is the other adjacent day.
			expect(isBirthday(new Date(2026, 0, 2), NEW_YEARS_DAY)).toBe(false);
		});

		it('matches December 31 and rejects the adjacent day across the year boundary', () => {
			expect(isBirthday(new Date(2026, 11, 31), NEW_YEARS_EVE)).toBe(true);
			// January 1 of the next year is the adjacent day and must not match.
			expect(isBirthday(new Date(2027, 0, 1), NEW_YEARS_EVE)).toBe(false);
			// December 30 is the other adjacent day.
			expect(isBirthday(new Date(2026, 11, 30), NEW_YEARS_EVE)).toBe(false);
		});
	});

	describe('leap-day semantics (exact-match only, documented behaviour)', () => {
		const LEAP_DAY: BirthdayDate = { day: 29, month: 2 };

		it('matches February 29 in a leap year', () => {
			expect(isBirthday(new Date(2028, 1, 29), LEAP_DAY)).toBe(true);
		});

		it('does not fall back to February 28 in a non-leap year', () => {
			expect(isBirthday(new Date(2026, 1, 28), LEAP_DAY)).toBe(false);
		});

		it('does not fall back to March 1 in a non-leap year', () => {
			// new Date(2026, 2, 1) is March 1 (month index 2). Constructing
			// new Date(2026, 1, 29) would roll over to March 1, which is
			// why a Feb-29 birthday cannot match in a non-leap year.
			expect(isBirthday(new Date(2026, 2, 1), LEAP_DAY)).toBe(false);
		});
	});
});

describe('BIRTHDAY constant', () => {
	// Intentionally does NOT assert the exact placeholder value, so setting the
	// real date later does not break this suite. It checks only shape/range invariants.
	it('has an integer month within 1-12', () => {
		expect(Number.isInteger(BIRTHDAY.month)).toBe(true);
		expect(BIRTHDAY.month).toBeGreaterThanOrEqual(1);
		expect(BIRTHDAY.month).toBeLessThanOrEqual(12);
	});

	it('has an integer day within 1-31', () => {
		expect(Number.isInteger(BIRTHDAY.day)).toBe(true);
		expect(BIRTHDAY.day).toBeGreaterThanOrEqual(1);
		expect(BIRTHDAY.day).toBeLessThanOrEqual(31);
	});

	it('is recognised as a birthday by isBirthday on its own month/day', () => {
		// Uses an arbitrary year; proves the constant is a valid input to the util
		// without pinning the specific placeholder date.
		const onBirthday = new Date(2026, BIRTHDAY.month - 1, BIRTHDAY.day);
		expect(isBirthday(onBirthday, BIRTHDAY)).toBe(true);
	});
});
