import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Result } from 'better-result';
import { parseSync } from 'vite-plus';
import { defineRule } from 'vite-plus/lint/plugins';

import { listEntries } from '#/testing/repository.ts';

type Options = Record<
	'restrictions',
	Array<Record<'export' | 'message' | 'pattern', string>>
>;

/**
 * Files that lead to a file, from the file itself back to the entry.
 */
type Chain = [string, ...Array<string>];

interface ValueImport {
	range: [number, number];
	specifier: string;
}

const QUOTE = /^['"`]/u;
const QUOTES = /['"`]/gu;

function findManifest(folder: URL): URL | null {
	const manifest = new URL('package.json', folder);
	if (existsSync(manifest)) return manifest;

	const parent = new URL('..', folder);
	return parent.href === folder.href ? null : findManifest(parent);
}

function readExports(manifest: string): Map<string, unknown> {
	const content = Result.try<unknown>(() =>
		JSON.parse(readFileSync(manifest, 'utf8')),
	).unwrapOr(null);
	const exported = listEntries(content).find(([name]) => name === 'exports')?.[1];

	return new Map(listEntries(exported));
}

function listTargets(value: unknown): Array<string> {
	if (typeof value === 'string') return [value];
	return listEntries(value).flatMap(([, nested]) => listTargets(nested));
}

function listValueImports(file: string, source: string): Array<ValueImport> {
	const { dynamicImports, staticExports, staticImports } = parseSync(
		file,
		source,
	).module;

	const statements = [
		...staticImports
			.filter(
				({ entries }) =>
					entries.length === 0 || entries.some(({ isType }) => !isType),
			)
			.map(({ moduleRequest }) => moduleRequest),
		...staticExports.flatMap(
			({ entries }) => entries.find(({ isType }) => !isType)?.moduleRequest ?? [],
		),
	];
	const calls = dynamicImports
		.map(({ moduleRequest: { end, start } }) => ({
			end,
			start,
			value: source.slice(start, end),
		}))
		.filter(({ value }) => QUOTE.test(value));

	return [...statements, ...calls].map(({ end, start, value }) => ({
		range: [start, end],
		specifier: value.replaceAll(QUOTES, ''),
	}));
}

function listLocalImports(file: string, folder: string): Array<string> {
	const { resolve } = createRequire(file);

	return listValueImports(file, readFileSync(file, 'utf8'))
		.map(({ specifier }) => Result.try(() => resolve(specifier)).unwrapOr(''))
		.filter((path) => path.startsWith(folder));
}

function findChain(entries: Array<string>, file: string, folder: string): Chain | null {
	const seen = new Set(entries);
	const chains = entries.map((entry): Chain => [entry]);

	// The loop also visits the chains that it appends, so it searches breadth first
	// and finds the shortest chain.
	for (const chain of chains) {
		const [last] = chain;
		if (last === file) return chain;

		for (const path of listLocalImports(last, folder)) {
			if (seen.has(path)) continue;

			seen.add(path);
			chains.push([path, ...chain]);
		}
	}

	return null;
}

export const noRestrictedExportImports = defineRule({
	create: (context) => {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Oxlint types options as JSON. The schema and the default options guarantee this shape.
		const [{ restrictions }] = context.options as [Options];

		return {
			Program: (): void => {
				const manifest = findManifest(
					new URL('.', pathToFileURL(context.filename)),
				);
				// No file can import one that is not saved yet.
				if (manifest === null || !existsSync(context.filename)) return;

				// Node.js resolves an import to its real path, so compare real paths.
				const file = realpathSync(context.filename);
				const root = pathToFileURL(realpathSync(manifest));
				const folder = fileURLToPath(new URL('.', root));
				const exported = readExports(fileURLToPath(root));

				for (const restriction of restrictions) {
					const targets = listTargets(exported.get(restriction.export));
					if (targets.length === 0) continue;

					const pattern = new RegExp(restriction.pattern, 'u');
					const imports = listValueImports(
						file,
						context.sourceCode.text,
					).filter(({ specifier }) => pattern.test(specifier));
					if (imports.length === 0) continue;

					const entries = targets
						.map((target) => fileURLToPath(new URL(target, root)))
						.filter((entry) => existsSync(entry));
					const chain = findChain(entries, file, folder);
					if (chain === null) continue;

					for (const { range, specifier } of imports) {
						context.report({
							data: {
								chain: chain
									.toReversed()
									.map((path) => path.slice(folder.length))
									.join(' > '),
								export: restriction.export,
								message: restriction.message,
								specifier,
							},
							messageId: 'noRestrictedExportImports',
							node: {
								range,
							},
						});
					}
				}
			},
		};
	},
	meta: {
		defaultOptions: [
			{
				restrictions: [],
			},
		],
		docs: {
			description: `Disallow an import of a restricted module in each file that a package export loads, directly or through other files of the package.`,
		},
		messages: {
			noRestrictedExportImports: `Remove this import of \`{{specifier}}\`. The \`{{export}}\` export of this package loads this file ({{chain}}). {{message}}`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					restrictions: {
						description: `Modules that the files behind a package export must not load.`,
						items: {
							additionalProperties: false,
							properties: {
								export: {
									description: `Key of \`exports\` in the nearest \`package.json\`, such as \`./client\`.`,
									type: 'string',
								},
								message: {
									description: `Why the export must not load the module.`,
									type: 'string',
								},
								pattern: {
									description: `Regular expression that matches the import specifiers to disallow.`,
									type: 'string',
								},
							},
							required: ['export', 'message', 'pattern'],
							type: 'object',
						},
						type: 'array',
					},
				},
				type: 'object',
			},
		],
		type: 'problem',
	},
});
