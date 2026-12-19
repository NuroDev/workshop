import type { ESTree } from 'vite-plus/lint/plugins';

import { findClass, findMethod } from '#/oxlint/utils/class.ts';

const STEP_METHODS = new Set(['do', 'sleep', 'sleepUntil', 'waitForEvent']);

/**
 * Reads the name of the `step` parameter of the `run()` method around a node, in a class
 * that extends `WorkflowEntrypoint` directly.
 */
function getStepParameter(node: ESTree.Node): string | null {
	const method = findMethod(node);
	if (
		method === null ||
		method.computed ||
		method.key.type !== 'Identifier' ||
		method.key.name !== 'run'
	) {
		return null;
	}

	const superClass = findClass(method)?.superClass;
	if (superClass?.type !== 'Identifier' || superClass.name !== 'WorkflowEntrypoint') {
		return null;
	}

	const parameter = method.value.params[1];
	return parameter?.type === 'Identifier' ? parameter.name : null;
}

/**
 * Reads the method that a call invokes on the `step` of a Workflow.
 *
 * @param call Call to read
 * @returns The method name, such as `do` for `step.do()`, or `null`
 */
export function getStepMethod(call: ESTree.CallExpression): string | null {
	const { callee } = call;
	if (
		callee.type !== 'MemberExpression' ||
		callee.computed ||
		callee.object.type !== 'Identifier' ||
		callee.property.type !== 'Identifier' ||
		!STEP_METHODS.has(callee.property.name)
	) {
		return null;
	}

	return getStepParameter(call) === callee.object.name ? callee.property.name : null;
}

/**
 * Finds the callback of the `step.do()` that a node runs in, directly or through a nested
 * function.
 *
 * @param node Node to start from
 * @returns The closest callback passed to `step.do()`, or `null` outside a step
 */
export function findStepCallback(node: ESTree.Node): ESTree.Node | null {
	let current = node.parent;
	while (current) {
		const { parent } = current;
		if (
			(current.type === 'ArrowFunctionExpression' ||
				current.type === 'FunctionExpression') &&
			parent?.type === 'CallExpression' &&
			parent.arguments.includes(current) &&
			getStepMethod(parent) === 'do'
		) {
			return current;
		}

		current = parent;
	}

	return null;
}
