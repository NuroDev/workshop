import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getStorageAccess } from '#/oxlint/utils/durable-object.ts';
import { findFunction } from '#/oxlint/utils/function.ts';

/**
 * A storage write in a function, or an `await` where the function yields.
 */
interface Event {
	end: number;
	kind: 'await' | 'write';
	node: ESTree.Node;
}

export const noAwaitBetweenWrites = defineRule({
	create: (context) => {
		const events = new Map<ESTree.Node | null, Array<Event>>();

		function record(node: ESTree.Node, kind: Event['kind']): void {
			const owner = findFunction(node);
			const list = events.get(owner) ?? [];
			list.push({ end: node.end, kind, node });
			events.set(owner, list);
		}

		return {
			AwaitExpression: (node): void => {
				record(node, 'await');
			},
			CallExpression: (node): void => {
				if (getStorageAccess(node, context.sourceCode) === 'write') {
					record(node, 'write');
				}
			},
			'Program:exit': (): void => {
				for (const list of events.values()) {
					// A call ends where the `await` that wraps it ends, and it runs first.
					const ordered = list.toSorted(
						(a, b) =>
							a.end - b.end ||
							Number(a.kind === 'await') - Number(b.kind === 'await'),
					);

					let hasWritten = false;
					let hasAwaited = false;
					for (const { kind, node } of ordered) {
						if (kind === 'await') {
							hasAwaited = hasWritten;
							continue;
						}

						if (hasAwaited) {
							context.report({
								messageId: 'noAwaitBetweenWrites',
								node,
							});
						}

						hasWritten = true;
						hasAwaited = false;
					}
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow an \`await\` between two storage writes in one function, because it splits them into separate commits.`,
		},
		messages: {
			noAwaitBetweenWrites: `An \`await\` runs between this write and the one before it, so they commit separately, and a failure here leaves the earlier write in place. Drop the \`await\` on the writes, because output gates hold the response until they land. Or batch them with \`put({ ... })\` or \`transactionSync()\`.`,
		},
		type: 'problem',
	},
});
