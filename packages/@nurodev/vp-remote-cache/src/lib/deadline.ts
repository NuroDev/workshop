import { Result } from 'better-result';

import { fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';

/**
 * The time that a request has left. It ends early when the client disconnects.
 *
 * Declare it with `using`, which clears its timer.
 */
export class Deadline implements Disposable {
	readonly #cancelled: Promise<Result<never, CacheError>>;
	readonly #controller = new AbortController();
	readonly #requestSignal: AbortSignal | undefined;
	readonly #timer: ReturnType<typeof setTimeout>;

	constructor(ms: number, requestSignal?: AbortSignal) {
		const { promise, resolve } = Promise.withResolvers<Result<never, CacheError>>();
		this.#cancelled = promise;
		this.signal.addEventListener('abort', () => resolve(fail('deadline')), {
			once: true,
		});

		this.#timer = setTimeout(this.#abort, ms);
		this.#requestSignal = requestSignal;
		requestSignal?.addEventListener('abort', this.#abort, {
			once: true,
		});
		if (requestSignal?.aborted) {
			this.#abort();
		}
	}

	get signal(): AbortSignal {
		return this.#controller.signal;
	}

	check(): Result<void, CacheError> {
		return this.signal.aborted ? fail('deadline') : Result.ok();
	}

	/**
	 * Waits for an operation, or fails with `deadline` when the time runs out first. The
	 * operation keeps running then, but nothing reads its outcome.
	 *
	 * @param operation A promise that never rejects. Wrap a platform call in `attempt`.
	 */
	async run<Value>(
		operation: Promise<Result<Value, CacheError>>,
	): Promise<Result<Value, CacheError>> {
		const checked = this.check();
		if (checked.isErr()) return Result.err(checked.error);

		return Promise.race([operation, this.#cancelled]);
	}

	[Symbol.dispose](): void {
		clearTimeout(this.#timer);
		this.#requestSignal?.removeEventListener('abort', this.#abort);
	}

	readonly #abort = (): void => {
		this.#controller.abort();
	};
}
