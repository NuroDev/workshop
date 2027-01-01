import { Buffer } from 'node:buffer';

import { Result } from 'better-result';

import type { Deadline } from '#/lib/deadline.ts';
import { attempt, fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';

const FILL_SIZE = 64 * 1_024;

export type ByteStream = AsyncGenerator<Result<Uint8Array, CacheError>, void, void>;

/**
 * Turns a function that reads one item into a stream of items. The stream ends after the
 * item is `null`, or after a failure.
 *
 * @yields Each item, or the failure that ends the stream
 */
export async function* iterate<Item>(
	read: () => Promise<Result<Item | null, CacheError>>,
): AsyncGenerator<Result<Item, CacheError>, void, void> {
	let hasMore = true;
	while (hasMore) {
		// oxlint-disable-next-line no-await-in-loop -- The items of a stream arrive one after the other.
		const item = await read();
		if (item.isErr()) {
			yield Result.err(item.error);
			return;
		}

		hasMore = item.value !== null;
		if (item.value !== null) {
			yield Result.ok(item.value);
		}
	}
}

/**
 * A request body that a parser reads through a buffer.
 *
 * Declare it with `using`, which cancels the rest of the body.
 */
export class Input implements Disposable {
	readonly #deadline: Deadline;
	readonly #max: number;
	readonly #reader: ReadableStreamDefaultReader<Uint8Array>;
	#ended = false;
	#held: Buffer = Buffer.alloc(0);
	#offset = 0;
	#pending: Uint8Array = new Uint8Array(0);
	#received = 0;

	private constructor(
		body: ReadableStream<Uint8Array>,
		max: number,
		deadline: Deadline,
	) {
		this.#deadline = deadline;
		this.#max = max;
		this.#reader = body.getReader();
	}

	/**
	 * Opens a request body. A request without a body fails with `invalid_request`.
	 *
	 * @param max The size at which reading fails with `size_limit`, in bytes
	 */
	static open(
		body: ReadableStream<Uint8Array> | null,
		max: number,
		deadline: Deadline,
	): Result<Input, CacheError> {
		return body === null
			? fail('invalid_request')
			: Result.ok(new Input(body, max, deadline));
	}

	get buffer(): Buffer {
		return this.#held;
	}

	get receivedBytes(): number {
		return this.#received;
	}

	/**
	 * Reads more bytes into the buffer.
	 *
	 * @returns Whether the body had more to read
	 */
	async fill(): Promise<Result<boolean, CacheError>> {
		if (this.#ended) return Result.ok(false);

		if (this.#offset === this.#pending.length) {
			const read = await this.#deadline.run(
				attempt(async () => this.#reader.read()),
			);
			if (read.isErr()) return Result.err(read.error);

			const { done, value } = read.value;
			if (done) {
				this.#ended = true;
				return Result.ok(false);
			}

			this.#received += value.length;
			if (this.#received > this.#max) return fail('size_limit');

			this.#pending = value;
			this.#offset = 0;
		}

		const next = this.#pending.subarray(this.#offset, this.#offset + FILL_SIZE);
		this.#offset += next.length;
		this.#held = Buffer.concat([this.#held, next]);
		return Result.ok(true);
	}

	/**
	 * Reads until the buffer holds `size` bytes. It holds fewer only when the body has
	 * ended.
	 */
	async fillTo(size: number): Promise<Result<void, CacheError>> {
		return Result.gen(async function* (this: Input) {
			let hasMore = true;
			while (hasMore && this.#held.length < size) {
				hasMore = yield* Result.await(this.fill());
			}

			return Result.ok();
		}, this);
	}

	take(size: number): Buffer {
		const taken = this.#held.subarray(0, size);
		this.#held = this.#held.subarray(size);
		return taken;
	}

	/**
	 * Takes the bytes before a delimiter, and drops the delimiter. It fails with
	 * `size_limit` when more than `limit` bytes come first, and with `invalid_request`
	 * when the body ends.
	 */
	async until(delimiter: Buffer, limit: number): Promise<Result<Buffer, CacheError>> {
		return Result.gen(async function* (this: Input) {
			let index = this.#held.indexOf(delimiter);
			while (index < 0) {
				if (this.#held.length > limit + delimiter.length) {
					return fail('size_limit');
				}

				const filled = yield* Result.await(this.fill());
				if (!filled) return fail('invalid_request');

				index = this.#held.indexOf(delimiter);
			}

			if (index > limit) return fail('size_limit');

			const value = this.take(index);
			this.take(delimiter.length);
			return Result.ok(value);
		}, this);
	}

	rest(): ByteStream {
		return iterate(async () => {
			const filled = await this.fillTo(1);
			return filled.map(() =>
				this.#held.length > 0 ? this.take(this.#held.length) : null,
			);
		});
	}

	[Symbol.dispose](): void {
		void attempt(async () => this.#reader.cancel());
	}
}

/**
 * Joins a stream into one array. It fails with `size_limit` past `limit` bytes.
 */
export async function collect(
	source: ByteStream,
	limit: number,
): Promise<Result<Uint8Array<ArrayBuffer>, CacheError>> {
	const buffer = new Uint8Array(limit);
	let size = 0;
	for await (const chunk of source) {
		if (chunk.isErr()) return Result.err(chunk.error);
		if (chunk.value.length > limit - size) return fail('size_limit');

		buffer.set(chunk.value, size);
		size += chunk.value.length;
	}

	return Result.ok(buffer.subarray(0, size));
}

/**
 * Reads a whole request body. It fails with `size_limit` past `limit` bytes.
 */
export async function readBody(
	body: ReadableStream<Uint8Array> | null,
	limit: number,
	deadline: Deadline,
): Promise<Result<Uint8Array<ArrayBuffer>, CacheError>> {
	return Result.gen(async function* () {
		using input = yield* Input.open(body, limit, deadline);
		const bytes = yield* Result.await(collect(input.rest(), limit));
		return Result.ok(bytes);
	});
}

/**
 * Reads the size that a request declares, or `null` when it declares none.
 */
export function contentLength(
	request: Request,
	maximum: number,
): Result<number | null, CacheError> {
	const raw = request.headers.get('Content-Length');
	if (raw === null) return Result.ok(null);
	if (!/^\d+$/u.test(raw)) return fail('invalid_request');

	const length = Number(raw);
	if (!Number.isSafeInteger(length) || length > maximum) return fail('size_limit');

	return Result.ok(length);
}
