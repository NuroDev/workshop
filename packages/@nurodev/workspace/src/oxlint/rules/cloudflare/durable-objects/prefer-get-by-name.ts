import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

/**
 * Reads the object that a call invokes a method on, such as `ns` for `ns.get(id)`.
 */
function getReceiver(node: ESTree.CallExpression, method: string): ESTree.Node | null {
	const { callee } = node;
	if (
		callee.type !== 'MemberExpression' ||
		callee.property.type !== 'Identifier' ||
		callee.property.name !== method
	) {
		return null;
	}

	return callee.object;
}

/**
 * Reads the value that a `const` starts with, such as `ns.idFromName(name)` for `id` in
 * `const id = ns.idFromName(name)`.
 */
function resolveConstant(
	node: ESTree.IdentifierReference,
	source: SourceCode,
): ESTree.Node | null {
	let scope: ReturnType<SourceCode['getScope']> | null = source.getScope(node);
	while (scope) {
		const variable = scope.set.get(node.name);
		if (variable) {
			const [definition] = variable.defs;
			if (
				definition?.node.type !== 'VariableDeclarator' ||
				definition.parent?.type !== 'VariableDeclaration' ||
				definition.parent.kind !== 'const'
			) {
				return null;
			}

			return definition.node.init;
		}

		scope = scope.upper;
	}

	return null;
}

export const preferGetByName = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		return {
			CallExpression: (node): void => {
				const namespace = getReceiver(node, 'get');
				const [id, ...options] = node.arguments;
				if (namespace === null || id === undefined) return;

				const idCall =
					id.type === 'Identifier' ? resolveConstant(id, source) : id;
				if (idCall?.type !== 'CallExpression' || idCall.arguments.length !== 1) {
					return;
				}

				const idNamespace = getReceiver(idCall, 'idFromName');
				if (
					idNamespace === null ||
					source.getText(idNamespace) !== source.getText(namespace)
				) {
					return;
				}

				const args = [...idCall.arguments, ...options].map((arg) =>
					source.getText(arg),
				);
				context.report({
					// A `const` may have other readers, so only an inline id is rewritten.
					fix: (fixer) =>
						idCall === id
							? fixer.replaceText(
									node,
									`${source.getText(namespace)}.getByName(${args.join(', ')})`,
								)
							: null,
					messageId: 'preferGetByName',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Prefer \`ns.getByName(name)\` over \`ns.get(ns.idFromName(name))\`.`,
		},
		fixable: 'code',
		messages: {
			preferGetByName: `Call \`getByName(name)\` on the namespace. It takes the same options as \`get()\`, and needs no \`DurableObjectId\`.`,
		},
		type: 'suggestion',
	},
});
