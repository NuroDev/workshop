import { glob, readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

import { describe, it } from 'vite-plus/test';

const ROOT = new URL('../../../../', import.meta.url);
const CATALOG_ENTRY = /^ {8}'?(?<name>[^':\s]+)'?: '?(?<version>[^'\n]+)'?$/gmu;
const DEPENDENCY_FIELDS = [
	'dependencies',
	'devDependencies',
	'optionalDependencies',
	'peerDependencies',
];
const EXAMPLE = /^[ \t]*\* @example\n(?<code>(?:[ \t]*\*(?! @|\/).*\n)*)/gmu;
const EXAMPLE_IMPORT =
	/import\s+(?:type\s+)?\{(?<names>[^}]*)\}\s+from\s+'(?<specifier>[^']+)'/gu;
const EXPORTED_DECLARATION =
	/^export\s+(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(?:class|const|enum|function|interface|type)\s+(?<name>\w+)/gmu;
const EXPORTED_LIST = /^export\s+(?:type\s+)?\{(?<names>[^}]*)\}/gmu;
const SECRET_BINDING = /^\s*(?<name>\w+): bindings\.secret\(/gmu;
const SHARED_VERSION = /^(?:catalog|workspace):/u;
const VALUE_IMPORT =
	/^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?'(?<specifier>[^']+)'/gmsu;
const ZOD = /^zod(?:\/|$)/u;

async function find(pattern: string): Promise<Array<string>> {
	const paths = await Array.fromAsync(
		glob(pattern, {
			cwd: ROOT,
			exclude: ['**/dist/**', '**/node_modules/**'],
		}),
	);

	return paths.toSorted();
}

async function read(path: string): Promise<string> {
	return readFile(new URL(path, ROOT), 'utf8');
}

function listEntries(value: unknown): Array<[string, unknown]> {
	return typeof value === 'object' && value !== null ? Object.entries(value) : [];
}

/**
 * Lists the entries of the object that a `package.json` holds at a path of keys.
 */
async function readEntries(
	path: string,
	keys: Array<string> = [],
): Promise<Array<[string, unknown]>> {
	let value: unknown = JSON.parse(await read(path));
	for (const key of keys) {
		value = listEntries(value).find(([name]) => name === key)?.[1];
	}

	return listEntries(value);
}

/**
 * Lists the files that an `exports` value points at, through any conditions it nests.
 */
function listTargets(value: unknown): Array<string> {
	if (typeof value === 'string') return [value];
	return listEntries(value).flatMap(([, nested]) => listTargets(nested));
}

const manifestPaths = await find('{packages,workers}/**/package.json');
const manifests = ['package.json', ...manifestPaths].map((path) => ({ path }));

const workspacePaths = await find('{packages,workers}/**/vite.config.ts');
const workspaces = workspacePaths.map((path) => ({
	folder: path.replace(/vite\.config\.ts$/u, ''),
}));

const workersPaths = await find('workers/*/vite.config.ts');
const workers = workersPaths.map((path) => ({
	folder: path.replace(/vite\.config\.ts$/u, ''),
}));

/**
 * Collects every module that a source file loads at runtime, directly or through the
 * files of its own package that it imports.
 */
async function collectLoaded(
	folder: string,
	file: string,
	seen: Set<string>,
): Promise<void> {
	if (seen.has(file)) return;
	seen.add(file);

	const source = await read(file);
	await Promise.all(
		source.matchAll(VALUE_IMPORT).map(async (match) => {
			const specifier = match.groups?.specifier ?? '';
			if (!specifier.startsWith('#/')) {
				seen.add(specifier);
				return;
			}

			await collectLoaded(folder, `${folder}src/${specifier.slice(2)}`, seen);
		}),
	);
}

/**
 * Lists the names in the braces of an import or an export, after any `as`.
 */
function listNames(names: string): Array<string> {
	return names
		.split(',')
		.map(
			(name) =>
				name
					.trim()
					.replace(/^type\s+/u, '')
					.split(/\s+as\s+/u)
					.at(-1) ?? '',
		)
		.filter((name) => name !== '');
}

/**
 * Lists the names that a source file exports with a declaration or a list.
 */
async function listExports(file: string): Promise<Array<string>> {
	const source = await read(file);

	return [
		...source.matchAll(EXPORTED_DECLARATION).map((match) => match.groups?.name ?? ''),
		...source
			.matchAll(EXPORTED_LIST)
			.flatMap((match) => listNames(match.groups?.names ?? '')),
	];
}

/**
 * Lists what an example imports from a package of this repository that the package does
 * not export.
 */
async function listUnknownImports(code: string): Promise<Array<string>> {
	const unknown = await Promise.all(
		code.matchAll(EXAMPLE_IMPORT).map(async (match) => {
			const specifier = match.groups?.specifier ?? '';
			const manifest = manifestPaths.find((path) =>
				`${specifier}/`.startsWith(
					path.replaceAll(/^packages\/|package\.json$/gu, ''),
				),
			);
			if (manifest === undefined) return [];

			const folder = manifest.replace(/package\.json$/u, '');
			const subpath = `.${specifier.slice(folder.length - 'packages/'.length - 1)}`;
			const exported = await readEntries(manifest, ['exports']);
			const target = exported.find(([name]) => name === subpath)?.[1];
			if (typeof target !== 'string') return [specifier];

			const names = await listExports(`${folder}${target.replace(/^\.\//u, '')}`);
			return listNames(match.groups?.names ?? '')
				.filter((name) => !names.includes(name))
				.map((name) => `${name} from ${specifier}`);
		}),
	);

	return unknown.flat();
}

const sourcePaths = await find('packages/**/src/**/*.ts');
const sources = await Promise.all(
	sourcePaths.map(async (file) => ({ file, source: await read(file) })),
);
const examples = sources.flatMap(({ file, source }) =>
	[...source.matchAll(EXAMPLE)].map((match, index) => ({
		code: (match.groups?.code ?? '').replaceAll(/^\s*\* ?/gmu, ''),
		file,
		number: index + 1,
	})),
);

describe('every example in a doc comment', () => {
	it('is found', ({ expect }) => {
		expect(examples).not.toEqual([]);
	});

	it.for(examples)('$file example $number parses', ({ code }, { expect }) => {
		expect(() => stripTypeScriptTypes(code)).not.toThrow();
	});

	it.for(examples)(
		'$file example $number imports only what a package exports',
		async ({ code }, { expect }) => {
			const imports = await listUnknownImports(code);
			expect(imports).toEqual([]);
		},
	);
});

describe('every package.json', () => {
	it.for(manifests)(
		'$path takes each version from a catalog or the workspace',
		async ({ path }, { expect }) => {
			const dependencies = await Promise.all(
				DEPENDENCY_FIELDS.map(async (field) => readEntries(path, [field])),
			);
			const pinned = dependencies
				.flat()
				.filter(
					([, version]) =>
						typeof version !== 'string' || !SHARED_VERSION.test(version),
				)
				.map(([name]) => name);

			expect(pinned).toEqual([]);
		},
	);

	it.for(manifests)(
		'$path publishes the same exports that it declares',
		async ({ path }, { expect }) => {
			const manifest = await readEntries(path);
			const isPublished = manifest.some(
				([name, value]) => name === 'private' && value === false,
			);
			if (!isPublished) return;

			const declared = await readEntries(path, ['exports']);
			const published = await readEntries(path, ['publishConfig', 'exports']);

			expect(published.map(([name]) => name)).toEqual(
				declared.map(([name]) => name),
			);
		},
	);

	it.for(manifests)(
		'$path ships every file that its published exports point at',
		async ({ path }, { expect }) => {
			const files = await readEntries(path, ['files']);
			const exported = await readEntries(path, ['publishConfig', 'exports']);

			const shipped = ['package.json', ...files.map(([, file]) => String(file))];
			const missing = exported
				.flatMap(([, value]) => listTargets(value))
				.map((target) => target.replace(/^\.\//u, ''))
				.filter(
					(target) =>
						!shipped.some(
							(file) => target === file || target.startsWith(`${file}/`),
						),
				);

			expect(missing).toEqual([]);
		},
	);

	it.for(manifests)(
		'$path keeps zod out of the client that it exports',
		async ({ path }, { expect }) => {
			const exported = await readEntries(path, ['exports']);

			const client = exported.find(([name]) => name === './client')?.[1];
			if (typeof client !== 'string') return;

			const folder = path.replace(/package\.json$/u, '');
			const loaded = new Set<string>();
			await collectLoaded(
				folder,
				`${folder}${client.replace(/^\.\//u, '')}`,
				loaded,
			);

			expect([...loaded].filter((module) => ZOD.test(module))).toEqual([]);
		},
	);
});

describe('the catalogs', () => {
	it('give each tool that Vite+ bundles the version that Vite+ uses', async ({
		expect,
	}) => {
		const dependencies = await readEntries('node_modules/vite-plus/package.json', [
			'dependencies',
		]);
		const bundled = new Map(
			dependencies.map(([name, version]) => [
				name,
				typeof version === 'string' ? version.replace(/^=/u, '') : '',
			]),
		);
		const workspace = await read('pnpm-workspace.yaml');

		const mismatched = workspace
			.matchAll(CATALOG_ENTRY)
			.map((match) => ({
				name: match.groups?.name ?? '',
				version: match.groups?.version ?? '',
			}))
			.filter(({ name, version }) => {
				// A Vitest package that Vite+ does not bundle still has to match its Vitest.
				const expected =
					bundled.get(name) ??
					(name.startsWith('@vitest/') ? bundled.get('vitest') : undefined);

				return expected !== undefined && version !== expected;
			})
			.map(({ name, version }) => `${name}: ${version}`);

		expect([...mismatched]).toEqual([]);
	});
});

describe('every workspace', () => {
	it.for(workspaces)('$folder has tests', async ({ folder }, { expect }) => {
		expect(await find(`${folder}__tests__/**/*.test.ts`)).not.toEqual([]);
	});
});

describe('every Worker', () => {
	it('is found', ({ expect }) => {
		expect(workers).not.toEqual([]);
	});

	it.for(workers)(
		'$folder has a `cloudflare.config.ts`',
		async ({ folder }, { expect }) => {
			const config = `${folder}cloudflare.config.ts`;

			const paths = await find(config);
			expect(paths).toEqual([config]);
		},
	);

	it.for(workers)(
		'$folder lists exactly its secrets in `.env.example`, without a value',
		async ({ folder }, { expect }) => {
			const config = await read(`${folder}cloudflare.config.ts`);
			const example = await read(`${folder}.env.example`);

			const secrets = config
				.matchAll(SECRET_BINDING)
				.map((match) => `${match.groups?.name}=`);
			const listed = example
				.split('\n')
				.filter((line) => line !== '' && !line.startsWith('#'));

			expect(listed.toSorted()).toEqual([...secrets].toSorted());
		},
	);
});

describe('no workspace', () => {
	it('holds a Wrangler config', async ({ expect }) => {
		expect(await find('{packages,workers}/**/wrangler.{json,jsonc,toml}')).toEqual(
			[],
		);
	});
});
