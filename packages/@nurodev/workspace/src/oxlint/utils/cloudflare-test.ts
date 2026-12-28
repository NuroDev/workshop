import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parseSync } from 'vite-plus';
import type { ParseResult } from 'vite-plus';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findProperty } from '#/oxlint/utils/vite-config.ts';

/**
 * Finds the options that a call passes to `cloudflareTest`, which runs the tests of a
 * workspace inside the Workers runtime.
 *
 * @param call Call to read
 * @returns The options, or `null` when the call is another one, or passes no object
 *   literal
 */
export function findTestOptions(
	call: ESTree.CallExpression,
): ESTree.ObjectExpression | null {
	const [options] = call.arguments;
	if (call.callee.type !== 'Identifier' || call.callee.name !== 'cloudflareTest') {
		return null;
	}

	return options?.type === 'ObjectExpression' ? options : null;
}

/**
 * Finds the object literal that a property of another one holds.
 *
 * @param object Object literal to search
 * @param name Name of the property
 * @returns The nested object, or `null` when the property is missing or holds something
 *   else
 */
export function findObject(
	object: ESTree.ObjectExpression,
	name: string,
): ESTree.ObjectExpression | null {
	const value = findProperty(object, name)?.value;
	return value?.type === 'ObjectExpression' ? value : null;
}

/**
 * Parses a file that a config file names by a relative path.
 *
 * @param config Path of the config file
 * @param path Path of the file to parse, relative to the config file
 * @returns The parsed file, or `null` when it does not exist
 */
export function parseBeside(config: string, path: string): ParseResult | null {
	const file = fileURLToPath(new URL(path, pathToFileURL(config)));
	if (!existsSync(file)) return null;

	return parseSync(file, readFileSync(file, 'utf8'), {
		// Oxlint gives a rule a tree without parentheses too.
		preserveParens: false,
	});
}
