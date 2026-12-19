import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findClass, findConstructor, findMethod } from '#/oxlint/utils/class.ts';
import { isSchemaChange } from '#/oxlint/utils/durable-object.ts';

/**
 * Reads the name of a member, with a `#` for a private one, or `null` for a computed one.
 */
function getMemberName(key: ESTree.Node, computed: boolean): string | null {
	if (computed) return null;
	if (key.type === 'PrivateIdentifier') return `#${key.name}`;
	return key.type === 'Identifier' ? key.name : null;
}

/**
 * Reads the name of a method that a call invokes on `this`, such as `migrate` for
 * `this.migrate()`.
 */
function getThisMethod({ callee }: ESTree.CallExpression): string | null {
	if (callee.type !== 'MemberExpression' || callee.object.type !== 'ThisExpression') {
		return null;
	}

	return getMemberName(callee.property, callee.computed);
}

export const noSchemaOutsideConstructor = defineRule({
	create: (context) => {
		const changes: Array<ESTree.CallExpression> = [];
		const setupMethods = new Map<ESTree.Class | null, Set<string>>();

		return {
			CallExpression: (node): void => {
				if (isSchemaChange(node, context.sourceCode)) {
					changes.push(node);
					return;
				}

				const name = getThisMethod(node);
				const constructor = findConstructor(node);
				if (name === null || constructor === null) return;

				const owner = findClass(constructor);
				const names = setupMethods.get(owner) ?? new Set();
				names.add(name);
				setupMethods.set(owner, names);
			},
			'Program:exit': (): void => {
				for (const change of changes) {
					const method = findMethod(change);
					if (method?.kind === 'constructor') continue;

					const name = method
						? getMemberName(method.key, method.computed)
						: null;
					if (name !== null && setupMethods.get(findClass(change))?.has(name)) {
						continue;
					}

					context.report({
						messageId: 'noSchemaOutsideConstructor',
						node: change,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow \`CREATE\`, \`ALTER\` and \`DROP\` in SQL outside the constructor of a Durable Object, and the methods it calls, so the schema is ready before the first request runs.`,
		},
		messages: {
			noSchemaOutsideConstructor: `A request can run before this changes the schema. Run migrations in the constructor, inside \`this.ctx.blockConcurrencyWhile()\`, or in a method that the constructor calls, such as \`this.migrate()\`.`,
		},
		type: 'problem',
	},
});
