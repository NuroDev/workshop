import type { z } from 'zod';

import { RichPresenceDataSchema, RichPresenceUserSchema } from '#/schemas/presence.ts';
import type { RichPresenceData, RichPresenceUser } from '#/schemas/presence.ts';
import { SessionSchema } from '#/schemas/session.ts';
import type { Session } from '#/schemas/session.ts';
import { log } from '#/utils/log.ts';

/**
 * A key in Durable Object storage, with the schema of the value it holds.
 */
interface StorageEntry<T> {
	key: string;
	schema: z.ZodType<T>;
}

export const SESSION_ENTRY = {
	key: 'session',
	schema: SessionSchema,
} satisfies StorageEntry<Session>;

/**
 * Gets the entry of the latest presence of a user.
 *
 * @param userId The ID of the Discord user
 * @returns The storage entry
 */
export function getPresenceEntry(userId: string): StorageEntry<RichPresenceData> {
	return { key: `presence:${userId}`, schema: RichPresenceDataSchema };
}

/**
 * Gets the entry of the metadata of a user.
 *
 * @param userId The ID of the Discord user
 * @returns The storage entry
 */
export function getUserEntry(userId: string): StorageEntry<RichPresenceUser> {
	return { key: `user:${userId}`, schema: RichPresenceUserSchema };
}

/**
 * Reads a stored value. A value that does not match its schema counts as missing, because
 * an earlier version of the package may have written it.
 *
 * @param storage The storage of the Durable Object
 * @param entry The entry to read
 * @returns The value, or `undefined` when there is no valid one
 */
export async function readEntry<T>(
	storage: DurableObjectStorage,
	entry: StorageEntry<T>,
): Promise<T | undefined> {
	return storage.get(entry.key).then((value) => {
		const parsed = value === undefined ? undefined : entry.schema.safeParse(value);
		if (parsed?.success === false) {
			log.warn(`Ignoring an invalid value stored under ${entry.key}`, parsed.error);
		}

		return parsed?.success ? parsed.data : undefined;
	});
}

/**
 * Stores a value.
 *
 * @param storage The storage of the Durable Object
 * @param entry The entry to write
 * @param value The value to store
 */
export async function writeEntry<T>(
	storage: DurableObjectStorage,
	entry: StorageEntry<T>,
	value: T,
): Promise<void> {
	return storage.put(entry.key, value);
}

/**
 * Deletes a stored value.
 *
 * @param storage The storage of the Durable Object
 * @param entry The entry to delete
 * @returns Whether the entry held a value
 */
export async function deleteEntry(
	storage: DurableObjectStorage,
	entry: StorageEntry<unknown>,
): Promise<boolean> {
	return storage.delete(entry.key);
}
