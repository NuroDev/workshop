import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getStorageAccess, isIoCall } from '#/oxlint/utils/durable-object.ts';
import type { StorageAccess } from '#/oxlint/utils/durable-object.ts';
import { findFunction } from '#/oxlint/utils/function.ts';

/**
 * A storage read or write in a function, or an `await` on I/O that storage does not
 * guard.
 */
interface Event {
	end: number;
	kind: StorageAccess | 'io';
	node: ESTree.Node;
}

/**
 * Finds the `await` that waits on an I/O call in the same function, such as the `await`
 * of `await Promise.all([fetch(url)])`.
 */
function findAwait(node: ESTree.Node): ESTree.Node | null {
	let current = node.parent;
	while (current) {
		if (current.type === 'AwaitExpression') return current;
		if (
			current.type === 'ArrowFunctionExpression' ||
			current.type === 'FunctionDeclaration' ||
			current.type === 'FunctionExpression'
		) {
			return null;
		}

		current = current.parent;
	}

	return null;
}

export const noIoBetweenReadAndWrite = defineRule({
	create: (context) => {
		const events = new Map<ESTree.Node | null, Array<Event>>();

		function record(node: ESTree.Node, kind: Event['kind']): void {
			const owner = findFunction(node);
			const list = events.get(owner) ?? [];
			list.push({ end: node.end, kind, node });
			events.set(owner, list);
		}

		return {
			CallExpression: (node): void => {
				const access = getStorageAccess(node, context.sourceCode);
				if (access !== null) {
					record(node, access);
					return;
				}

				if (!isIoCall(node)) return;

				const wait = findAwait(node);
				if (wait !== null) {
					record(wait, 'io');
				}
			},
			'Program:exit': (): void => {
				for (const list of events.values()) {
					const ordered = list.toSorted((a, b) => a.end - b.end);

					let hasRead = false;
					let isStale = false;
					for (const { kind, node } of ordered) {
						if (kind === 'read') {
							hasRead = true;
							isStale = false;
							continue;
						}

						if (kind === 'io') {
							isStale = hasRead;
							continue;
						}

						if (!isStale) continue;

						context.report({
							messageId: 'noIoBetweenReadAndWrite',
							node,
						});
					}
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a storage read, then an \`await\` on I/O, then a storage write in one function, because other requests can change storage while the I/O runs.`,
		},
		messages: {
			noIoBetweenReadAndWrite: `Other requests to this Durable Object can run while the I/O since the last storage read is awaited, so this write may act on a stale value. Read again after the I/O, and compare before writing.`,
		},
		type: 'problem',
	},
});
