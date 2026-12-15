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
 * Finds the parameter of a function that is named `step`, or that holds a property of
 * that name.
 */
function findStepParameter(node: ESTree.Node): ESTree.Node | undefined {
	const isFunction =
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression';
	if (!isFunction) {
		return undefined;
	}

	return node.params.find((param) => {
		if (param.type === 'ObjectPattern') {
			return param.properties.some(
				(property) =>
					property.type === 'Property' &&
					getLastName(property.value) === 'step',
			);
		}

		return param.type === 'Identifier' && param.name === 'step';
	});
}

/**
 * Lists the functions around a node that take a `step`, as the `run()` of a Workflow and
 * its helpers do. The `step` may also be something else, such as a page of a form.
 *
 * @param node Node to start from
 * @returns The functions, innermost first
 */
export function listStepFunctions(node: ESTree.Node): Array<ESTree.Node> {
	const functions: Array<ESTree.Node> = [];
	let current: ESTree.Node | null = node;
	while (current) {
		if (findStepParameter(current) !== undefined) {
			functions.push(current);
		}

		current = current.parent;
	}

	return functions;
}

/**
 * Tells whether the type of a `step` parameter says that it is the one of a Workflow.
 *
 * @param node Function that takes the parameter
 * @returns Whether the type is `WorkflowStep`
 */
export function hasWorkflowStepType(node: ESTree.Node): boolean {
	const param = findStepParameter(node);
	const type =
		param?.type === 'Identifier' ? param.typeAnnotation?.typeAnnotation : undefined;
	return (
		type?.type === 'TSTypeReference' &&
		type.typeName.type === 'Identifier' &&
		type.typeName.name === 'WorkflowStep'
	);
}
