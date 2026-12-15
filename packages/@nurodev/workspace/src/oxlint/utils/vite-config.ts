import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import type { ESTree } from 'vite-plus/lint/plugins';

const VITE_CONFIG = /(?:^|[\\/])vite\.config\.ts$/u;

/**
 * Tells whether a file is the `vite.config.ts` of a workspace.
 *
 * The root config sits beside `pnpm-workspace.yaml`, and is not a workspace config.
 *
 * @param filename Absolute path of the linted file
 * @returns Whether the file configures one workspace
 */
export function isWorkspaceViteConfig(filename: string): boolean {
	return (
		VITE_CONFIG.test(filename) &&
		!existsSync(new URL('pnpm-workspace.yaml', pathToFileURL(filename)))
	);
}

/**
 * Tells whether a file is the `vite.config.ts` of the repository root, which sits beside
 * `pnpm-workspace.yaml`.
 *
 * @param filename Absolute path of the linted file
 * @returns Whether the file configures the whole repository
 */
export function isRootViteConfig(filename: string): boolean {
	return (
		VITE_CONFIG.test(filename) &&
		existsSync(new URL('pnpm-workspace.yaml', pathToFileURL(filename)))
	);
}

/**
 * Tells whether a file has a sibling that exists on disk.
 *
 * @param filename Absolute path of the linted file
 * @param sibling Path relative to the directory of the file
 * @returns Whether the sibling exists
 */
export function hasSibling(filename: string, sibling: string): boolean {
	return existsSync(new URL(sibling, pathToFileURL(filename)));
}

/**
 * Finds the object a config file passes to `defineConfig`, directly or as the body of an
 * arrow function.
 *
 * @param program Root node of the config file
 * @returns The config object, or `undefined` when the file has another shape
 */
export function findConfigObject(
	program: ESTree.Program,
): ESTree.ObjectExpression | undefined {
	const exported = program.body.find(
		(statement) => statement.type === 'ExportDefaultDeclaration',
	);
	if (
		exported?.type !== 'ExportDefaultDeclaration' ||
		exported.declaration.type !== 'CallExpression'
	) {
		return undefined;
	}

	const [config] = exported.declaration.arguments;
	if (config?.type === 'ObjectExpression') {
		return config;
	}

	return config?.type === 'ArrowFunctionExpression' &&
		config.body.type === 'ObjectExpression'
		? config.body
		: undefined;
}

function isValueProperty(
	property: ESTree.ObjectPropertyKind,
): property is ESTree.ObjectProperty {
	return property.type === 'Property' && property.kind === 'init' && !property.method;
}

/**
 * Reads the name of a property, written as an identifier or as a string.
 *
 * @param property Property of an object literal, or member of a class
 * @returns The name, or `undefined` when it is computed
 */
export function getPropertyName(property: {
	computed: boolean;
	key: ESTree.Node;
}): string | undefined {
	const { computed, key } = property;
	if (key.type === 'Identifier') {
		return computed ? undefined : key.name;
	}

	return key.type === 'Literal' && typeof key.value === 'string'
		? key.value
		: undefined;
}

/**
 * Finds a property of an object literal by its name.
 *
 * @param object Object literal to search
 * @param name Name of the property, as an identifier or a string key
 * @returns The property, or `undefined` when the object does not set it
 */
export function findProperty(
	object: ESTree.ObjectExpression,
	name: string,
): ESTree.ObjectProperty | undefined {
	for (const property of object.properties) {
		if (!isValueProperty(property) || property.computed) {
			continue;
		}

		const { key } = property;
		const keyName = key.type === 'Identifier' ? key.name : undefined;
		const keyValue = key.type === 'Literal' ? key.value : undefined;
		if (keyName === name || keyValue === name) {
			return property;
		}
	}

	return undefined;
}

/**
 * Follows a path of property names through nested object literals.
 *
 * @param object Object literal to start from
 * @param path Names of the properties to follow, outermost first
 * @returns The object literal at the end of the path, or `undefined` when a step is
 *   missing or is not an object literal
 */
export function findObject(
	object: ESTree.ObjectExpression,
	path: Array<string>,
): ESTree.ObjectExpression | undefined {
	let current = object;
	for (const name of path) {
		const value = findProperty(current, name)?.value;
		if (value?.type !== 'ObjectExpression') {
			return undefined;
		}

		current = value;
	}

	return current;
}
