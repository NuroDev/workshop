import type { Result } from 'better-result';

import type {
	CheckedKeys,
	InferValue,
	KeyEntry,
	KeyFamily,
	Keys,
	SingleKey,
} from '#/durable-kv/keys.ts';
import { listValues, readValue, removeValue, writeValue } from '#/durable-kv/storage.ts';
import type { DurableKVError, ListedValue, ListOptions } from '#/durable-kv/storage.ts';

export type { InferValue } from '#/durable-kv/keys.ts';
export { DurableKVStorageError, DurableKVValidationError } from '#/durable-kv/storage.ts';
export type { DurableKVError } from '#/durable-kv/storage.ts';

/**
 * Returns `keys` as it is, with the exact type that the values are inferred from. Call it
 * at module scope, so that other modules can import the keys and their value types.
 *
 * A `key` or `prefix` that starts with `durable-orm:`, or with the `prefix` of another
 * entry, does not compile. Neither does a `key` that another entry has. The compiler can
 * check only a literal string.
 */
export function defineKeys<const K extends Keys>(keys: CheckedKeys<K> & K): K {
	return keys;
}

interface SingleKeyOperations<Value> {
	delete: () => Result<boolean, DurableKVError>;
	get: () => Result<Value | undefined, DurableKVError>;
	put: (value: Value) => Result<void, DurableKVError>;
}

interface KeyFamilyOperations<Value> {
	delete: (id: string) => Result<boolean, DurableKVError>;
	get: (id: string) => Result<Value | undefined, DurableKVError>;
	list: (options?: ListOptions) => Result<Array<ListedValue<Value>>, DurableKVError>;
	put: (id: string, value: Value) => Result<void, DurableKVError>;
}

type EntryOperations<K extends Keys, Name extends keyof K> = K[Name] extends KeyFamily
	? KeyFamilyOperations<InferValue<K, Name>>
	: SingleKeyOperations<InferValue<K, Name>>;

type Operations<K extends Keys, Operation extends keyof KeyFamilyOperations<unknown>> = {
	readonly [
		Name in keyof K as Operation extends keyof EntryOperations<K, Name> ? Name : never
	]: EntryOperations<K, Name>[Operation & keyof EntryOperations<K, Name>];
};

function createSingleKeyOperations(
	storage: DurableObjectStorage,
	{ key, schema }: SingleKey,
): SingleKeyOperations<unknown> {
	return {
		delete: () => removeValue(storage, key),
		get: () => readValue(storage, key, schema),
		put: (value) => writeValue(storage, key, value),
	};
}

function createKeyFamilyOperations(
	storage: DurableObjectStorage,
	family: KeyFamily,
): KeyFamilyOperations<unknown> {
	const { prefix, schema } = family;
	return {
		delete: (id) => removeValue(storage, `${prefix}${id}`),
		get: (id) => readValue(storage, `${prefix}${id}`, schema),
		list: (options) => listValues(storage, family, options),
		put: (id, value) => writeValue(storage, `${prefix}${id}`, value),
	};
}

/**
 * Typed access to the synchronous key-value storage of a Durable Object, `storage.kv`.
 *
 * Each operation is one storage call, and returns a {@link Result} instead of throwing.
 * `get` and `list` validate what they read. `put` does not validate.
 *
 * ```ts
 * const keys = defineKeys({
 * 	presence: {
 * 		prefix: 'presence:',
 * 		schema: z.object({
 * 			status: z.string(),
 * 		}),
 * 	},
 * 	updatedAt: {
 * 		key: 'updated-at',
 * 		schema: z.date(),
 * 	},
 * });
 *
 * export class MyDurableObject extends DurableObject {
 * 	private readonly kv = new DurableKV({
 * 		keys,
 * 		storage: this.ctx.storage,
 * 	});
 *
 * 	public getPresence(userId: string) {
 * 		const presence = this.kv.get.presence(userId);
 * 		// Result<{ status: string } | undefined, DurableKVError>
 * 		return presence.unwrapOr(undefined) ?? null;
 * 	}
 * }
 * ```
 *
 * An RPC method cannot return a `Result`, because RPC cannot serialize it. Return its
 * value instead.
 */
export class DurableKV<const K extends Keys> {
	/**
	 * Deletes a value, and returns whether it existed.
	 */
	readonly delete: Operations<K, 'delete'>;
	/**
	 * Returns a validated value, or `undefined` when the key is missing.
	 */
	readonly get: Operations<K, 'get'>;
	/**
	 * Returns the validated values of a key family in the order of their IDs, each with
	 * its ID. One value that fails validation fails the whole call.
	 */
	readonly list: Operations<K, 'list'>;
	/**
	 * Stores a value, without validation.
	 */
	readonly put: Operations<K, 'put'>;

	constructor({
		keys,
		storage,
	}: {
		keys: CheckedKeys<K> & K;
		storage: DurableObjectStorage;
	}) {
		const entries = Object.entries<KeyEntry>(keys).map(
			([name, entry]) =>
				[
					name,
					entry.prefix === undefined
						? createSingleKeyOperations(storage, entry)
						: createKeyFamilyOperations(storage, entry),
				] as const,
		);

		const operations = {
			delete: Object.fromEntries(
				entries.map(([name, entry]) => [name, entry.delete]),
			),
			get: Object.fromEntries(entries.map(([name, entry]) => [name, entry.get])),
			list: Object.fromEntries(
				entries.flatMap(([name, entry]) =>
					'list' in entry ? [[name, entry.list]] : [],
				),
			),
			put: Object.fromEntries(entries.map(([name, entry]) => [name, entry.put])),
		};
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys are the entries of `K` and each schema validates its own values, but `Object.entries` widens both.
		const typed = operations as Pick<this, keyof typeof operations>;

		this.delete = typed.delete;
		this.get = typed.get;
		this.list = typed.list;
		this.put = typed.put;
	}
}
