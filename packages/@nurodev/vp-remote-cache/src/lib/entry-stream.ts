import { Result } from 'better-result';

import { ARRAY, BYTE_STRING, cborString, header, join, MAP } from '#/lib/cbor.ts';
import { attempt } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import { iterate } from '#/lib/streams.ts';

type Writer = WritableStreamDefaultWriter<Uint8Array>;

export interface OpenEntry {
	blobId: string | null;
	size: number;
	value: ReadableStreamDefaultReader<Uint8Array>;
}

interface EncodedEntry extends Pick<OpenEntry, 'value'> {
	after: Uint8Array;
	before: Uint8Array;
}

/**
 * Builds the response `{ kind: "exact", entries: [{ value, blob_id }] }`. The values
 * stream from R2 one after the other, so many large ones do not fill the memory.
 */
export function streamEntries(
	entries: ReadonlyArray<OpenEntry>,
	ctx: Pick<ExecutionContext, 'waitUntil'>,
): Response {
	const start = join([
		header(MAP, 2),
		...cborString('kind'),
		...cborString('exact'),
		...cborString('entries'),
		header(ARRAY, entries.length),
	]);
	const encoded = entries.map(({ blobId, size, value }) => ({
		after: join([...cborString('blob_id'), ...cborString(blobId)]),
		before: join([header(MAP, 2), ...cborString('value'), header(BYTE_STRING, size)]),
		size,
		value,
	}));
	const length = encoded.reduce(
		(total, { after, before, size }) => total + before.length + size + after.length,
		start.length,
	);

	const { readable, writable } = new FixedLengthStream(length);
	const writer = writable.getWriter();
	ctx.waitUntil(
		Promise.all([
			writeEntries(writer, start, encoded),
			cancelWhenFailed(writer, entries),
		]),
	);
	return new Response(readable, {
		headers: {
			'Cache-Control': 'no-store',
			'Content-Length': String(length),
			'Content-Type': 'application/cbor',
		},
	});
}

/**
 * Stops reading values that no response needs any more.
 */
export async function cancelValues(entries: ReadonlyArray<OpenEntry>): Promise<void> {
	await Promise.all(
		entries.map(async ({ value }) => attempt(async () => value.cancel())),
	);
}

async function writeEntries(
	writer: Writer,
	start: Uint8Array,
	entries: ReadonlyArray<EncodedEntry>,
): Promise<void> {
	const written = await Result.gen(async function* () {
		yield* Result.await(write(writer, start));
		for (const { after, before, value } of entries) {
			yield* Result.await(write(writer, before));
			yield* Result.await(writeValue(writer, value));
			yield* Result.await(write(writer, after));
		}

		yield* Result.await(attempt(async () => writer.close()));
		return Result.ok();
	});
	if (written.isErr()) {
		await attempt(async () => writer.abort(written.error));
	}
}

async function write(
	writer: Writer,
	bytes: Uint8Array,
): Promise<Result<void, CacheError>> {
	return attempt(async () => writer.write(bytes));
}

async function writeValue(
	writer: Writer,
	value: OpenEntry['value'],
): Promise<Result<void, CacheError>> {
	const chunks = iterate(async () => {
		const read = await attempt(async () => value.read());
		return read.map((chunk) => (chunk.done ? null : chunk.value));
	});

	return Result.gen(async function* () {
		for await (const chunk of chunks) {
			const bytes = yield* chunk;
			yield* Result.await(write(writer, bytes));
		}

		return Result.ok();
	});
}

async function cancelWhenFailed(
	writer: Writer,
	entries: ReadonlyArray<OpenEntry>,
): Promise<void> {
	const closed = await attempt(async () => writer.closed);
	if (closed.isErr()) {
		await cancelValues(entries);
	}
}
