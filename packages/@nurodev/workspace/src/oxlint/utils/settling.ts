import { pathToFileURL } from 'node:url';

import type { ESTree } from 'vite-plus/lint/plugins';

import { getChainRoot, getLastName } from '#/oxlint/utils/chain.ts';
import { findClassBody } from '#/oxlint/utils/class.ts';
import { findDeclaration, getImportedName } from '#/oxlint/utils/declaration.ts';
import type { ImportReference } from '#/oxlint/utils/declaration.ts';
import { isStepCall } from '#/oxlint/utils/workflow.ts';

const SETTLING_METHODS = new Set(['safeParseAsync']);
const FUNCTION_TYPES = new Set([
	'ArrowFunctionExpression',
	'FunctionDeclaration',
	'FunctionExpression',
]);

interface SettlingCheck {
	/**
	 * Visits a `FunctionDeclaration`.
	 */
	addFunction: (node: ESTree.Function) => void;
	/**
	 * Visits an `ImportDeclaration`.
	 */
	addImport: (node: ESTree.ImportDeclaration) => void;
	/**
	 * Visits a `VariableDeclarator`.
	 */
	addVariable: (node: ESTree.VariableDeclarator) => void;
	/**
	 * Tells whether a promise settles without rejecting, or is a step of a Workflow,
	 * whose failure has to end the Workflow. Call it once the visitors have seen the
	 * whole file.
	 */
	isSettling: (expression: ESTree.Node) => boolean;
}

/**
 * Reads the name of the `Promise` method a call invokes, such as `all`.
 */
function getPromiseCombinator(call: ESTree.CallExpression): string | undefined {
	const { callee } = call;
	const isPromiseMember =
		callee.type === 'MemberExpression' &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'Promise' &&
		callee.property.type === 'Identifier';

	return isPromiseMember && callee.property.type === 'Identifier'
		? callee.property.name
		: undefined;
}

/**
 * Tells whether a call invokes a method of the class around it, as `this.load()` does. A
 * field may hold any function, so it does not count.
 */
function isOwnMethodCall(call: ESTree.CallExpression): boolean {
	const { callee } = call;
	if (
		callee.type !== 'MemberExpression' ||
		callee.object.type !== 'ThisExpression' ||
		callee.computed
	) {
		return false;
	}

	const body = findClassBody(call);
	const name = callee.property.name;
	return (
		body !== undefined &&
		!body.body.some(
			(member) =>
				member.type === 'PropertyDefinition' &&
				!member.computed &&
				'name' in member.key &&
				member.key.name === name,
		)
	);
}

/**
 * Tells whether a call ends in `.catch(handler)`. Without a handler, `catch()` passes the
 * rejection on.
 */
function isCaught(call: ESTree.CallExpression): boolean {
	return (
		call.callee.type === 'MemberExpression' &&
		getLastName(call.callee) === 'catch' &&
		call.arguments.length > 0
	);
}

/**
 * Tells whether an import stands for a function that this repository declares, so the
 * lint rules also check its body.
 */
function isCheckedFunction(reference: ImportReference): boolean {
	const declaration = findDeclaration(reference);
	// The type checker reports an import that leads nowhere.
	if (declaration === undefined) {
		return true;
	}

	return declaration.kind === 'local' && FUNCTION_TYPES.has(declaration.node.type);
}

/**
 * Creates a check for the promises of one file that cannot reject.
 *
 * A function of the repository counts as one, because the lint rules make each of them
 * handle its own failures.
 *
 * @param filename Absolute path of the linted file
 * @returns The check, and the visitors that feed it
 */
export function createSettlingCheck(filename: string): SettlingCheck {
	const declared = new Set<string>();
	const imported = new Map<string, ImportReference>();

	function isSettlingFunction(name: string): boolean {
		const reference = imported.get(name);
		return declared.has(name) || (!!reference && isCheckedFunction(reference));
	}

	function isSettling(expression: ESTree.Node): boolean {
		if (expression.type === 'ImportExpression') {
			return true;
		}
		if (expression.type !== 'CallExpression') {
			return false;
		}

		const { callee } = expression;
		if (callee.type === 'Identifier') {
			return isSettlingFunction(callee.name);
		}

		if (
			isOwnMethodCall(expression) ||
			isStepCall(expression) ||
			isCaught(expression)
		) {
			return true;
		}

		const combinator = getPromiseCombinator(expression);
		const [promises] = expression.arguments;
		if (combinator === 'allSettled') {
			return true;
		}
		if (combinator === 'all' && promises?.type === 'ArrayExpression') {
			return promises.elements.every(
				(element) => element !== null && isSettling(element),
			);
		}

		const root = getChainRoot(callee);
		const isResultChain = root.type === 'Identifier' && root.name === 'Result';
		const isSettlingMethod =
			callee.type === 'MemberExpression' &&
			callee.property.type === 'Identifier' &&
			SETTLING_METHODS.has(callee.property.name);

		return isResultChain || isSettlingMethod;
	}

	return {
		addFunction: (node): void => {
			if (!node.id) {
				return;
			}

			declared.add(node.id.name);
		},
		addImport: (node): void => {
			for (const specifier of node.specifiers) {
				imported.set(specifier.local.name, {
					importer: pathToFileURL(filename),
					name: getImportedName(specifier),
					specifier: node.source.value,
				});
			}
		},
		addVariable: (node): void => {
			const isFunction = node.init && FUNCTION_TYPES.has(node.init.type);
			if (node.id.type !== 'Identifier' || !isFunction) {
				return;
			}

			declared.add(node.id.name);
		},
		isSettling,
	};
}
