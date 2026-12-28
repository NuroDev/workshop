import { Result } from 'better-result';
import { describe, it } from 'vite-plus/test';

import { Deadline } from '#/lib/deadline.ts';
import { attempt } from '#/lib/errors.ts';
import { getCode } from '#/tests/helpers/result.ts';

const LONG_MS = 60_000;

async function never(): Promise<Result<never, never>> {
	return new Promise(() => {});
}

describe('`Deadline`', () => {
	it('passes on the outcome of an operation that finishes in time', async ({
		expect,
	}) => {
		using deadline = new Deadline(LONG_MS);

		const succeeded = await deadline.run(Promise.resolve(Result.ok('done')));
		expect(succeeded.unwrapOr(null)).toBe('done');

		const failed = await deadline.run(
			attempt(async () => {
				throw new Error('Broken');
			}, 'unavailable'),
		);
		expect(getCode(failed)).toBe('unavailable');
		expect(getCode(deadline.check())).toBeNull();
	});

	it('stops waiting when the time runs out', async ({ expect }) => {
		using deadline = new Deadline(5);

		const result = await deadline.run(never());
		expect(getCode(result)).toBe('deadline');
		expect(getCode(deadline.check())).toBe('deadline');
		expect(deadline.signal.aborted).toBe(true);
	});

	it('stops waiting when the client disconnects', async ({ expect }) => {
		const client = new AbortController();
		using deadline = new Deadline(LONG_MS, client.signal);

		const pending = deadline.run(never());
		client.abort();

		const result = await pending;
		expect(getCode(result)).toBe('deadline');
	});

	it('is over at once when the client is already gone', async ({ expect }) => {
		using deadline = new Deadline(LONG_MS, AbortSignal.abort());

		const result = await deadline.run(Promise.resolve(Result.ok('done')));
		expect(getCode(result)).toBe('deadline');
	});

	it('ignores the client after it is disposed', ({ expect }) => {
		const client = new AbortController();
		const deadline = new Deadline(LONG_MS, client.signal);

		deadline[Symbol.dispose]();
		client.abort();
		expect(deadline.signal.aborted).toBe(false);
	});
});
