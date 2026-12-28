import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';

import { fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import { boundaryFrom, multipart, parameters } from '#/lib/multipart.ts';
import { collect } from '#/lib/streams.ts';
import type { Input } from '#/lib/streams.ts';
import { getCode } from '#/tests/helpers/result.ts';
import { streamOf, withInput } from '#/tests/helpers/stream.ts';

const BLOB_HEADERS = `Content-Disposition: form-data; name="blob"; filename="out"\r\nContent-Type: application/octet-stream\r\n\r\n`;
const BODY_LIMIT = 1_024;
const HEADER_LIMIT = 256;
const METADATA_HEADERS = `Content-Disposition: form-data; name="metadata"\r\nContent-Type: application/cbor\r\n\r\n`;

type Parts = Array<[name: string, body: string]>;

async function readParts(input: Input): Promise<Result<Parts, CacheError>> {
	return Result.gen(async function* () {
		const parts: Parts = [];
		for await (const next of multipart(input, 'x', HEADER_LIMIT)) {
			const part = yield* next;
			const bytes = yield* Result.await(collect(part.body, BODY_LIMIT));
			parts.push([part.name, new TextDecoder().decode(bytes)]);
		}

		return Result.ok(parts);
	});
}

async function readNames(input: Input): Promise<Result<Array<string>, CacheError>> {
	return Result.gen(async function* () {
		const names: Array<string> = [];
		for await (const next of multipart(input, 'x', HEADER_LIMIT)) {
			const part = yield* next;
			names.push(part.name);
		}

		return Result.ok(names);
	});
}

async function readChunks(
	input: Input,
	onChunk: (chunk: Uint8Array) => void,
): Promise<Result<void, CacheError>> {
	return Result.gen(async function* () {
		for await (const next of multipart(input, 'x', HEADER_LIMIT)) {
			const part = yield* next;
			for await (const chunk of part.body) {
				onChunk(yield* chunk);
			}
		}

		return Result.ok();
	});
}

async function parse(
	body: ReadableStream<Uint8Array>,
	max?: number,
): Promise<Result<Parts, CacheError>> {
	return withInput(
		{
			body,
			max,
		},
		readParts,
	);
}

function takeItem<Item>(
	next: IteratorResult<Result<Item, CacheError>, void>,
): Result<Item, CacheError> {
	return next.done === true ? fail('miss') : next.value;
}

async function readLate(
	input: Input,
	isStarted: boolean,
): Promise<Result<{ late: string | null; next: string }, CacheError>> {
	return Result.gen(async function* () {
		const parts = multipart(input, 'x', HEADER_LIMIT);
		const first = yield* takeItem(await parts.next());
		if (isStarted) {
			yield* takeItem(await first.body.next());
		}

		const second = yield* takeItem(await parts.next());
		const late = takeItem(await first.body.next());
		const bytes = yield* Result.await(collect(second.body, BODY_LIMIT));
		return Result.ok({
			late: getCode(late),
			next: new TextDecoder().decode(bytes),
		});
	});
}

describe('`parameters`', () => {
	it('reads quoted, escaped, empty, and bare values', ({ expect }) => {
		const parsed = parameters(
			String.raw` Form-Data ; Name="a;\"b\\" ; empty="";token=c/d `,
		);
		expect(parsed.unwrapOr(null)).toEqual({
			params: new Map([
				['name', String.raw`a;"b\ `.trim()],
				['empty', ''],
				['token', 'c/d'],
			]),
			type: 'form-data',
		});
	});

	it('reads a value without parameters', ({ expect }) => {
		const parsed = parameters('Application/CBOR ');
		expect(parsed.unwrapOr(null)).toEqual({
			params: new Map(),
			type: 'application/cbor',
		});
	});

	it('reads a quote that never closes as part of the value', ({ expect }) => {
		const parsed = parameters('form-data; name="a');
		expect(parsed.map(({ params }) => params.get('name')).unwrapOr(null)).toBe('"a');
	});

	it.for([
		{
			raw: 'form-data; name=a; NAME=b',
		},
		{
			raw: 'form-data; name',
		},
		{
			raw: 'form-data;',
		},
		{
			raw: 'form-data; name=a b',
		},
	])('fails `$raw`', ({ raw }, { expect }) => {
		expect(getCode(parameters(raw))).toBe('invalid_request');
	});
});

describe('`boundaryFrom`', () => {
	it.for([
		{
			boundary: 'x',
			contentType: 'multipart/form-data; boundary=x',
		},
		{
			boundary: `a b'()+_,-./:=?`,
			contentType: `Multipart/Form-Data; boundary="a b'()+_,-./:=?"`,
		},
		{
			boundary: 'x'.repeat(70),
			contentType: `multipart/form-data; boundary=${'x'.repeat(70)}`,
		},
	])('reads `$boundary`', ({ boundary, contentType }, { expect }) => {
		expect(boundaryFrom(contentType).unwrapOr(null)).toBe(boundary);
	});

	it.for([
		{
			contentType: null,
		},
		{
			contentType: 'multipart/form-data',
		},
		{
			contentType: 'multipart/form-data; boundary=""',
		},
		{
			contentType: 'multipart/mixed; boundary=x',
		},
		{
			contentType: 'multipart/form-data; boundary="x "',
		},
		{
			contentType: 'multipart/form-data; boundary=x@y',
		},
		{
			contentType: `multipart/form-data; boundary=${'x'.repeat(71)}`,
		},
		{
			contentType: 'multipart/form-data; boundary=x; boundary=y',
		},
	])('fails `$contentType`', ({ contentType }, { expect }) => {
		expect(getCode(boundaryFrom(contentType))).toBe('invalid_request');
	});
});

describe('`multipart`', () => {
	const metadata = `--x\r\n${METADATA_HEADERS}abc\r\n`;
	const blob = `--x\r\n${BLOB_HEADERS}y\r\n--xXYz\r\n--x--XYz\r\n`;

	it.for([
		{
			body: `${metadata}${blob}--x--\r\n`,
			order: ['metadata', 'blob'],
		},
		{
			body: `${blob}${metadata}--x--\r\n`,
			order: ['blob', 'metadata'],
		},
	] as const)(
		'reads $order at every split point, with boundary-like bytes in the blob',
		async ({ body, order }, { expect }) => {
			const bodies = {
				blob: 'y\r\n--xXYz\r\n--x--XYz',
				metadata: 'abc',
			};
			const expected = order.map((name) => [name, bodies[name]]);

			const splits = Array.from(body).keys().drop(1);
			const parsed = await Promise.all(
				splits.map(async (split) =>
					parse(streamOf(body.slice(0, split), body.slice(split))),
				),
			);
			expect(parsed).toHaveLength(body.length - 1);

			const parts = new Set(parsed.map((result) => JSON.stringify(result)));
			expect(parts).toEqual(new Set([JSON.stringify(Result.ok(expected))]));
		},
	);

	it.for([
		{
			body: `preamble\r\n--x \t\r\n${METADATA_HEADERS}abc\r\n--x-- \t\r\nepilogue`,
			reason: 'a preamble, padding, and an epilogue',
		},
		{
			body: `--x\r\n${METADATA_HEADERS}abc\r\n--x--`,
			reason: 'a body that ends right after the last delimiter',
		},
		{
			body: `--x\r\n${METADATA_HEADERS}abc\r\n--x-- \t`,
			reason: 'a body that ends in the padding of the last delimiter',
		},
		{
			body: `--x\r\n${METADATA_HEADERS}abc\r\n--x${' '.repeat(HEADER_LIMIT)}\r\n${BLOB_HEADERS}\r\n--x--`,
			reason: 'padding at the limit',
		},
		{
			body: `--x\r\n${METADATA_HEADERS}abc\r\n--x--${'e'.repeat(3)}\r\n--x--`,
			parts: [['metadata', 'abc\r\n--x--eee']],
			reason: 'other bytes after a last delimiter, as part of the body',
		},
		{
			body: `--x\r\n${METADATA_HEADERS}abc\r\n--x--\r\n${'e'.repeat(HEADER_LIMIT)}`,
			reason: 'an epilogue at the limit',
		},
	])('accepts $reason', async ({ body, parts }, { expect }) => {
		const parsed = await parse(streamOf(body));
		expect(parsed.unwrapOr([])[0]).toEqual(parts?.[0] ?? ['metadata', 'abc']);
	});

	it.for([
		{
			body: `${metadata}${metadata}--x--`,
			reason: 'a repeated part',
		},
		{
			body: `${metadata}${blob}${blob}--x--`,
			reason: 'a third part',
		},
		{
			body: `${blob}--x--`,
			reason: 'no metadata',
		},
		{
			body: `${metadata.replace('metadata', 'unknown')}--x--`,
			reason: 'an unknown part',
		},
		{
			body: `${metadata.replace('form-data', 'attachment')}--x--`,
			reason: 'another disposition',
		},
		{
			body: `${metadata.replace('application/cbor', 'text/plain')}--x--`,
			reason: 'the wrong type of content',
		},
		{
			body: `--x\r\nContent-Type: application/cbor\r\n\r\nabc\r\n--x--`,
			reason: 'no disposition',
		},
		{
			body: `--x\r\nContent-Disposition: form-data; name=metadata\r\n\r\nabc\r\n--x--`,
			reason: 'no type of content',
		},
		{
			body: `--x\r\nContent-Transfer-Encoding: binary\r\n${METADATA_HEADERS}abc\r\n--x--`,
			reason: 'a transfer encoding',
		},
		{
			body: `--x\r\ncontent-type: application/cbor\r\n${METADATA_HEADERS}abc\r\n--x--`,
			reason: 'a repeated header',
		},
		{
			body: `--x\r\nnot a header\r\n${METADATA_HEADERS}abc\r\n--x--`,
			reason: 'a line that is not a header',
		},
		{
			body: `${metadata}--x--invalid`,
			reason: 'a last delimiter that is not one',
		},
		{
			body: `--x\r\n${METADATA_HEADERS}abc`,
			reason: 'a part that never ends',
		},
		{
			body: 'preamble',
			reason: 'no part',
		},
	])('fails $reason with `invalid_request`', async ({ body }, { expect }) => {
		const parsed = await parse(streamOf(body));
		expect(getCode(parsed)).toBe('invalid_request');
	});

	it.for([
		{
			body: `${'p'.repeat(HEADER_LIMIT + 1)}\r\n${metadata}--x--`,
			reason: 'a line of preamble',
		},
		{
			body: `${'p\r\n'.repeat(HEADER_LIMIT / 3 + 1)}${metadata}--x--`,
			reason: 'a preamble of short lines',
		},
		{
			body: `--x\r\nX-Padding: ${'p'.repeat(HEADER_LIMIT)}\r\n${METADATA_HEADERS}abc\r\n--x--`,
			reason: 'a set of headers',
		},
		{
			body: `--x\r\n${METADATA_HEADERS}abc\r\n--x${' '.repeat(HEADER_LIMIT + 1)}\r\n`,
			reason: 'the padding of a delimiter',
		},
		{
			body: `${metadata}--x--\r\n${'e'.repeat(HEADER_LIMIT + 1)}`,
			reason: 'an epilogue',
		},
	])('fails $reason past the limit with `size_limit`', async ({ body }, { expect }) => {
		const parsed = await parse(streamOf(body));
		expect(getCode(parsed)).toBe('size_limit');
	});

	it('fails a body that is cut off at any point with `invalid_request`', async ({
		expect,
	}) => {
		const chunks = Array.from(
			`preamble\r\n${metadata}--x  \r\n${BLOB_HEADERS}y\r\n--x--`,
		);

		const parsed = await Promise.all(
			chunks.map(async (_, length) => parse(streamOf(...chunks.slice(0, length)))),
		);
		expect(new Set(parsed.map(getCode))).toEqual(new Set(['invalid_request']));

		const whole = await parse(streamOf(...chunks));
		expect(whole.unwrapOr(null)).toEqual([
			['metadata', 'abc'],
			['blob', 'y'],
		]);
	});

	it('passes on a failed read from every point of the body', async ({ expect }) => {
		const chunks = Array.from(
			`${metadata}--x  \r\n${BLOB_HEADERS}y\r\n--x--  \r\nend`,
		);

		const parsed = await Promise.all(
			chunks.map(async (_, max) => parse(streamOf(...chunks), max)),
		);
		expect(new Set(parsed.map(getCode))).toEqual(new Set(['size_limit']));
	});

	it('skips what the consumer leaves unread', async ({ expect }) => {
		const names = await withInput(
			{
				body: streamOf(`${blob}${metadata}--x--`),
			},
			readNames,
		);
		expect(names.unwrapOr(null)).toEqual(['blob', 'metadata']);
	});

	it('fails when what the consumer leaves unread is cut off', async ({ expect }) => {
		const skipped = await withInput(
			{
				body: streamOf(`--x\r\n${METADATA_HEADERS}abc`),
			},
			readNames,
		);
		expect(getCode(skipped)).toBe('invalid_request');
	});

	it.for([
		{
			isStarted: false,
			name: 'never started',
		},
		{
			isStarted: true,
			name: 'left half read',
		},
	])(
		'fails a body that the consumer $name, once it has the next part',
		async ({ isStarted }, { expect }) => {
			const kept = await withInput(
				{
					body: streamOf(
						`--x\r\n${METADATA_HEADERS}${'a'.repeat(64)}`,
						`\r\n${blob}--x--`,
					),
				},
				async (input) => readLate(input, isStarted),
			);
			expect(kept.unwrapOr(null)).toEqual({
				late: 'unexpected',
				next: 'y\r\n--xXYz\r\n--x--XYz',
			});
		},
	);

	it('streams a body that repeats padded boundary prefixes', async ({ expect }) => {
		const value = `\r\n--x${' '.repeat(HEADER_LIMIT - 6)}X`.repeat(128);
		const data = new TextEncoder().encode(
			`--x\r\n${METADATA_HEADERS}${value}\r\n--x--\r\n`,
		);
		const chunkSize = 64 * 1_024;
		let pulled = 0;
		const body = new ReadableStream<Uint8Array>({
			pull: (controller) => {
				if (pulled >= data.length) {
					controller.close();
					return;
				}
				controller.enqueue(data.subarray(pulled, pulled + chunkSize));
				pulled += chunkSize;
			},
		});

		let largestLag = 0;
		let text = '';
		function onChunk(chunk: Uint8Array): void {
			text += new TextDecoder().decode(chunk);
			largestLag = Math.max(largestLag, pulled - text.length);
		}

		const read = await withInput(
			{
				body,
			},
			async (input) => readChunks(input, onChunk),
		);
		expect(getCode(read)).toBeNull();
		expect(text === value).toBe(true);
		expect(largestLag).toBeLessThan(4 * chunkSize);
	});
});
