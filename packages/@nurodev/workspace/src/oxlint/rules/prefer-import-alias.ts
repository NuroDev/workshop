import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const RELATIVE_SPECIFIER = /^\.{1,2}\//u;

interface Alias {
	/** Absolute directory the alias points at. */
	directory: string;
	/** Alias up to its wildcard, such as `#/`. */
	prefix: string;
}

function findPackageRoot(filename: string): string | undefined {
	let directory = dirname(filename);
	while (!existsSync(join(directory, 'package.json'))) {
		const parent = dirname(directory);
		if (parent === directory) {
			return undefined;
		}

		directory = parent;
	}

	return directory;
}

/**
 * Reads the wildcard aliases a package declares in its `package.json` `imports` field.
 *
 * Only string targets with a trailing wildcard are aliases, such as `"#/*": "./src/*"`.
 *
 * @param packageRoot Absolute directory holding the `package.json`
 * @returns The aliases, most specific directory first
 */
function readAliases(packageRoot: string): Array<Alias> {
	let manifest: unknown;
	// oxlint-disable-next-line nurodev/no-try-catch -- A lint plugin stays free of runtime dependencies such as `better-result`.
	try {
		manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
	} catch {
		return [];
	}

	if (typeof manifest !== 'object' || manifest === null || !('imports' in manifest)) {
		return [];
	}

	const { imports } = manifest;
	if (typeof imports !== 'object' || imports === null) {
		return [];
	}

	return Object.entries(imports)
		.flatMap(([key, target]) =>
			typeof target === 'string' && key.endsWith('*') && target.endsWith('*')
				? [
						{
							directory: resolve(packageRoot, target.slice(0, -1)),
							prefix: key.slice(0, -1),
						},
					]
				: [],
		)
		.toSorted((a, b) => b.directory.length - a.directory.length);
}

/**
 * Rewrites a relative import specifier to the `package.json` `imports` alias covering it.
 *
 * @param specifier Import specifier as written in the source
 * @param filename Absolute path of the importing file
 * @returns The aliased specifier, or `undefined` when no alias covers the import
 */
export function getImportAlias(specifier: string, filename: string): string | undefined {
	if (!RELATIVE_SPECIFIER.test(specifier)) {
		return undefined;
	}

	const packageRoot = findPackageRoot(filename);
	if (packageRoot === undefined) {
		return undefined;
	}

	const queryStart = specifier.indexOf('?');
	const path = queryStart === -1 ? specifier : specifier.slice(0, queryStart);
	const query = queryStart === -1 ? '' : specifier.slice(queryStart);
	const target = resolve(dirname(filename), path);

	for (const alias of readAliases(packageRoot)) {
		const subpath = relative(alias.directory, target);
		if (subpath !== '' && !subpath.startsWith('..') && !isAbsolute(subpath)) {
			return `${alias.prefix}${subpath.split(sep).join('/')}${query}`;
		}
	}

	return undefined;
}

export const preferImportAlias = defineRule({
	create: (context) => {
		function check(source: ESTree.Expression | null): void {
			if (source?.type !== 'Literal' || typeof source.value !== 'string') {
				return;
			}

			const alias = getImportAlias(source.value, context.filename);
			if (alias === undefined) {
				return;
			}

			const quote = source.raw?.startsWith('"') ? '"' : "'";
			context.report({
				data: { alias, specifier: source.value },
				fix: (fixer) => fixer.replaceText(source, `${quote}${alias}${quote}`),
				messageId: 'preferAlias',
				node: source,
			});
		}

		return {
			ExportAllDeclaration: (node): void => check(node.source),
			ExportNamedDeclaration: (node): void => check(node.source),
			ImportDeclaration: (node): void => check(node.source),
			ImportExpression: (node): void => check(node.source),
		};
	},
	meta: {
		docs: {
			description: `Require the \`package.json\` \`imports\` alias over a relative path when one covers the import.`,
		},
		fixable: 'code',
		messages: {
			preferAlias: `Import '{{alias}}' instead of the relative path '{{specifier}}'.`,
		},
		type: 'suggestion',
	},
});
