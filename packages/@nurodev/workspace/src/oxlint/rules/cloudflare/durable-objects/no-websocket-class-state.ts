import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { findClass } from '#/oxlint/utils/class.ts';
import { isAcceptWebSocket } from '#/oxlint/utils/durable-object.ts';

const WEBSOCKET = /\bWebSocket\b/u;

/**
 * Tells whether a class field holds WebSockets, from its type or from the type arguments
 * of the collection it starts with, such as `new Map<WebSocket, Session>()`.
 */
function holdsWebSockets(field: ESTree.PropertyDefinition, source: SourceCode): boolean {
	const { typeAnnotation, value } = field;
	const typeArguments = value?.type === 'NewExpression' ? value.typeArguments : null;

	return [typeAnnotation, typeArguments].some((node) =>
		node ? WEBSOCKET.test(source.getText(node)) : false,
	);
}

export const noWebsocketClassState = defineRule({
	create: (context) => {
		const fields: Array<ESTree.PropertyDefinition> = [];
		const upgradingClasses = new Set<ESTree.Node | null>();

		function collectFields(node: ESTree.Class): void {
			for (const member of node.body.body) {
				if (member.type !== 'PropertyDefinition' || member.static) continue;
				if (!holdsWebSockets(member, context.sourceCode)) continue;

				fields.push(member);
			}
		}

		return {
			CallExpression: (node): void => {
				if (!isAcceptWebSocket(node)) return;

				upgradingClasses.add(findClass(node));
			},
			ClassDeclaration: collectFields,
			ClassExpression: collectFields,
			'Program:exit': (): void => {
				for (const field of fields) {
					if (!upgradingClasses.has(field.parent.parent)) continue;

					context.report({
						messageId: 'noWebsocketClassState',
						node: field.key,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a class field that holds WebSockets in a Durable Object that accepts hibernatable WebSockets, because hibernation empties it.`,
		},
		messages: {
			noWebsocketClassState: `The Durable Object can hibernate while its WebSockets stay open, and on waking it runs the constructor again, so this field comes back empty. List the sockets with \`this.ctx.getWebSockets()\`, and keep the state of each in \`ws.serializeAttachment()\`.`,
		},
		type: 'problem',
	},
});
