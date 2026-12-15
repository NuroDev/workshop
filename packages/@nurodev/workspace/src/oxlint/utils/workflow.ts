import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';

const STEP_METHODS = new Set(['do', 'sleep', 'sleepUntil', 'waitForEvent']);

/**
 * Reads the method that a call invokes on the `step` of a Workflow, such as `sleep` for
 * `step.sleep()`.
 *
 * @param call Call to read
 * @returns The name of the method, or `undefined` for a call of another object
 */
export function getStepMethod(call: ESTree.CallExpression): string | undefined {
	const { callee } = call;
	return callee.type === 'MemberExpression' &&
		!callee.computed &&
		getLastName(callee.object) === 'step'
		? getLastName(callee)
		: undefined;
}

/**
 * Tells whether a call is a step of a Workflow, such as `step.do()` or `step.sleep()`.
 *
 * @param call Call to check
 * @returns Whether the Workflow runs the call as a step
 */
export function isStepCall(call: ESTree.CallExpression): boolean {
	return STEP_METHODS.has(getStepMethod(call) ?? '');
}

/**
 * Finds the `step.do()` call of a Workflow that runs a node, as a part of its callback or
 * of its rollback handler.
 *
 * The other arguments, such as the name of the step, do not count. The Workflow computes
 * them before the step starts.
 *
 * @param node Node to start from
 * @returns The innermost call, or `undefined` when no step runs the node
 */
export function findEnclosingStep(node: ESTree.Node): ESTree.CallExpression | undefined {
	let isInFunction = false;
	let current: ESTree.Node | null = node;
	while (current) {
		if (
			isInFunction &&
			current.type === 'CallExpression' &&
			getStepMethod(current) === 'do'
		) {
			return current;
		}

		isInFunction ||=
			current.type === 'ArrowFunctionExpression' ||
			current.type === 'FunctionExpression';
		current = current.parent;
	}

	return undefined;
}

/**
 * Tells whether a function takes the `step` of a Workflow, as `run()` and its helpers do.
 */
function hasStepParameter(node: ESTree.Node): boolean {
	const isFunction =
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression';
	return (
		isFunction &&
		node.params.some((param) => {
			if (param.type === 'ObjectPattern') {
				return param.properties.some(
					(property) =>
						property.type === 'Property' &&
						getLastName(property.value) === 'step',
				);
			}

			return param.type === 'Identifier' && param.name === 'step';
		})
	);
}

/**
 * Tells whether a Workflow runs a node again each time it resumes. It does so for all the
 * code around its steps, and reads the saved result of a step that is done.
 *
 * @param node Node to check
 * @returns Whether a function that takes a `step` contains the node, and no step runs it
 */
export function isReplayed(node: ESTree.Node): boolean {
	if (findEnclosingStep(node) !== undefined) {
		return false;
	}

	let current: ESTree.Node | null = node;
	while (current) {
		if (hasStepParameter(current)) {
			return true;
		}

		current = current.parent;
	}

	return false;
}
