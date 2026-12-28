import type { Result } from 'better-result';

import { Deadline } from '#/lib/deadline.ts';
import type { CacheError } from '#/lib/errors.ts';
import { Input } from '#/lib/streams.ts';

const encoder = new TextEncoder();

/**
 * Builds a body that delivers each chunk in a read of its own.
 */
export function streamOf(
	...chunks: ReadonlyArray<string | Uint8Array>
): ReadableStream<Uint8Array> {
	return new ReadableStream({
		start: (controller) => {
			for (const chunk of chunks) {
				controller.enqueue(
					typeof chunk === 'string' ? encoder.encode(chunk) : chunk,
				);
			}
			controller.close();
		},
	});
}

/**
 * Opens an input over a body, and closes it after the callback.
 */
export async function withInput<Value>(
	options: {
		body: ReadableStream<Uint8Array>;
		max?: number;
	},
	read: (input: Input) => Promise<Result<Value, CacheError>>,
): Promise<Result<Value, CacheError>> {
	using deadline = new Deadline(5_000);
	const { body, max = Number.MAX_SAFE_INTEGER } = options;
	const opened = Input.open(body, max, deadline);
	return await opened.andThenAsync(async (input) => {
		using closing = input;
		return await read(closing);
	});
}
