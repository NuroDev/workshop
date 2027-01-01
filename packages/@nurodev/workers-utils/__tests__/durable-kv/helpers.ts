import type { Result } from 'better-result';
import { runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { DurableKV, defineKeys } from '#/durable-kv.ts';
import type { DurableKVError } from '#/durable-kv.ts';

const PresenceSchema = z.object({
	status: z.string(),
});

export const KEYS = defineKeys({
	gateway: {
		key: 'app:gateway',
		schema: z.object({
			failures: z.number(),
		}),
	},
	presence: {
		prefix: 'app:presence:',
		schema: PresenceSchema,
	},
	profile: {
		prefix: 'app:profile:',
		schema: z.object({
			name: z.string(),
		}),
	},
});

export interface TestStorage {
	kv: DurableKV<typeof KEYS>;
	storage: DurableObjectStorage;
}

/**
 * Runs `callback` with the storage of a new object, under a name no other test uses, and
 * a `DurableKV` of {@link KEYS} over it.
 */
export async function withStorage(
	callback: (context: TestStorage) => void,
): Promise<void> {
	const stub = env.SQLITE_OBJECT.getByName(crypto.randomUUID());
	await runInDurableObject(stub, (_, { storage }) => {
		const kv = new DurableKV({
			keys: KEYS,
			storage,
		});
		callback({
			kv,
			storage,
		});
	});
}

/**
 * Stores a presence for the IDs `1`, `2`, and `3`, and a value under each other entry.
 */
export function createPresences({ kv }: TestStorage): void {
	kv.put.gateway({
		failures: 0,
	});
	kv.put.presence('2', {
		status: 'idle',
	});
	kv.put.presence('1', {
		status: 'online',
	});
	kv.put.presence('3', {
		status: 'dnd',
	});
	kv.put.profile('1', {
		name: 'Ada',
	});
}

/**
 * Returns the ID of each value in `result`, or `null` for an `Err`.
 */
export function readIds(
	result: Result<Array<{ id: string }>, DurableKVError>,
): Array<string> | null {
	return result.map((values) => values.map(({ id }) => id)).unwrapOr(null);
}
