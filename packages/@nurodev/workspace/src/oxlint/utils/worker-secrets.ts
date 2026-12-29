import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { Visitor, parseSync } from 'vite-plus';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findProperty } from '#/oxlint/utils/vite-config.ts';

function isSecretBinding(value: ESTree.Node): boolean {
	return (
		value.type === 'CallExpression' &&
		value.callee.type === 'MemberExpression' &&
		value.callee.object.type === 'Identifier' &&
		value.callee.object.name === 'bindings' &&
		value.callee.property.type === 'Identifier' &&
		value.callee.property.name === 'secret'
	);
}

/**
 * Lists the secrets that a `cloudflare.config.ts` binds with `bindings.secret()`.
 *
 * @param node Object literal in the config, read only when its `worker` is an object
 * @returns The property that binds each secret, by the name of the secret
 */
export function listSecrets(node: ESTree.ObjectExpression): Map<string, ESTree.Node> {
	const secrets = new Map<string, ESTree.Node>();
	const worker = findProperty(node, 'worker')?.value;
	if (worker?.type !== 'ObjectExpression') return secrets;

	const env = findProperty(worker, 'env')?.value;
	if (env?.type !== 'ObjectExpression') return secrets;

	for (const property of env.properties) {
		if (
			property.type === 'Property' &&
			property.key.type === 'Identifier' &&
			isSecretBinding(property.value)
		) {
			secrets.set(property.key.name, property);
		}
	}

	return secrets;
}

/**
 * Reads the names of the secrets that another `cloudflare.config.ts` binds.
 *
 * @param config URL of the config file
 * @returns The names, or none when the file does not exist
 */
export function readSecretNames(config: URL): Array<string> {
	if (!existsSync(config)) return [];

	const names: Array<string> = [];
	const { program } = parseSync(fileURLToPath(config), readFileSync(config, 'utf8'), {
		// Oxlint gives a rule a tree without parentheses too.
		preserveParens: false,
	});
	const visitor = new Visitor({
		ObjectExpression: (node): void => {
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The parser returns the nodes that Oxlint gives a rule, without `loc`, which nothing here reads.
			const secrets = listSecrets(node as ESTree.ObjectExpression);
			names.push(...secrets.keys());
		},
	});
	visitor.visit(program);

	return names;
}
