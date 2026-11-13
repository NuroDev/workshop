import { describe, expect, it } from 'vite-plus/test';

import { ReadableStatusEnum, StatusEnum, UnixTimestampSchema } from '#/schemas/utils.ts';

describe('UnixTimestampSchema', () => {
	it('accepts non-negative integers', () => {
		expect(UnixTimestampSchema.parse(0)).toBe(0);
		expect(UnixTimestampSchema.parse(1_000_000_000)).toBe(1_000_000_000);
	});

	it('rejects negative numbers', () => {
		expect(() => UnixTimestampSchema.parse(-1)).toThrow();
	});

	it('rejects non-integer numbers', () => {
		expect(() => UnixTimestampSchema.parse(1.5)).toThrow();
	});

	it('rejects non-numbers', () => {
		expect(() => UnixTimestampSchema.parse('123')).toThrow();
	});
});

describe('StatusEnum', () => {
	it('accepts all four known statuses', () => {
		expect(StatusEnum.parse('dnd')).toBe('dnd');
		expect(StatusEnum.parse('idle')).toBe('idle');
		expect(StatusEnum.parse('offline')).toBe('offline');
		expect(StatusEnum.parse('online')).toBe('online');
	});

	it('rejects unknown statuses', () => {
		expect(() => StatusEnum.parse('invisible')).toThrow();
		expect(() => StatusEnum.parse('')).toThrow();
	});
});

describe('ReadableStatusEnum', () => {
	it('maps every status code to a readable label', () => {
		for (const code of StatusEnum.options) {
			expect(ReadableStatusEnum[code]).toBeTypeOf('string');
			expect(ReadableStatusEnum[code].length).toBeGreaterThan(0);
		}
	});
});
