import type { StandardSchemaV1 } from '@standard-schema/spec';
import { Result, TaggedError } from 'better-result';

import type { KeyFamily } from '#/durable-kv/keys.ts';

/**
 * A storage call threw, for example because the value cannot be cloned. `key` is the full
 * stored key, or the prefix for a `list`.
 *
 * The message leaves out the text of `cause`, because a `DataCloneError` quotes the
 * value.
 */
export class DurableKVStorageError extends TaggedError('DurableKVStorageError')<{
	cause: unknown;
	key: string;
	message: string;
}> {
	constructor(args: { cause: unknown; key: string }) {
		super({
			cause: args.cause,
			key: args.key,
			message: `The storage call for \`${args.key}\` failed`,
		});
	}
}

/**
 * A stored value failed its schema. `key` is the full stored key.
 */
export class DurableKVValidationError extends TaggedError('DurableKVValidationError')<{
	issues: ReadonlyArray<StandardSchemaV1.Issue>;
	key: string;
	message: string;
}> {
	constructor(args: { issues: ReadonlyArray<StandardSchemaV1.Issue>; key: string }) {
		super({
			issues: args.issues,
			key: args.key,
			message: `The value of \`${args.key}\` failed validation: ${args.issues.map((issue) => issue.message).join(', ')}`,
		});
	}
}

/**
 * Every error `DurableKV` can return. Use with `matchError` from `better-result` for
 * exhaustive handling.
 */
export type DurableKVError = DurableKVStorageError | DurableKVValidationError;

export interface ListOptions {
	/**
	 * The most values to return.
	 */
	limit?: number;
	/**
	 * Returns the values in descending order of their IDs.
	 */
	reverse?: boolean;
}

export interface ListedValue<Value> {
	/**
	 * The stored key without the prefix.
	 */
	id: string;
	value: Value;
}

function accessStorage<T>(
	key: string,
	access: () => Awaited<T>,
): Result<T, DurableKVStorageError> {
	return Result.try({
		catch: (cause) =>
			new DurableKVStorageError({
				cause,
				key,
			}),
		try: access,
	});
}

function validateValue(
	key: string,
	stored: unknown,
	schema: StandardSchemaV1,
): Result<unknown, DurableKVValidationError> {
	return Result.try({
		catch: () =>
			new DurableKVValidationError({
				issues: [
					{
						message: 'The schema threw an error',
					},
				],
				key,
			}),
		try: (): StandardSchemaV1.Result<unknown> => {
			const validation = schema['~standard'].validate(stored);
			return 'then' in validation
				? {
						issues: [
							{
								message: 'Schema validation must be synchronous',
							},
						],
					}
				: validation;
		},
	}).andThen((validation) =>
		validation.issues
			? Result.err(
					new DurableKVValidationError({
						issues: validation.issues,
						key,
					}),
				)
			: Result.ok(validation.value),
	);
}

/**
 * Returns the validated value of `key`, or `undefined` when the key is missing.
 */
export function readValue(
	storage: DurableObjectStorage,
	key: string,
	schema: StandardSchemaV1,
): Result<unknown, DurableKVError> {
	return accessStorage(key, () => storage.kv.get(key)).andThen((stored) =>
		stored === undefined ? Result.ok(stored) : validateValue(key, stored, schema),
	);
}

/**
 * Stores `value` under `key`, without validation.
 */
export function writeValue(
	storage: DurableObjectStorage,
	key: string,
	value: unknown,
): Result<void, DurableKVError> {
	return accessStorage(key, () => {
		storage.kv.put(key, value);
	});
}

/**
 * Deletes `key`, and returns whether it held a value.
 */
export function removeValue(
	storage: DurableObjectStorage,
	key: string,
): Result<boolean, DurableKVError> {
	return accessStorage(key, () => storage.kv.delete(key));
}

/**
 * Returns the validated values of a key family, each with its ID.
 */
export function listValues(
	storage: DurableObjectStorage,
	{ prefix, schema }: KeyFamily,
	options?: ListOptions,
): Result<Array<ListedValue<unknown>>, DurableKVError> {
	const entries = accessStorage(prefix, () => [
		...storage.kv.list({
			...options,
			prefix,
		}),
	]);
	if (entries.isErr()) return Result.err(entries.error);

	return Result.all(
		entries.value.map(([key, stored]) =>
			validateValue(key, stored, schema).map((value) => ({
				id: key.slice(prefix.length),
				value,
			})),
		),
	);
}
