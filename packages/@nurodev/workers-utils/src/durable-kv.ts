import { Result } from 'better-result';

import type {
	CheckedKeys,
	InferValue,
	KeyEntry,
	KeyFamily,
	Keys,
	SingleKey,
} from '#/durable-kv/keys.ts';
import { validateValue } from '#/durable-kv/validation.ts';
import type { DurableKVValidationError } from '#/durable-kv/validation.ts';

export type { InferValue } from '#/durable-kv/keys.ts';
export { DurableKVValidationError } from '#/durable-kv/validation.ts';

/**
 * Returns `keys` as it is, with the exact type that the values are inferred from.
 *
 * A `key` or `prefix` that starts with `durable-orm:`, or with the `prefix` of another
 * entry, does not compile. Neither does a `key` that another entry has. The compiler can
 * check only a literal string.
 */
export function defineKeys<const K extends Keys>(keys: CheckedKeys<K>): K {
	return keys;
}

interface ListOptions {
	/**
	 * The most values to return.
	 */
	limit?: number;
	/**
	 * Returns the values in descending order of their IDs.
	 */
	reverse?: boolean;
}

interface ListedValue<Value> {
	/**
	 * The stored key without the prefix.
	 */
	id: string;
	value: Value;
}

interface SingleKeyOperations<Value> {
	delete: () => boolean;
	get: () => Result<Value | undefined, DurableKVValidationError>;
	put: (value: Value) => void;
}

interface KeyFamilyOperations<Value> {
	delete: (id: string) => boolean;
	get: (id: string) => Result<Value | undefined, DurableKVValidationError>;
	list: (
		options?: ListOptions,
	) => Result<Array<ListedValue<Value>>, DurableKVValidationError>;
	put: (id: string, value: Value) => void;
}

type EntryOperations<K extends Keys, Name extends keyof K> = K[Name] extends KeyFamily
	? KeyFamilyOperations<InferValue<K, Name>>
	: SingleKeyOperations<InferValue<K, Name>>;

type Operations<K extends Keys, Operation extends keyof KeyFamilyOperations<unknown>> = {
	readonly [
		Name in keyof K as Operation extends keyof EntryOperations<K, Name> ? Name : never
	]: EntryOperations<K, Name>[Operation & keyof EntryOperations<K, Name>];
};

function readValue(
	storage: DurableObjectStorage,
	{ key, schema }: SingleKey,
): Result<unknown, DurableKVValidationError> {
	const stored = storage.kv.get(key);
	return stored === undefined ? Result.ok(stored) : validateValue(key, stored, schema);
}

function listValues(
	storage: DurableObjectStorage,
	{ prefix, schema }: KeyFamily,
	options?: ListOptions,
): Result<Array<ListedValue<unknown>>, DurableKVValidationError> {
	const entries = [
		...storage.kv.list({
			...options,
			prefix,
		}),
	];

	return Result.all(
		entries.map(([key, stored]) =>
			validateValue(key, stored, schema).map((value) => ({
				id: key.slice(prefix.length),
				value,
			})),
		),
	);
}

function createSingleKeyOperations(
	storage: DurableObjectStorage,
	entry: SingleKey,
): SingleKeyOperations<unknown> {
	return {
		delete: () => storage.kv.delete(entry.key),
		get: () => readValue(storage, entry),
		put: (value) => {
			storage.kv.put(entry.key, value);
		},
	};
}

function createKeyFamilyOperations(
	storage: DurableObjectStorage,
	family: KeyFamily,
): KeyFamilyOperations<unknown> {
	const { prefix, schema } = family;
	return {
		delete: (id) => storage.kv.delete(`${prefix}${id}`),
		get: (id) =>
			readValue(storage, {
				key: `${prefix}${id}`,
				schema,
			}),
		list: (options) => listValues(storage, family, options),
		put: (id, value) => {
			storage.kv.put(`${prefix}${id}`, value);
		},
	};
}

/**
 * Typed access to the synchronous key-value storage of a Durable Object, `storage.kv`.
 *
 * `get` and `list` return a {@link Result}, whose error is a stored value that fails its
 * schema. A storage call that fails throws, as it does on `storage.kv`.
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
 * 		// Result<{ status: string } | undefined, DurableKVValidationError>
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
		keys: CheckedKeys<K>;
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
