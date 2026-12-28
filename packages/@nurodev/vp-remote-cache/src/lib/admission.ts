import { setTimeout as sleep } from 'node:timers/promises';

import { Result } from 'better-result';

import type { Deadline } from '#/lib/deadline.ts';
import { attempt, fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';

interface Capacity {
	slots: number;
	waitMs: number;
}

export interface AdmissionOptions {
	pollMs: number;
	read: Capacity;
	store: Capacity;
}

const DEFAULTS = {
	pollMs: 50,
	read: {
		slots: 32,
		waitMs: 10_000,
	},
	store: {
		slots: 2,
		waitMs: 30_000,
	},
} as const satisfies AdmissionOptions;

/**
 * Bounds how many requests an isolate serves at once, and with that the memory that they
 * hold. A request over the limit waits for a slot before it reads its body, so a burst
 * from one build is served in turn.
 */
export class Admission {
	readonly #options: AdmissionOptions;
	readonly #used = {
		read: 0,
		store: 0,
	};

	constructor(options: Partial<AdmissionOptions> = {}) {
		this.#options = {
			...DEFAULTS,
			...options,
		};
	}

	async acquire(
		kind: 'read' | 'store',
		deadline: Deadline,
	): Promise<Result<Disposable, CacheError>> {
		return Result.gen(async function* (this: Admission) {
			const { slots, waitMs } = this.#options[kind];
			const until = Date.now() + waitMs;
			yield* deadline.check();
			while (this.#used[kind] >= slots) {
				if (Date.now() >= until) return fail('concurrency_limit');

				yield* Result.await(
					deadline.run(attempt(async () => sleep(this.#options.pollMs))),
				);
			}

			this.#used[kind]++;
			const slot = new DisposableStack();
			slot.defer(() => {
				this.#used[kind]--;
			});
			return Result.ok(slot);
		}, this);
	}
}
