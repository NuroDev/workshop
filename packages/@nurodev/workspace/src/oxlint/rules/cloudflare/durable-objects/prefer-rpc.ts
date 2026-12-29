import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findClass } from '#/oxlint/utils/class.ts';
import {
	isAcceptWebSocket,
	isMaybeDurableObject,
} from '#/oxlint/utils/durable-object.ts';

const WEBSOCKET_HANDLERS = new Set([
	'webSocketClose',
	'webSocketError',
	'webSocketMessage',
]);

function getMethodName(node: ESTree.MethodDefinition): string | null {
	if (node.kind !== 'method' || node.static || node.computed) return null;
	if (node.key.type !== 'Identifier') return null;

	return node.key.name;
}

export const preferRpc = defineRule({
	create: (context) => {
		const fetchMethods: Array<ESTree.MethodDefinition> = [];
		const upgradingClasses = new Set<ESTree.Node | null>();

		function collectFetch(node: ESTree.Class): void {
			if (!isMaybeDurableObject(node)) return;

			for (const member of node.body.body) {
				if (member.type !== 'MethodDefinition') continue;

				const name = getMethodName(member);
				if (name === 'fetch') fetchMethods.push(member);
				// The runtime calls a handler only for a socket that `acceptWebSocket()` took, so the class accepts one somewhere this rule cannot see.
				if (name !== null && WEBSOCKET_HANDLERS.has(name)) {
					upgradingClasses.add(node);
				}
			}
		}

		return {
			CallExpression: (node): void => {
				if (!isAcceptWebSocket(node)) return;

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
			description: `Disallow a \`fetch()\` method on a Durable Object that neither calls \`acceptWebSocket()\` nor defines a WebSocket handler, such as \`webSocketMessage()\`, so callers use typed RPC methods.`,
		},
		messages: {
			preferRpc: `Callers of this \`fetch()\` build a \`Request\` and parse a \`Response\`, with no types across the boundary. Expose each operation as a public method, and call it on the stub, such as \`await stub.sendMessage(text)\`. Keep \`fetch()\` only to accept a WebSocket with \`this.ctx.acceptWebSocket()\`.`,
		},
		type: 'suggestion',
	},
});
