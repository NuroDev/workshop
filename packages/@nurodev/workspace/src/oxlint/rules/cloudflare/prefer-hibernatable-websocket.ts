import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';
import { findClass } from '#/oxlint/utils/class.ts';
import { isDurableObject } from '#/oxlint/utils/durable-object.ts';

/**
 * Lists the names that a declaration such as `const { 0: client, 1: server }` creates.
 */
function listNames(pattern: ESTree.Node): Array<string> {
	if (pattern.type === 'Identifier') {
		return [pattern.name];
	}
	if (pattern.type === 'ArrayPattern') {
		return pattern.elements.flatMap((element) => (element ? listNames(element) : []));
	}

	return pattern.type === 'ObjectPattern'
		? pattern.properties.flatMap((property) =>
				property.type === 'Property' ? listNames(property.value) : [],
			)
		: [];
}

export const preferHibernatableWebsocket = defineRule({
	create: (context) => {
		const pairNames = new Set<string>();

		/**
		 * Tells whether an expression is a `WebSocketPair`, or one of its two sockets. A
		 * socket from elsewhere is an outgoing connection, which cannot hibernate.
		 */
		function isFromPair(node: ESTree.Node | null | undefined): boolean {
			if (node?.type === 'Identifier') {
				return pairNames.has(node.name);
			}
			if (node?.type === 'NewExpression') {
				return getLastName(node.callee) === 'WebSocketPair';
			}
			if (node?.type === 'MemberExpression') {
				return isFromPair(node.object);
			}

			return (
				node?.type === 'CallExpression' &&
				getLastName(node.callee) === 'values' &&
				isFromPair(node.arguments[0])
			);
		}

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					callee.type !== 'MemberExpression' ||
					getLastName(callee) !== 'accept' ||
					!isFromPair(callee.object)
				) {
					return;
				}

				const owner = findClass(node);
				if (owner === undefined || !isDurableObject(owner, context)) {
					return;
				}

				context.report({ messageId: 'preferHibernatableWebsocket', node });
			},
			VariableDeclarator: (node): void => {
				if (!isFromPair(node.init)) {
					return;
				}

				for (const name of listNames(node.id)) {
					pairNames.add(name);
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Prefer \`ctx.acceptWebSocket()\` over \`accept()\` in a Durable Object, so the object can hibernate while its clients stay connected.`,
		},
		messages: {
			preferHibernatableWebsocket: `\`accept()\` keeps the Durable Object in memory, and billed, for as long as the client is connected. Call \`this.ctx.acceptWebSocket()\`, and handle messages in \`webSocketMessage()\`.`,
		},
		type: 'problem',
	},
});
