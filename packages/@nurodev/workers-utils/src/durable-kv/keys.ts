import type { StandardSchemaV1 } from '@standard-schema/spec';

/**
 * One value, stored under `key`.
 */
export interface SingleKey {
	/**
	 * The stored key, exactly as written.
	 */
	key: string;
	prefix?: never;
	/**
	 * Validates each value that is read, and types it. It must validate synchronously.
	 */
	schema: StandardSchemaV1;
}

/**
 * One value for each ID, stored under `prefix` followed by the ID.
 */
export interface KeyFamily {
	key?: never;
	/**
	 * The start of each stored key, exactly as written.
	 */
	prefix: string;
	/**
	 * Validates each value that is read, and types it. It must validate synchronously.
	 */
	schema: StandardSchemaV1;
}

export type KeyEntry = KeyFamily | SingleKey;

export type Keys = Readonly<Record<string, KeyEntry>>;

/**
 * The value of an entry, such as `InferValue<typeof keys, 'presence'>`.
 */
export type InferValue<
	K extends Keys,
	Name extends keyof K,
> = StandardSchemaV1.InferOutput<K[Name]['schema']>;

interface KeyRuleError<Reason extends string> {
	error: Reason;
}

/**
 * Drops `string` and patterns such as `${string}:`. Only a literal becomes a property
 * that `Partial` can make optional.
 */
type LiteralOnly<Text extends string> =
	Partial<Record<Text, undefined>> extends Record<Text, undefined> ? never : Text;

type OtherPrefix<K extends Keys, Name extends keyof K> = {
	[Other in Exclude<keyof K, Name>]: K[Other] extends KeyFamily
		? LiteralOnly<K[Other]['prefix']>
		: never;
}[Exclude<keyof K, Name>];

type StartsWith<Text extends string, Prefix extends string> = [
	Extract<Text, `${Prefix}${string}`>,
] extends [never]
	? false
	: true;

type CheckedText<Text extends string, Prefix extends string> =
	StartsWith<Text, 'durable-orm:'> extends true
		? KeyRuleError<'It starts with `durable-orm:`, which `DurableORM` reserves'>
		: StartsWith<Text, Prefix> extends true
			? KeyRuleError<'It starts with the `prefix` of another entry'>
			: Text;

type OtherKey<K extends Keys, Name extends keyof K> = {
	[Other in Exclude<keyof K, Name>]: K[Other] extends SingleKey
		? LiteralOnly<K[Other]['key']>
		: never;
}[Exclude<keyof K, Name>];

type CheckedKey<Text extends string, Prefix extends string, Key extends string> = [
	Extract<Text, Key>,
] extends [never]
	? CheckedText<Text, Prefix>
	: KeyRuleError<'Another entry has the same `key`'>;

/**
 * Intersect `K` with this in a parameter. It gives a `key` or `prefix` that breaks a rule
 * a type that no string satisfies, so the compiler reports the reason on that property.
 */
export type CheckedKeys<K extends Keys> = {
	readonly [Name in keyof K]: K[Name] extends KeyFamily
		? {
				readonly prefix: CheckedText<K[Name]['prefix'], OtherPrefix<K, Name>>;
			}
		: K[Name] extends SingleKey
			? {
					readonly key: CheckedKey<
						K[Name]['key'],
						OtherPrefix<K, Name>,
						OtherKey<K, Name>
					>;
				}
			: unknown;
};
