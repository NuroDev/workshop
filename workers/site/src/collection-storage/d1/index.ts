import type { CollectionStorageDescriptor } from 'astro';

/** The names of the D1 bindings declared in `cloudflare.config.ts`. */
export type D1BindingName = {
	[Key in keyof Env]: Env[Key] extends D1Database ? Key : never;
}[keyof Env];

// oxlint-disable-next-line typescript/consistent-type-definitions -- Astro constrains driver config to `Record<string, unknown>`, which interfaces do not satisfy.
export type D1StorageConfig = {
	/** The D1 binding that keeps the entries. */
	binding: D1BindingName;
	/** The ID of the D1 database, used to open the same local database from Node. */
	databaseId: string;
};

/**
 * Keeps a collection's entries in a D1 database. Pass the result to the `storage` option of
 * `defineCollection()`.
 */
export function d1(
	config: D1StorageConfig,
): CollectionStorageDescriptor<D1StorageConfig> {
	return {
		config: { ...config },
		entrypoint: '#/collection-storage/d1/entrypoint',
	};
}
