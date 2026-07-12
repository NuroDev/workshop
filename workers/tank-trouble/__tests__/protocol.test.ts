import { describe, expect, it } from 'vitest';

import {
	ClientMessageSchema,
	PlayerNameSchema,
	RoomCodeSchema,
} from '../src/shared/protocol';

const VALID_INPUT = {
	fire: false,
	forward: true,
	left: false,
	reverse: false,
	right: true,
};

describe('ClientMessageSchema', () => {
	it('accepts a valid input message', () => {
		const result = ClientMessageSchema.safeParse({
			input: VALID_INPUT,
			type: 'input',
		});
		expect(result.success).toBe(true);
	});

	it('accepts a ping message', () => {
		expect(ClientMessageSchema.safeParse({ type: 'ping' }).success).toBe(true);
	});

	it('rejects an unknown message type', () => {
		expect(ClientMessageSchema.safeParse({ type: 'bogus' }).success).toBe(false);
	});

	it('rejects an input message with a missing field', () => {
		const { fire, ...missingFire } = VALID_INPUT;
		void fire;
		const result = ClientMessageSchema.safeParse({
			input: missingFire,
			type: 'input',
		});
		expect(result.success).toBe(false);
	});

	it('rejects an input message with non-boolean values', () => {
		const result = ClientMessageSchema.safeParse({
			input: { ...VALID_INPUT, fire: 'yes' },
			type: 'input',
		});
		expect(result.success).toBe(false);
	});

	it('rejects a non-object payload', () => {
		expect(ClientMessageSchema.safeParse('ping').success).toBe(false);
		expect(ClientMessageSchema.safeParse(null).success).toBe(false);
	});
});

describe('RoomCodeSchema', () => {
	it('accepts a well-formed 5-char code', () => {
		expect(RoomCodeSchema.safeParse('K3TZQ').success).toBe(true);
	});

	it('rejects lowercase codes', () => {
		expect(RoomCodeSchema.safeParse('k3tzq').success).toBe(false);
	});

	it('rejects codes that are not exactly 5 chars', () => {
		expect(RoomCodeSchema.safeParse('ABCD').success).toBe(false);
		expect(RoomCodeSchema.safeParse('ABCDEF').success).toBe(false);
		expect(RoomCodeSchema.safeParse('').success).toBe(false);
	});

	it('rejects the ambiguous glyphs I, O, 0, and 1', () => {
		expect(RoomCodeSchema.safeParse('IIIII').success).toBe(false);
		expect(RoomCodeSchema.safeParse('OOOOO').success).toBe(false);
		expect(RoomCodeSchema.safeParse('00000').success).toBe(false);
		expect(RoomCodeSchema.safeParse('11111').success).toBe(false);
	});

	it('accepts L (regex source of truth includes J-N; documented deviation)', () => {
		// SPEC prose lists L as excluded, but the canonical RoomCodeSchema regex
		// `/^[A-HJ-NP-Z2-9]{5}$/` includes L. The implementation follows the
		// schema (see CHANGES.md deviation 1). Asserted to pin the behaviour.
		expect(RoomCodeSchema.safeParse('LLLLL').success).toBe(true);
	});
});

describe('PlayerNameSchema', () => {
	it('trims surrounding whitespace', () => {
		const result = PlayerNameSchema.safeParse('  Ben  ');
		expect(result.success).toBe(true);
		if (result.success) expect(result.data).toBe('Ben');
	});

	it('rejects an empty or whitespace-only name', () => {
		expect(PlayerNameSchema.safeParse('').success).toBe(false);
		expect(PlayerNameSchema.safeParse('    ').success).toBe(false);
	});

	it('accepts a 16-char name and rejects a 17-char name', () => {
		expect(PlayerNameSchema.safeParse('x'.repeat(16)).success).toBe(true);
		expect(PlayerNameSchema.safeParse('x'.repeat(17)).success).toBe(false);
	});
});
