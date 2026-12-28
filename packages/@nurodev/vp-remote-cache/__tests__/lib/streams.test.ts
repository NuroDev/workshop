import { Buffer } from 'node:buffer';

import { Result } from 'better-result';
import { describe, it, vi } from 'vite-plus/test';

import { Deadline } from '#/lib/deadline.ts';
import type { CacheError } from '#/lib/errors.ts';
import { collect, contentLength, Input, readBody } from '#/lib/streams.ts';
import { getCode } from '#/tests/helpers/result.ts';
import { streamOf, withInput } from '#/tests/helpers/stream.ts';

const DELIMITER = Buffer.from('--');

function toText(bytes: Uint8Array): string {
	return new TextDecoder().decode(bytes);
}

function buildRequest(length?: string): Request {
	return new Request('https://cache.example.com', {
		headers:
			length === undefined
				? {}
				: {
						'Content-Length': length,
					},
	});
}

async function countAfterTake(input: Input): Promise<Result<number, CacheError>> {
	const filled = await input.fillTo(4);
	input.take(1);
	return filled.map(() => input.receivedBytes);
}

async function split(input: Input): Promise<Result<[string, string], CacheError>> {
	return Result.gen(async function* () {
		const before = yield* Result.await(input.until(DELIMITER, 2));
		const after = yield* Result.await(collect(input.rest(), 10));
		return Result.ok<[string, string]>([toText(before), toText(after)]);
	});
}

describe('`readBody`', () => {
	it('joins every chunk, up to exactly the limit', async ({ expect }) => {
		using deadline = new Deadline(5_000);

		const body = await readBody(streamOf('ab', '', 'cd'), 4, deadline);
		expect(body.map(toText).unwrapOr(null)).toBe('abcd');
	});

	it('reads a chunk that is larger than one fill', async ({ expect }) => {
		using deadline = new Deadline(5_000);
		const sent = new Uint8Array(150_000).map((_, index) => index);

		const body = await readBody(streamOf(sent), sent.length, deadline);
		expect(body.unwrapOr(null)).toEqual(sent);
	});

	it('fails past the limit', async ({ expect }) => {
		using deadline = new Deadline(5_000);

		const body = await readBody(streamOf('ab', 'cde'), 4, deadline);
		expect(getCode(body)).toBe('size_limit');
	});

	it('fails without a body', async ({ expect }) => {
		using deadline = new Deadline(5_000);

		const body = await readBody(null, 4, deadline);
		expect(getCode(body)).toBe('invalid_request');
	});

	it('fails with `unexpected` when the body breaks', async ({ expect }) => {
		using deadline = new Deadline(5_000);
		const broken = new ReadableStream<Uint8Array>({
			pull: (controller) => {
				controller.error(new Error('Connection lost'));
			},
		});

		const body = await readBody(broken, 4, deadline);
		expect(getCode(body)).toBe('unexpected');
	});

	it('cancels a body that outlives the deadline', async ({ expect }) => {
		using deadline = new Deadline(5);
		const cancel = vi.fn<() => void>();
		const stalled = new ReadableStream<Uint8Array>({
			cancel,
		});

		const body = await readBody(stalled, 4, deadline);
		expect(getCode(body)).toBe('deadline');
		expect(cancel).toHaveBeenCalledOnce();
	});
});

describe('`collect`', () => {
	it('fails past its own limit, before the input reaches its limit', async ({
		expect,
	}) => {
		const body = await withInput(
			{
				body: streamOf('abc'),
			},
			async (input) => collect(input.rest(), 2),
		);
		expect(getCode(body)).toBe('size_limit');
	});
});

describe('`Input`', () => {
	it('counts the bytes that the body delivered, not the bytes taken', async ({
		expect,
	}) => {
		const bytes = await withInput(
			{
				body: streamOf('abc', 'def'),
			},
			countAfterTake,
		);
		expect(bytes.unwrapOr(null)).toBe(6);
	});

	it('takes the bytes before a delimiter that is split across chunks', async ({
		expect,
	}) => {
		const taken = await withInput(
			{
				body: streamOf('ab-', '-cd'),
			},
			split,
		);
		expect(taken.unwrapOr(null)).toEqual(['ab', 'cd']);
	});

	it('ends its stream after a failure', async ({ expect }) => {
		using deadline = new Deadline(5_000);
		const opened = Input.open(streamOf('ab', 'cd', 'ef'), 3, deadline);

		const chunks = await opened
			.map(async (input) => Array.fromAsync(input.rest()))
			.unwrapOr([]);
		expect(chunks.map(getCode)).toEqual([null, 'size_limit']);
	});

	it.for([
		{
			body: 'abc--',
			code: 'size_limit',
			reason: 'the delimiter comes too late',
		},
		{
			body: 'abcde',
			code: 'size_limit',
			reason: 'no delimiter comes in time',
		},
		{
			body: 'abcd',
			code: 'invalid_request',
			reason: 'the body ends first',
		},
	])('fails with $code when $reason', async ({ body, code }, { expect }) => {
		const taken = await withInput(
			{
				body: streamOf(body),
			},
			async (input) => input.until(DELIMITER, 2),
		);
		expect(getCode(taken)).toBe(code);
	});

	it.for([
		{
			name: 'fillTo',
			read: async (input: Input): Promise<Result<unknown, CacheError>> =>
				input.fillTo(10),
		},
		{
			name: 'until',
			read: async (input: Input): Promise<Result<unknown, CacheError>> =>
				input.until(DELIMITER, 10),
		},
	])('passes on a failed read from $name', async ({ read }, { expect }) => {
		const result = await withInput(
			{
				body: streamOf('abc'),
				max: 2,
			},
			async (input) => read(input),
		);
		expect(getCode(result)).toBe('size_limit');
	});
});

describe('`contentLength`', () => {
	it.for([
		{
			expected: null,
			length: undefined,
		},
		{
			expected: 0,
			length: '0',
		},
		{
			expected: 100,
			length: '100',
		},
	])('reads $length as $expected', ({ expected, length }, { expect }) => {
		const result = contentLength(buildRequest(length), 100);
		expect(result).toMatchObject({
			value: expected,
		});
	});

	it.for([
		{
			code: 'size_limit',
			length: '101',
		},
		{
			code: 'size_limit',
			length: '9007199254740993',
		},
		{
			code: 'invalid_request',
			length: '-1',
		},
		{
			code: 'invalid_request',
			length: '1.5',
		},
		{
			code: 'invalid_request',
			length: '',
		},
	])('fails "$length" with $code', ({ code, length }, { expect }) => {
		const result = contentLength(buildRequest(length), 100);
		expect(getCode(result)).toBe(code);
	});
});
