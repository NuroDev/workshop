import { setTimeout as sleep } from 'node:timers/promises';

import { safeJsonParse } from '@nurodev/workers-utils/json';
import type { JsonError } from '@nurodev/workers-utils/json';
import { Result } from 'better-result';

import { Deadline } from '#/lib/deadline.ts';
import { attempt, CacheError, fail } from '#/lib/errors.ts';
import { readBody } from '#/lib/streams.ts';
import { logger } from '#/logger.ts';
import { GITHUB_ISSUER, GithubKeySetSchema } from '#/schemas/github-token.schema.ts';
import type { GithubKey } from '#/schemas/github-token.schema.ts';

const COOLDOWN_MS = 30_000;
const FETCH_TIMEOUT_MS = 5_000;
const JWKS_URL = `${GITHUB_ISSUER}/.well-known/jwks`;
const MAX_AGE_MS = 10 * 60_000;
const MAX_JWKS_SIZE = 64 * 1_024;
const POLL_MS = 25;

type FetchKeysError = CacheError | JsonError;
type KeySet = ReadonlyMap<string, GithubKey>;

/**
 * The public keys that GitHub signs tokens with. One instance serves every request of the
 * isolate.
 */
export class GithubKeys {
	#cached: { at: number; keys: KeySet } | null = null;
	#fetchingSince: number | null = null;
	#lastFetch: { at: number; hasFailed: boolean } | null = null;

	/**
	 * Finds the key that signed a token. It fails with `invalid_token` when GitHub has no
	 * such key, and with `unavailable` when its keys cannot be read.
	 */
	async find(kid: string): Promise<Result<GithubKey, CacheError>> {
		return Result.gen(async function* (this: GithubKeys) {
			while (!this.#getKey(kid) && this.#isFetching()) {
				yield* Result.await(attempt(async () => sleep(POLL_MS)));
			}

			if (!this.#getKey(kid) && !this.#isCoolingDown()) {
				await this.#refresh();
			}

			const key = this.#getKey(kid);
			if (key) return Result.ok(key);

			return fail(this.#lastFetch?.hasFailed ? 'unavailable' : 'invalid_token');
		}, this);
	}

	#getKey(kid: string): GithubKey | undefined {
		const isFresh =
			this.#cached !== null && Date.now() - this.#cached.at < MAX_AGE_MS;
		return isFresh ? this.#cached?.keys.get(kid) : undefined;
	}

	#isFetching(): boolean {
		return (
			this.#fetchingSince !== null &&
			Date.now() - this.#fetchingSince < FETCH_TIMEOUT_MS
		);
	}

	#isCoolingDown(): boolean {
		return this.#lastFetch !== null && Date.now() - this.#lastFetch.at < COOLDOWN_MS;
	}

	async #refresh(): Promise<void> {
		const at = Date.now();
		this.#fetchingSince = at;
		const fetched = await fetchKeys();

		this.#fetchingSince = null;
		this.#lastFetch = {
			at,
			hasFailed: fetched.isErr(),
		};
		if (fetched.isErr()) {
			logger.auth.warn('Could not read the keys of GitHub', {
				error: fetched.error,
			});
			return;
		}

		this.#cached = {
			at: Date.now(),
			keys: fetched.value,
		};
	}
}

async function fetchKeys(): Promise<Result<KeySet, FetchKeysError>> {
	return Result.gen(async function* () {
		using deadline = new Deadline(FETCH_TIMEOUT_MS);
		const response = yield* Result.await(
			deadline.run(
				Result.tryPromise({
					catch: (cause) =>
						new CacheError({
							cause,
							code: 'unavailable',
						}),
					try: async () =>
						fetch(JWKS_URL, {
							redirect: 'manual',
							signal: deadline.signal,
						}),
				}),
			),
		);
		const body = yield* Result.await(
			readBody(response.body, MAX_JWKS_SIZE, deadline),
		);
		if (response.status !== 200) return fail('unavailable');

		const { keys } = yield* safeJsonParse(
			new TextDecoder().decode(body),
			GithubKeySetSchema,
		);
		const usable = keys.filter((key) => key !== null);
		return Result.ok(new Map(usable.map((key) => [key.kid, key])));
	});
}
