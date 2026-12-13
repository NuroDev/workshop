import { describe, it } from 'vite-plus/test';
import { ZodError } from 'zod';

import { READABLE_STATUSES, StatusSchema, UnixTimestampSchema } from '#/schemas/utils.ts';

describe('UnixTimestampSchema', () => {
	it('accepts non-negative integers', ({ expect }) => {
		expect(UnixTimestampSchema.parse(0)).toBe(0);
		expect(UnixTimestampSchema.parse(1_000_000_000)).toBe(1_000_000_000);
	});

	it('rejects negative numbers', ({ expect }) => {
		expect(() => UnixTimestampSchema.parse(-1)).toThrow(ZodError);
	});

	it('rejects non-integer numbers', ({ expect }) => {
		expect(() => UnixTimestampSchema.parse(1.5)).toThrow(ZodError);
	});

	it('rejects non-numbers', ({ expect }) => {
		expect(() => UnixTimestampSchema.parse('123')).toThrow(ZodError);
	});
});

describe('StatusSchema', () => {
	it('accepts all four known statuses', ({ expect }) => {
		expect(StatusSchema.parse('dnd')).toBe('dnd');
		expect(StatusSchema.parse('idle')).toBe('idle');
		expect(StatusSchema.parse('offline')).toBe('offline');
		expect(StatusSchema.parse('online')).toBe('online');
	});

	it('rejects unknown statuses', ({ expect }) => {
		expect(() => StatusSchema.parse('invisible')).toThrow(ZodError);
		expect(() => StatusSchema.parse('')).toThrow(ZodError);
	});
});

describe('READABLE_STATUSES', () => {
	it('maps every status code to a readable label', ({ expect }) => {
		for (const code of StatusSchema.options) {
			expect(READABLE_STATUSES[code]).toBeTypeOf('string');
			expect(READABLE_STATUSES[code].length).toBeGreaterThan(0);
		}
	});
});
