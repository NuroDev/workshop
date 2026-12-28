import { describe, it } from 'vite-plus/test';

import {
	cborResponse,
	cborString,
	decodeEnvelope,
	encodeEnvelope,
	header,
	join,
} from '#/lib/cbor.ts';
import { LIMITS } from '#/lib/limits.ts';
import type { Limits } from '#/lib/limits.ts';
import { FetchRequestSchema, StoreMetadataSchema } from '#/schemas/envelope.schema.ts';
import fixtures from '#/tests/fixtures/protocol.fixture.json' with { type: 'json' };
import { getCode } from '#/tests/helpers/result.ts';

const KEY = '636b6579';
const SECONDARY_KEY = '6d7365636f6e646172795f6b6579';
const VALUE = '6576616c7565';

const SMALL_LIMITS = {
	key: 8,
	value: 16,
} as const satisfies Partial<Limits>;

function decodeFetch(hex: string): ReturnType<typeof decodeEnvelope> {
	return decodeEnvelope(Uint8Array.fromHex(hex), FetchRequestSchema, LIMITS);
}

function buildStore(sizes: {
	key: number;
	secondaryKey: number;
	value: number;
}): Uint8Array {
	return encodeEnvelope([
		['key', new Uint8Array(sizes.key)],
		['secondary_key', new Uint8Array(sizes.secondaryKey)],
		['value', new Uint8Array(sizes.value)],
	]);
}

describe('`decodeEnvelope`', () => {
	it.for(fixtures.fetch)('decodes the fixture "$name"', ({ hex }, { expect }) => {
		const decoded = decodeEnvelope(
			Uint8Array.fromHex(hex),
			FetchRequestSchema,
			LIMITS,
		);
		expect(decoded.unwrapOr(null)).toEqual({
			key: Uint8Array.from(fixtures.expectedKey),
			secondary_key: Uint8Array.from(fixtures.expectedSecondaryKey),
		});
	});

	it('decodes the metadata of a store, in any order of fields', ({ expect }) => {
		const hex = `a3${VALUE}4201ff${KEY}4102${SECONDARY_KEY}40`;

		const decoded = decodeEnvelope(
			Uint8Array.fromHex(hex),
			StoreMetadataSchema,
			LIMITS,
		);
		expect(decoded.unwrapOr(null)).toEqual({
			key: Uint8Array.of(2),
			secondary_key: new Uint8Array(),
			value: Uint8Array.of(1, 255),
		});
	});

	it('accepts each field at its limit', ({ expect }) => {
		const data = buildStore({
			key: SMALL_LIMITS.key,
			secondaryKey: SMALL_LIMITS.key,
			value: SMALL_LIMITS.value,
		});

		const decoded = decodeEnvelope(data, StoreMetadataSchema, SMALL_LIMITS);
		expect(getCode(decoded)).toBeNull();
	});

	it.for([
		{
			key: SMALL_LIMITS.key + 1,
			name: 'key',
			secondaryKey: 0,
			value: 0,
		},
		{
			key: 0,
			name: 'secondary_key',
			secondaryKey: SMALL_LIMITS.key + 1,
			value: 0,
		},
		{
			key: 0,
			name: 'value',
			secondaryKey: 0,
			value: SMALL_LIMITS.value + 1,
		},
	])('fails a $name past its limit', (sizes, { expect }) => {
		const decoded = decodeEnvelope(
			buildStore(sizes),
			StoreMetadataSchema,
			SMALL_LIMITS,
		);
		expect(getCode(decoded)).toBe('size_limit');
	});

	it.for([
		{
			hex: '',
			reason: 'no bytes',
		},
		{
			hex: '80',
			reason: 'an array instead of a map',
		},
		{
			hex: `a2${KEY}40${KEY}40`,
			reason: 'a duplicate field',
		},
		{
			hex: `a1${KEY}40`,
			reason: 'a missing field',
		},
		{
			hex: `bf${KEY}40ff`,
			reason: 'a missing field in a map without a count',
		},
		{
			hex: `bf${KEY}40${SECONDARY_KEY}40`,
			reason: 'a map without a count that never ends',
		},
		{
			hex: `a3${KEY}40${SECONDARY_KEY}40${VALUE}40`,
			reason: 'a field of another envelope, counted',
		},
		{
			hex: `bf${KEY}40${SECONDARY_KEY}40${VALUE}40ff`,
			reason: 'a field of another envelope, not counted',
		},
		{
			hex: `a2${KEY}60${SECONDARY_KEY}40`,
			reason: 'a text string as a value',
		},
		{
			hex: `a2${KEY}8140${SECONDARY_KEY}40`,
			reason: 'a nested array',
		},
		{
			hex: `a2${KEY}40${SECONDARY_KEY}4000`,
			reason: 'bytes after the map',
		},
		{
			hex: `a2${KEY}42ff`,
			reason: 'a string that is cut off',
		},
		{
			hex: `a2${KEY}59ff`,
			reason: 'a length that is cut off',
		},
		{
			hex: `a2${KEY}5c`,
			reason: 'a reserved length',
		},
		{
			hex: `a2${KEY}5f5f40ffff${SECONDARY_KEY}40`,
			reason: 'a chunk that has chunks',
		},
		{
			hex: `a2${KEY}5f60ff${SECONDARY_KEY}40`,
			reason: 'a chunk of another type',
		},
		{
			hex: 'a263ff6579',
			reason: 'a name that is not UTF-8',
		},
		{
			hex: 'a266efbbbf6b657940',
			reason: 'a name with a byte order mark',
		},
		{
			hex: `a27821${'61'.repeat(33)}40`,
			reason: 'a name that is too long',
		},
	])('fails $reason with `invalid_request`', ({ hex }, { expect }) => {
		expect(getCode(decodeFetch(hex))).toBe('invalid_request');
	});

	it.for([
		{
			hex: `a2${KEY}5bffffffffffffffff`,
			reason: 'a length past the safe integers',
		},
		{
			hex: `a2${KEY}5a00004001`,
			reason: 'a declared length past the limit, before its bytes arrive',
		},
		{
			hex: `a2${KEY}5f592000${'00'.repeat(0x2000)}592001`,
			reason: 'chunks that add up past the limit',
		},
		{
			hex: `a2${KEY}5f${'40'.repeat(4_097)}ff${SECONDARY_KEY}40`,
			reason: 'more than 4096 chunks',
		},
	])('fails $reason with `size_limit`', ({ hex }, { expect }) => {
		expect(getCode(decodeFetch(hex))).toBe('size_limit');
	});

	it('accepts 4096 empty chunks', ({ expect }) => {
		const hex = `a2${KEY}5f${'40'.repeat(4_096)}ff${SECONDARY_KEY}40`;
		expect(getCode(decodeFetch(hex))).toBeNull();
	});
});

describe('`header`', () => {
	it.for([
		{
			hex: '57',
			length: 23,
		},
		{
			hex: '5818',
			length: 24,
		},
		{
			hex: '58ff',
			length: 255,
		},
		{
			hex: '590100',
			length: 256,
		},
		{
			hex: '59ffff',
			length: 65_535,
		},
		{
			hex: '5a00010000',
			length: 65_536,
		},
		{
			hex: '5a81020304',
			length: 0x81020304,
		},
	])('encodes the length $length as $hex', ({ hex, length }, { expect }) => {
		expect(header(2, length).toHex()).toBe(hex);
	});
});

describe('`cborString`', () => {
	it('counts the bytes of a text string, not its characters', ({ expect }) => {
		expect(join(cborString('é')).toHex()).toBe('62c3a9');
	});

	it('encodes bytes as a byte string', ({ expect }) => {
		expect(join(cborString(Uint8Array.of(0, 255))).toHex()).toBe('4200ff');
	});
});

describe('`encodeEnvelope`', () => {
	it('writes the fields in the order given', ({ expect }) => {
		const encoded = encodeEnvelope([
			['kind', 'fallback'],
			['key', Uint8Array.of(0, 255, 159, 255)],
			['blob_id', null],
		]);
		expect(encoded.toHex()).toBe(
			'a3646b696e646866616c6c6261636b636b65794400ff9fff67626c6f625f6964f6',
		);
	});
});

describe('`cborResponse`', () => {
	it('carries the encoded map', async ({ expect }) => {
		const response = cborResponse([['blob_id', null]]);
		expect(response.status).toBe(200);
		expect(Object.fromEntries(response.headers)).toEqual({
			'cache-control': 'no-store',
			'content-length': '10',
			'content-type': 'application/cbor',
		});

		const body = await response.bytes();
		expect(body.toHex()).toBe('a167626c6f625f6964f6');
	});
});
