import { describe, it } from 'vite-plus/test';

import {
	ReadableStatusEnum,
	StatusSchema,
	UnixMillisecondsSchema,
} from '#/schemas/utils.schema.ts';

describe('UnixMillisecondsSchema', () => {
	it('accepts non-negative integers', ({ expect }) => {
		expect(UnixMillisecondsSchema.parse(0)).toBe(0);
		expect(UnixMillisecondsSchema.parse(1_000_000_000)).toBe(1_000_000_000);
	});

	it('rejects negative numbers', ({ expect }) => {
		expect(UnixMillisecondsSchema.safeParse(-1).success).toBe(false);
	});

	it('rejects non-integer numbers', ({ expect }) => {
		expect(UnixMillisecondsSchema.safeParse(1.5).success).toBe(false);
	});

	it('rejects non-numbers', ({ expect }) => {
		expect(UnixMillisecondsSchema.safeParse('123').success).toBe(false);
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
		expect(StatusSchema.safeParse('invisible').success).toBe(false);
		expect(StatusSchema.safeParse('').success).toBe(false);
	});
});

describe('ReadableStatusEnum', () => {
	it('maps every status code to a readable label', ({ expect }) => {
		for (const code of StatusSchema.options) {
			expect(ReadableStatusEnum[code]).toBeTypeOf('string');
			expect(ReadableStatusEnum[code].length).toBeGreaterThan(0);
		}
	});
});
