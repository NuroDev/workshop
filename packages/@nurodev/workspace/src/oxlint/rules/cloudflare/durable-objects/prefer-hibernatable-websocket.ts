import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

function hasName(node: ESTree.Node, name: string): boolean {
	return node.type === 'Identifier' && node.name === name;
}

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

	if (pattern.type === 'ObjectPattern') {
		return pattern.properties.flatMap((property) =>
			property.type === 'Property' ? listNames(property.value) : [],
		);
	}

	return [];
}

/**
 * Tells whether a node sits in a class that may be a Durable Object. A class that
 * inherits from one in another file counts, so only a Worker entrypoint is ruled out.
 */
function isInsideDurableObject(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node;
	while (current) {
		if (
			(current.type === 'ClassDeclaration' || current.type === 'ClassExpression') &&
			current.superClass
		) {
			return !hasName(current.superClass, 'WorkerEntrypoint');
		}

		current = current.parent;
	}

	return false;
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
				return hasName(node.callee, 'WebSocketPair');
			}
			if (node?.type === 'MemberExpression') {
				return isFromPair(node.object);
			}

			return (
				node?.type === 'CallExpression' &&
				node.callee.type === 'MemberExpression' &&
				hasName(node.callee.property, 'values') &&
				isFromPair(node.arguments[0])
			);
		}

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					callee.type !== 'MemberExpression' ||
					!hasName(callee.property, 'accept') ||
					!isFromPair(callee.object) ||
					!isInsideDurableObject(node)
				) {
					return;
				}

				context.report({
					messageId: 'preferHibernatableWebsocket',
					node,
				});
			},
			VariableDeclarator: (node): void => {
				if (!isFromPair(node.init)) return;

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
