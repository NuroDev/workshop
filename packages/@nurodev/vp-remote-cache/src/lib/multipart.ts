import { Buffer } from 'node:buffer';

import { Result } from 'better-result';

import { fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import { collect, iterate } from '#/lib/streams.ts';
import type { ByteStream, Input } from '#/lib/streams.ts';

const CRLF = Buffer.from('\r\n');
const DASH = 0x2d;
const HEADERS_END = Buffer.from('\r\n\r\n');
const SPACE = 0x20;
const TAB = 0x09;

const CONTENT_TYPES = {
	blob: 'application/octet-stream',
	metadata: 'application/cbor',
} as const satisfies Record<string, string>;

type PartName = keyof typeof CONTENT_TYPES;

type Position = 'body' | 'epilogue' | 'part' | 'preamble';

export interface Part {
	body: ByteStream;
	name: PartName;
}

interface HeaderValue {
	params: Map<string, string>;
	type: string;
}

/**
 * Parses a header value such as `form-data; name="blob"`. A repeated parameter fails.
 */
export function parameters(raw: string): Result<HeaderValue, CacheError> {
	const separator = raw.indexOf(';');
	const type = separator === -1 ? raw : raw.slice(0, separator);
	const params = new Map<string, string>();

	let rest = separator === -1 ? '' : raw.slice(separator);
	while (rest.length > 0) {
		const match =
			/^;\s*(?<name>[\w-]+)\s*=\s*(?:"(?<quoted>(?:[^"\\\r\n]|\\[^\r\n])*)"|(?<token>[^\s;]+))\s*/u.exec(
				rest,
			);
		const { name = '', quoted, token = '' } = match?.groups ?? {};
		const key = name.toLowerCase();
		if (!match || params.has(key)) return fail('invalid_request');

		params.set(key, quoted?.replaceAll(/\\(.)/gu, '$1') ?? token);
		rest = rest.slice(match[0].length);
	}

	return Result.ok({
		params,
		type: type.trim().toLowerCase(),
	});
}

/**
 * Reads the boundary from the `Content-Type` of a multipart request.
 */
export function boundaryFrom(contentType: string | null): Result<string, CacheError> {
	return parameters(contentType ?? '').andThen(({ params, type }) => {
		const boundary = params.get('boundary') ?? '';
		const isValid =
			type === 'multipart/form-data' &&
			/^[0-9A-Za-z'()+_,./:=? -]{1,70}$/u.test(boundary) &&
			!boundary.endsWith(' ');

		return isValid ? Result.ok(boundary) : fail('invalid_request');
	});
}

/**
 * Parses a multipart body into its parts, as they arrive. A failure is the last item.
 *
 * Read the body of a part before you ask for the next part, because both come from the
 * same input. The parser skips whatever you leave unread, and a body that you read too
 * late fails with `unexpected`.
 *
 * @param headerLimit The most bytes to accept for the preamble, for the headers of one
 *   part, for the padding of a boundary, and for the epilogue
 */
export function multipart(
	input: Input,
	boundary: string,
	headerLimit: number,
): AsyncGenerator<Result<Part, CacheError>, void, void> {
	const delimiter = Buffer.from(`\r\n--${boundary}`);
	const seen = new Set<PartName>();
	let position: Position = 'preamble';

	function readPartBody(): ByteStream {
		const part = seen.size;
		return iterate(async () => {
			if (seen.size !== part) return fail('unexpected');
			if (position !== 'body') return Result.ok(null);

			const chunk = await readChunk(input, delimiter, headerLimit);
			return chunk.map(({ bytes, next }) => {
				position = next;
				return bytes;
			});
		});
	}

	return iterate(async () =>
		Result.gen(async function* () {
			if (position === 'preamble') {
				yield* Result.await(skipPreamble(input, boundary, headerLimit));
				position = 'part';
			}

			for await (const unread of readPartBody()) {
				yield* unread;
			}

			if (position === 'epilogue') {
				if (!seen.has('metadata')) return fail('invalid_request');

				yield* Result.await(collect(input.rest(), headerLimit));
				return Result.ok(null);
			}

			const name = yield* Result.await(readPartName(input, seen, headerLimit));
			seen.add(name);
			position = 'body';
			return Result.ok({
				body: readPartBody(),
				name,
			});
		}),
	);
}

async function skipPreamble(
	input: Input,
	boundary: string,
	limit: number,
): Promise<Result<void, CacheError>> {
	return Result.gen(async function* () {
		const opening = `--${boundary}`;
		let line = '';
		let size = 0;
		while (line !== opening) {
			const raw = yield* Result.await(input.until(CRLF, limit));
			size += raw.length + CRLF.length;
			if (size > limit) return fail('size_limit');

			line = raw.toString('utf8').replace(/[ \t]+$/u, '');
		}

		return Result.ok();
	});
}

async function readPartName(
	input: Input,
	seen: ReadonlySet<PartName>,
	limit: number,
): Promise<Result<PartName, CacheError>> {
	return Result.gen(async function* () {
		if (seen.size === Object.keys(CONTENT_TYPES).length) {
			return fail('invalid_request');
		}

		const raw = yield* Result.await(input.until(HEADERS_END, limit));
		const headers = yield* parseHeaders(raw.toString('utf8'));
		const disposition = yield* parameters(headers.get('content-disposition') ?? '');
		const contentType = yield* parameters(headers.get('content-type') ?? '');

		const name = disposition.params.get('name');
		if (
			disposition.type !== 'form-data' ||
			(name !== 'metadata' && name !== 'blob') ||
			seen.has(name) ||
			headers.has('content-transfer-encoding') ||
			contentType.type !== CONTENT_TYPES[name]
		) {
			return fail('invalid_request');
		}

		return Result.ok(name);
	});
}

function parseHeaders(raw: string): Result<Map<string, string>, CacheError> {
	const headers = new Map<string, string>();
	for (const line of raw.split('\r\n')) {
		const match = /^(?<name>[!#$%&'*+.^_`|~\w-]+):[ \t]*(?<value>[^\r\n]*)$/u.exec(
			line,
		);
		const { name = '', value = '' } = match?.groups ?? {};
		const key = name.toLowerCase();
		if (!match || headers.has(key)) return fail('invalid_request');

		headers.set(key, value.trim());
	}

	return Result.ok(headers);
}

async function readChunk(
	input: Input,
	delimiter: Buffer,
	limit: number,
): Promise<Result<{ bytes: Buffer; next: Position }, CacheError>> {
	return Result.gen(async function* () {
		let index = input.buffer.indexOf(delimiter);
		while (index < 0) {
			const safe = input.buffer.length - delimiter.length - 2;
			if (safe > 0) {
				return Result.ok({
					bytes: input.take(safe),
					next: 'body' as const,
				});
			}

			const filled = yield* Result.await(input.fill());
			if (!filled) return fail('invalid_request');

			index = input.buffer.indexOf(delimiter);
		}

		const end = yield* Result.await(
			findDelimiterEnd(input, index + delimiter.length, limit),
		);
		if (end === null) {
			return Result.ok({
				bytes: input.take(index + 1),
				next: 'body' as const,
			});
		}

		const bytes = input.take(index);
		input.take(end.offset - index);
		return Result.ok({
			bytes,
			next: end.next,
		});
	});
}

async function findDelimiterEnd(
	input: Input,
	start: number,
	limit: number,
): Promise<Result<{ next: Position; offset: number } | null, CacheError>> {
	return Result.gen(async function* () {
		yield* Result.await(input.fillTo(start + 2));
		const isLast = input.buffer[start] === DASH && input.buffer[start + 1] === DASH;

		let offset = isLast ? start + 2 : start;
		yield* Result.await(input.fillTo(offset + 2));
		while (input.buffer[offset] === SPACE || input.buffer[offset] === TAB) {
			offset++;
			if (offset - start > limit) return fail('size_limit');

			yield* Result.await(input.fillTo(offset + 2));
		}

		const next: Position = isLast ? 'epilogue' : 'part';
		if (input.buffer.subarray(offset, offset + 2).equals(CRLF)) {
			return Result.ok({
				next,
				offset: offset + 2,
			});
		}

		// The last delimiter needs no line break when the body ends right after it.
		const isAtEnd = isLast && offset === input.buffer.length;
		return Result.ok(
			isAtEnd
				? {
						next,
						offset,
					}
				: null,
		);
	});
}
