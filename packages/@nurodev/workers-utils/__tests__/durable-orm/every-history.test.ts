import { describe, it } from 'vite-plus/test';

import { DurableORM } from '#/durable-orm.ts';
import type { Schema } from '#/durable-orm.ts';
import { checkVersions, withStorage } from '#/tests/durable-orm/helpers.ts';

type Variant = Schema[string] | null;

/**
 * What one version of the schema can say about the column `value`. The table has no
 * primary key of its own, so that `value` can be it.
 */
const VARIANTS = {
	absent: {},
	noTable: null,
	optional: {
		value: {
			optional: true,
			type: 'string',
		},
	},
	optionalDefault: {
		value: {
			default: 'a',
			optional: true,
			type: 'string',
		},
	},
	optionalDefaultUnique: {
		value: {
			default: 'a',
			optional: true,
			type: 'string',
			unique: true,
		},
	},
	optionalUnique: {
		value: {
			optional: true,
			type: 'string',
			unique: true,
		},
	},
	primaryKey: {
		value: {
			primaryKey: true,
			type: 'string',
		},
	},
	primaryKeyDefault: {
		value: {
			default: 'a',
			primaryKey: true,
			type: 'string',
		},
	},
	required: {
		value: {
			type: 'string',
		},
	},
	requiredDefault: {
		value: {
			default: 'a',
			type: 'string',
		},
	},
	requiredDefaultUnique: {
		value: {
			default: 'a',
			type: 'string',
			unique: true,
		},
	},
	requiredUnique: {
		value: {
			type: 'string',
			unique: true,
		},
	},
} as const satisfies Record<string, Variant>;

type VariantName = keyof typeof VARIANTS;
type Versions = ReadonlyArray<VariantName>;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `Object.keys` widens the keys of a constant to `string`.
const NAMES = Object.keys(VARIANTS) as Array<VariantName>;

function toSchema(name: VariantName): Schema {
	const columns: Variant = VARIANTS[name];
	if (!columns) return {};

	return {
		items: {
			title: {
				type: 'string',
			},
			...columns,
		},
	};
}

async function withStorages(
	histories: ReadonlyArray<Versions>,
	callback: (storage: DurableObjectStorage, versions: Versions) => void,
): Promise<void> {
	await Promise.all(
		histories.map(async (versions) =>
			withStorage((storage) => {
				callback(storage, versions);
			}),
		),
	);
}

function appendEach(histories: ReadonlyArray<Versions>): Array<Versions> {
	return histories.flatMap((versions) => NAMES.map((name) => versions.concat(name)));
}

/**
 * Starts a new object with each version in turn, then creates two rows. A `create` names
 * `value` only when the last version does, and with a different value for each row,
 * because an index that stays rejects a duplicate by design.
 *
 * The table is empty until then. Whether a new `unique` on an existing column migrates
 * depends on the rows, and the check does not see them.
 */
function runObject(storage: DurableObjectStorage, versions: Versions): boolean {
	const migrates = versions.every((name) =>
		new DurableORM({
			schema: toSchema(name),
			storage,
		}).migration.isOk(),
	);
	const last = toSchema(versions.at(-1) ?? 'noTable');
	if (!migrates || !last.items) return migrates;

	const { create } = new DurableORM({
		schema: last,
		storage,
	});
	return ['first', 'second'].every((text) =>
		create
			.items?.({
				title: text,
				...(last.items?.value && {
					value: text,
				}),
			})
			.isOk(),
	);
}

/**
 * An object can skip any of the three versions except the last.
 */
function passesOnEveryPath(versions: Versions, passing: ReadonlySet<string>): boolean {
	const paths = [
		versions,
		versions.toSpliced(1, 1),
		versions.slice(1),
		versions.slice(2),
	];
	return paths.every((path) => passing.has(path.join()));
}

describe('every history of one column', () => {
	it(
		'passes the check exactly when every object migrates and can create rows',
		{
			timeout: 30_000,
		},
		async ({ expect }) => {
			const single = appendEach([[]]);
			const pairs = appendEach(single);
			const histories = appendEach(pairs);

			const passing = new Set<string>();
			await withStorages(
				[...single, ...pairs, ...histories],
				(storage, versions) => {
					if (runObject(storage, versions)) passing.add(versions.join());
				},
			);
			const results = histories.map((versions) => ({
				check: checkVersions(versions.map(toSchema)).isOk(),
				objects: passesOnEveryPath(versions, passing),
				versions: versions.join(' > '),
			}));

			expect(results.filter(({ check, objects }) => check !== objects)).toEqual([]);
			expect(new Set(results.map(({ check }) => check))).toEqual(
				new Set([true, false]),
			);
		},
	);
});
