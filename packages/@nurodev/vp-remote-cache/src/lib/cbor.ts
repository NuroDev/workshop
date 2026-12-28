import { Result } from 'better-result';
import type * as z from 'zod';

import { CacheError, fail } from '#/lib/errors.ts';
import type { Limits } from '#/lib/limits.ts';

const BREAK = 0xff;
const MAX_CHUNKS = 4_096;
const MAX_NAME_SIZE = 32;
const NULL = 0xf6;
const TEXT_STRING = 3;

export const ARRAY = 4;
export const BYTE_STRING = 2;
export const MAP = 5;

export type EnvelopeFields = ReadonlyArray<
	readonly [name: string, value: string | Uint8Array | null]
>;

class Decoder {
	readonly #data: Uint8Array;
	#offset = 0;

	constructor(data: Uint8Array) {
		this.#data = data;
	}

	get finished(): boolean {
		return this.#offset === this.#data.length;
	}

	head(major: number): Result<number | null, CacheError> {
		return Result.gen(function* (this: Decoder) {
			const first = yield* this.byte();
			if (first >> 5 !== major) return fail('invalid_request');

			const info = first & 31;
			if (info < 24) return Result.ok(info);
			if (info === 31) return Result.ok(null);
			if (info > 27) return fail('invalid_request');

			let length = 0;
			for (let index = 0; index < 2 ** (info - 24); index++) {
				length = length * 256 + (yield* this.byte());
			}

			return Number.isSafeInteger(length) ? Result.ok(length) : fail('size_limit');
		}, this);
	}

	string(major: number, limit: number): Result<Uint8Array, CacheError> {
		return Result.gen(function* (this: Decoder) {
			const length = yield* this.head(major);
			if (length !== null) return this.take(length, limit);

			const chunks: Array<Uint8Array> = [];
			let size = 0;
			while (!this.takeBreak()) {
				const chunkLength = yield* this.head(major);
				if (chunkLength === null) return fail('invalid_request');

				size += chunkLength;
				if (size > limit) return fail('size_limit');

				chunks.push(yield* this.take(chunkLength, limit));
				if (chunks.length > MAX_CHUNKS) return fail('size_limit');
			}

			return Result.ok(join(chunks));
		}, this);
	}

	takeBreak(): boolean {
		if (this.#data[this.#offset] !== BREAK) return false;

		this.#offset++;
		return true;
	}

	byte(): Result<number, CacheError> {
		const byte = this.#data[this.#offset];
		if (byte === undefined) return fail('invalid_request');

		this.#offset++;
		return Result.ok(byte);
	}

	take(size: number, limit: number): Result<Uint8Array, CacheError> {
		if (size > limit) return fail('size_limit');
		if (size > this.#data.length - this.#offset) return fail('invalid_request');

		const value = this.#data.subarray(this.#offset, this.#offset + size);
		this.#offset += size;
		return Result.ok(value);
	}
}

/**
 * Decodes the CBOR map that a client sent. The map must hold exactly the fields of the
 * schema.
 */
export function decodeEnvelope<Envelope>(
	data: Uint8Array,
	schema: z.ZodObject & z.ZodType<Envelope>,
	limits: Pick<Limits, 'key' | 'value'>,
): Result<Envelope, CacheError> {
	return Result.gen(function* () {
		const decoder = new Decoder(data);
		const count = yield* decoder.head(MAP);
		if (count !== null && count !== Object.keys(schema.shape).length) {
			return fail('invalid_request');
		}

		const fields = new Map<string, Uint8Array>();
		while (count === null ? !decoder.takeBreak() : fields.size < count) {
			const name = yield* decodeName(decoder);
			if (!Object.hasOwn(schema.shape, name) || fields.has(name)) {
				return fail('invalid_request');
			}

			const limit = name === 'value' ? limits.value : limits.key;
			fields.set(name, yield* decoder.string(BYTE_STRING, limit));
		}

		const envelope = schema.safeParse(Object.fromEntries(fields));
		if (!envelope.success || !decoder.finished) return fail('invalid_request');

		return Result.ok(envelope.data);
	});
}

/**
 * Encodes the start of a CBOR item, which is its major type and its length.
 */
export function header(major: number, length: number): Uint8Array {
	const type = major << 5;
	if (length < 24) return Uint8Array.of(type | length);
	if (length <= 0xff) return Uint8Array.of(type | 24, length);
	if (length <= 0xffff) return Uint8Array.of(type | 25, length >> 8, length & 0xff);

	return Uint8Array.of(
		type | 26,
		length >>> 24,
		(length >>> 16) & 0xff,
		(length >>> 8) & 0xff,
		length & 0xff,
	);
}

/**
 * Encodes a CBOR text string or byte string, as its header and its bytes. It encodes
 * `null` as the CBOR null.
 */
export function cborString(value: string | Uint8Array | null): Array<Uint8Array> {
	if (value === null) return [Uint8Array.of(NULL)];
	if (typeof value !== 'string') return [header(BYTE_STRING, value.length), value];

	const bytes = new TextEncoder().encode(value);
	return [header(TEXT_STRING, bytes.length), bytes];
}

/**
 * Encodes a CBOR map.
 */
export function encodeEnvelope(fields: EnvelopeFields): Uint8Array<ArrayBuffer> {
	const encoded = fields.flatMap(([name, value]) => [
		...cborString(name),
		...cborString(value),
	]);

	return join([header(MAP, fields.length), ...encoded]);
}

/**
 * Builds the response that carries a CBOR map.
 */
export function cborResponse(fields: EnvelopeFields): Response {
	const body = encodeEnvelope(fields);
	return new Response(body, {
		headers: {
			'Cache-Control': 'no-store',
			'Content-Length': String(body.length),
			'Content-Type': 'application/cbor',
		},
	});
}

/**
 * Joins chunks into one array.
 */
export function join(chunks: ReadonlyArray<Uint8Array>): Uint8Array<ArrayBuffer> {
	const size = chunks.reduce((total, chunk) => total + chunk.length, 0);
	const data = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		data.set(chunk, offset);
		offset += chunk.length;
	}

	return data;
}

function decodeName(decoder: Decoder): Result<string, CacheError> {
	return decoder
		.string(TEXT_STRING, MAX_NAME_SIZE)
		.andThen((bytes) =>
			Result.try(() =>
				new TextDecoder('utf-8', {
					fatal: true,
					ignoreBOM: true,
				}).decode(bytes),
			),
		)
		.mapError(
			(cause) =>
				new CacheError({
					cause,
					code: 'invalid_request',
				}),
		);
}
