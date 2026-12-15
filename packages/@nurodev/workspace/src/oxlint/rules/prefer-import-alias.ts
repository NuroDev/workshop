import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const RELATIVE_SPECIFIER = /^\.{1,2}\//u;

interface Alias {
	/**
	 * File URL the alias points at, up to its wildcard.
	 */
	directory: string;
	/**
	 * Alias up to its wildcard, such as `#/`.
	 */
	prefix: string;
}

function findPackageRoot(file: URL): URL | undefined {
	let directory = new URL('.', file);
	while (!existsSync(new URL('package.json', directory))) {
		const parent = new URL('..', directory);
		if (parent.href === directory.href) {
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
 * @param packageRoot Directory holding the `package.json`
 * @returns The aliases, most specific directory first
 */
function readAliases(packageRoot: URL): Array<Alias> {
	let manifest: unknown;
	// oxlint-disable-next-line nurodev/result/no-try-catch -- A lint plugin stays free of runtime dependencies such as `better-result`.
	try {
		// oxlint-disable-next-line nurodev/schema/no-throwing-parse -- A lint plugin stays free of runtime dependencies such as `better-result`.
		manifest = JSON.parse(readFileSync(new URL('package.json', packageRoot), 'utf8'));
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
							directory: new URL(target.slice(0, -1), packageRoot).href,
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

	const file = pathToFileURL(filename);
	const packageRoot = findPackageRoot(file);
	if (packageRoot === undefined) {
		return undefined;
	}

	const queryStart = specifier.indexOf('?');
	const path = queryStart === -1 ? specifier : specifier.slice(0, queryStart);
	const query = queryStart === -1 ? '' : specifier.slice(queryStart);
	const target = new URL(path, file).href;

	for (const alias of readAliases(packageRoot)) {
		if (target.startsWith(alias.directory) && target !== alias.directory) {
			const subpath = decodeURI(target.slice(alias.directory.length));
			return `${alias.prefix}${subpath}${query}`;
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
