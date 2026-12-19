import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMaybeDurableObject } from '#/oxlint/utils/durable-object.ts';

function findClass(node: ESTree.Node): ESTree.Node | null {
	let current = node.parent;
	while (current) {
		if (current.type === 'ClassDeclaration' || current.type === 'ClassExpression') {
			return current;
		}

		current = current.parent;
	}

	return null;
}

function isFetchMethod(node: ESTree.MethodDefinition): boolean {
	return (
		node.kind === 'method' &&
		!node.static &&
		!node.computed &&
		node.key.type === 'Identifier' &&
		node.key.name === 'fetch'
	);
}

export const preferRpc = defineRule({
	create: (context) => {
		const fetchMethods: Array<ESTree.MethodDefinition> = [];
		const upgradingClasses = new Set<ESTree.Node | null>();

		function collectFetch(node: ESTree.Class): void {
			if (!isMaybeDurableObject(node)) return;

			for (const member of node.body.body) {
				if (member.type !== 'MethodDefinition' || !isFetchMethod(member))
					continue;

				fetchMethods.push(member);
			}
		}

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					callee.type !== 'MemberExpression' ||
					callee.property.type !== 'Identifier' ||
					callee.property.name !== 'acceptWebSocket'
				) {
					return;
				}

				upgradingClasses.add(findClass(node));
			},
			ClassDeclaration: collectFetch,
			ClassExpression: collectFetch,
			'Program:exit': (): void => {
				for (const method of fetchMethods) {
					if (upgradingClasses.has(method.parent.parent)) continue;

					context.report({
						messageId: 'preferRpc',
						node: method.key,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a \`fetch()\` method on a Durable Object that never calls \`acceptWebSocket()\`, so callers use typed RPC methods.`,
		},
		messages: {
			preferRpc: `Callers of this \`fetch()\` build a \`Request\` and parse a \`Response\`, with no types across the boundary. Expose each operation as a public method, and call it on the stub, such as \`await stub.sendMessage(text)\`. Keep \`fetch()\` only to accept a WebSocket with \`this.ctx.acceptWebSocket()\`.`,
		},
		type: 'suggestion',
	},
});
