import { Result } from 'better-result';
import { describe, expectTypeOf, it } from 'vite-plus/test';
import { z } from 'zod';

import { DurableKV, defineKeys } from '#/durable-kv.ts';
import type { DurableKVError, InferValue } from '#/durable-kv.ts';
import { withStorage } from '#/tests/durable-kv/helpers.ts';
import type { KEYS } from '#/tests/durable-kv/helpers.ts';

type TestKV = DurableKV<typeof KEYS>;

interface Gateway {
	failures: number;
}

interface Presence {
	status: string;
}

const NameSchema = z.string();

describe('types', () => {
	it('infers each value from the output of its schema', () => {
		const keys = defineKeys({
			size: {
				key: 'size',
				schema: z.string().transform((value) => value.length),
			},
		});

		expectTypeOf<InferValue<typeof keys, 'size'>>().toEqualTypeOf<number>();
		expectTypeOf<InferValue<typeof KEYS, 'presence'>>().toEqualTypeOf<Presence>();
	});

	it('takes no ID for a single key', () => {
		expectTypeOf<TestKV['delete']['gateway']>().toEqualTypeOf<
			() => Result<boolean, DurableKVError>
		>();
		expectTypeOf<TestKV['get']['gateway']>().toEqualTypeOf<
			() => Result<Gateway | undefined, DurableKVError>
		>();
		expectTypeOf<TestKV['put']['gateway']>().toEqualTypeOf<
			(value: Gateway) => Result<void, DurableKVError>
		>();
	});

	it('takes an ID for a key family', () => {
		expectTypeOf<TestKV['delete']['presence']>().toEqualTypeOf<
			(id: string) => Result<boolean, DurableKVError>
		>();
		expectTypeOf<TestKV['get']['presence']>().toEqualTypeOf<
			(id: string) => Result<Presence | undefined, DurableKVError>
		>();
		expectTypeOf<TestKV['put']['presence']>().toEqualTypeOf<
			(id: string, value: Presence) => Result<void, DurableKVError>
		>();
	});

	it('has a `list` for a key family only', () => {
		expectTypeOf<keyof TestKV['list']>().toEqualTypeOf<'presence' | 'profile'>();
		expectTypeOf<ReturnType<TestKV['list']['presence']>>().toEqualTypeOf<
			Result<Array<{ id: string; value: Presence }>, DurableKVError>
		>();
		expectTypeOf<Parameters<TestKV['list']['presence']>>().toEqualTypeOf<
			[options?: { limit?: number; reverse?: boolean }]
		>();
	});
});

describe('key rules', () => {
	it('rejects an entry with both a `key` and a `prefix`', () => {
		const keys = defineKeys({
			// @ts-expect-error -- An entry is a single key or a key family.
			both: {
				key: 'a',
				prefix: 'b:',
				schema: NameSchema,
			},
		});

		expectTypeOf(keys).toHaveProperty('both');
	});

	it('rejects a `key` or a `prefix` that `DurableORM` reserves', () => {
		const keys = defineKeys({
			family: {
				// @ts-expect-error -- It starts with `durable-orm:`.
				prefix: 'durable-orm:',
				schema: NameSchema,
			},
			other: {
				key: 'durable-orm',
				schema: NameSchema,
			},
			single: {
				// @ts-expect-error -- It starts with `durable-orm:`.
				key: 'durable-orm:schema',
				schema: NameSchema,
			},
		});

		expectTypeOf(keys).toHaveProperty('single');
	});

	it('rejects a `key` that starts with the `prefix` of a family', () => {
		const keys = defineKeys({
			family: {
				prefix: 'a:',
				schema: NameSchema,
			},
			other: {
				key: 'a',
				schema: NameSchema,
			},
			single: {
				// @ts-expect-error -- It starts with `a:`.
				key: 'a:b',
				schema: NameSchema,
			},
		});

		expectTypeOf(keys).toHaveProperty('single');
	});

	it('rejects a `prefix` that starts with another', () => {
		const keys = defineKeys({
			inner: {
				// @ts-expect-error -- It starts with `a:`.
				prefix: 'a:b:',
				schema: NameSchema,
			},
			other: {
				prefix: 'b:',
				schema: NameSchema,
			},
			outer: {
				prefix: 'a:',
				schema: NameSchema,
			},
		});

		expectTypeOf(keys).toHaveProperty('inner');
	});

	it('rejects a `key` that another entry has', () => {
		const keys = defineKeys({
			first: {
				// @ts-expect-error -- `second` has the same `key`.
				key: 'a',
				schema: NameSchema,
			},
			other: {
				key: 'b',
				schema: NameSchema,
			},
			second: {
				// @ts-expect-error -- `first` has the same `key`.
				key: 'a',
				schema: NameSchema,
			},
		});

		expectTypeOf(keys).toHaveProperty('first');
	});

	it('checks the keys that the constructor takes, when it compiles only', async ({
		expect,
	}) => {
		await withStorage(({ storage }) => {
			const kv = new DurableKV({
				keys: {
					family: {
						prefix: 'a:',
						schema: NameSchema,
					},
					single: {
						// @ts-expect-error -- It starts with `a:`.
						key: 'a:b',
						schema: NameSchema,
					},
				},
				storage,
			});

			expect(kv.get.single()).toEqual(Result.ok(undefined));
		});
	});

	it('accepts a `string` and a pattern, and still checks the literals beside them', () => {
		const name = ['tenant', 'a'].join('-');
		const keys = defineKeys({
			dynamicFamily: {
				prefix: name,
				schema: NameSchema,
			},
			dynamicSingle: {
				key: name,
				schema: NameSchema,
			},
			family: {
				prefix: 'a:',
				schema: NameSchema,
			},
			other: {
				key: 'b:c:d',
				schema: NameSchema,
			},
			pattern: {
				prefix: `${name}:c:`,
				schema: NameSchema,
			},
			single: {
				// @ts-expect-error -- It starts with `a:`.
				key: 'a:b',
				schema: NameSchema,
			},
		});

		expectTypeOf(keys).toHaveProperty('single');
	});
});
