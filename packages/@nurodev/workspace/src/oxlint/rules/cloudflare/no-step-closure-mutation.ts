import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree, Variable } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';
import { findEnclosingStep } from '#/oxlint/utils/workflow.ts';

const COLLECTIONS = new Set(['Array', 'Map', 'Set']);
const MUTATING_METHODS = new Set([
	'add',
	'clear',
	'copyWithin',
	'delete',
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
 * Finds the variable or the `this` that a member access starts from.
 */
function getOwner(target: ESTree.Node): ESTree.Node {
	let owner = target;
	while (owner.type === 'MemberExpression') {
		owner = owner.object;
	}

	return owner;
}

/**
 * Tells whether a variable starts as an array, a `Map` or a `Set`. A method such as
 * `delete()` of another object, such as a KV namespace, may be a request.
 */
function isCollection(variable: Variable): boolean {
	return variable.defs.some(({ node }) => {
		const init = node.type === 'VariableDeclarator' ? node.init : undefined;
		return (
			init?.type === 'ArrayExpression' ||
			(init?.type === 'NewExpression' &&
				COLLECTIONS.has(getLastName(init.callee) ?? ''))
		);
	});
}

export const noStepClosureMutation = defineRule({
	create: (context) => {
		const { sourceCode } = context;

		/**
		 * Finds the variable that an identifier stands for, when the step around the
		 * identifier does not declare it.
		 */
		function findOuterVariable(
			identifier: ESTree.Node,
			step: ESTree.CallExpression,
		): Variable | undefined {
			if (identifier.type !== 'Identifier') {
				return undefined;
			}

			let scope: ReturnType<typeof sourceCode.getScope> | null =
				sourceCode.getScope(identifier);
			while (scope && !scope.set.has(identifier.name)) {
				scope = scope.upper;
			}

			const variable = scope?.set.get(identifier.name);
			const isOuter = variable?.defs.every(
				({ name }) => name.start < step.start || name.end > step.end,
			);
			return isOuter ? variable : undefined;
		}

		function checkAssignment(node: ESTree.Node, target: ESTree.Node): void {
			const step = findEnclosingStep(node);
			if (step === undefined) {
				return;
			}

			const owner = getOwner(target);
			if (owner.type !== 'ThisExpression' && !findOuterVariable(owner, step)) {
				return;
			}

			context.report({
				data: { name: sourceCode.getText(target) },
				messageId: 'noStepClosureMutation',
				node,
			});
		}

		return {
			AssignmentExpression: (node): void => {
				checkAssignment(node, node.left);
			},
			CallExpression: (node): void => {
				const { callee } = node;
				const step = findEnclosingStep(node);
				if (
					step === undefined ||
					callee.type !== 'MemberExpression' ||
					callee.computed ||
					!MUTATING_METHODS.has(getLastName(callee) ?? '')
				) {
					return;
				}

				const variable = findOuterVariable(callee.object, step);
				if (!variable || !isCollection(variable)) {
					return;
				}

				context.report({
					data: { name: variable.name },
					messageId: 'noStepClosureMutation',
					node,
				});
			},
			UpdateExpression: (node): void => {
				checkAssignment(node, node.argument);
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a Workflow step that changes a value from outside the step, because the Workflow loses the change when it resumes.`,
		},
		messages: {
			noStepClosureMutation: `This step changes \`{{name}}\`, which lives outside the step. A Workflow that resumes does not run the step again, so the change is lost. Return the value from the step instead.`,
		},
		type: 'problem',
	},
});
