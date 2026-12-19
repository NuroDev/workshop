import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { findStepCallback } from '#/oxlint/utils/workflow.ts';

// Array, `Map` and `Set` methods that change their receiver. `delete` and `clear` are
// left out, because a KV or R2 binding has a `delete()` that does I/O.
const MUTATING_METHODS = new Set([
	'add',
	'copyWithin',
	'fill',
	'pop',
	'push',
	'reverse',
	'set',
	'shift',
	'sort',
	'splice',
	'unshift',
]);

/**
 * Reads the start of a member chain without calls, such as `cache` for `cache.items`.
 */
function getRoot(node: ESTree.Node): ESTree.Node | null {
	let current = node;
	while (current.type === 'MemberExpression') {
		current = current.object;
	}

	return current.type === 'Identifier' || current.type === 'ThisExpression'
		? current
		: null;
}

function isWithin(node: ESTree.Node, ancestor: ESTree.Node): boolean {
	let current: ESTree.Node | null = node;
	while (current) {
		if (current === ancestor) return true;

		current = current.parent;
	}

	return false;
}

/**
 * Tells whether a name refers to a variable declared outside a callback. A global without
 * a declaration does not count.
 */
function isDeclaredOutside(
	identifier: ESTree.Node & { name: string },
	callback: ESTree.Node,
	source: SourceCode,
): boolean {
	let scope: ReturnType<SourceCode['getScope']> | null = source.getScope(identifier);
	while (scope) {
		const variable = scope.set.get(identifier.name);
		if (variable) {
			return !isWithin(variable.scope.block, callback);
		}

		scope = scope.upper;
	}

	return false;
}

type Change =
	| ESTree.AssignmentExpression
	| ESTree.CallExpression
	| ESTree.UnaryExpression
	| ESTree.UpdateExpression;

/**
 * Reads what a node changes: the target of an assignment, an update, or a `delete`, or
 * the receiver of a mutating method.
 */
function getChangedTarget(node: Change): ESTree.Node | null {
	if (node.type === 'AssignmentExpression') return node.left;
	if (node.type === 'UpdateExpression') return node.argument;
	if (node.type === 'UnaryExpression') {
		return node.operator === 'delete' ? node.argument : null;
	}

	const { callee } = node;
	return callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.property.type === 'Identifier' &&
		MUTATING_METHODS.has(callee.property.name)
		? callee.object
		: null;
}

export const noOuterStateInStep = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		function check(node: Change): void {
			const target = getChangedTarget(node);
			const root = target === null ? null : getRoot(target);
			if (root === null) return;

			const callback = findStepCallback(node);
			if (callback === null) return;
			if (
				root.type === 'Identifier' &&
				!isDeclaredOutside(root, callback, source)
			) {
				return;
			}

			context.report({
				data: { name: root.type === 'Identifier' ? root.name : 'this' },
				messageId: 'noOuterStateInStep',
				node,
			});
		}

		return {
			AssignmentExpression: check,
			CallExpression: check,
			UnaryExpression: check,
			UpdateExpression: check,
		};
	},
	meta: {
		docs: {
			description: `Disallow a \`step.do()\` callback from changing state declared outside it, because hibernation loses the change.`,
		},
		messages: {
			noOuterStateInStep: `Do not change \`{{ name }}\` from inside a step. A Workflow that hibernates loses it. Return the value from \`step.do()\` and use the result.`,
		},
		type: 'problem',
	},
});
