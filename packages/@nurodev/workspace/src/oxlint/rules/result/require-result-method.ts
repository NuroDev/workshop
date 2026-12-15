import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findClassBody } from '#/oxlint/utils/class.ts';
import { findBinding } from '#/oxlint/utils/declaration.ts';
import type { Module } from '#/oxlint/utils/declaration.ts';
import { parseStatements, readStatements } from '#/oxlint/utils/module-graph.ts';
import { isInsideResultCallback } from '#/oxlint/utils/result.ts';
import { createSettlingCheck } from '#/oxlint/utils/settling.ts';
import { findEnclosingStep } from '#/oxlint/utils/workflow.ts';

interface Superclass {
	name?: unknown;
	type: string;
}

/**
 * Tells whether a class extends a class of a package, directly or through classes of the
 * repository.
 *
 * @param superclass The expression after `extends`
 * @param module The file that holds the class
 * @param seen The classes that led here, which ends a cycle
 * @returns Whether a package calls the methods of the class
 */
function isPackageSubclass(
	superclass: Superclass | null,
	module: Module,
	seen = new Set<string>(),
): boolean {
	if (superclass === null) {
		return false;
	}
	// A mixin or a member of a namespace, which this file cannot resolve.
	if (superclass.type !== 'Identifier' || typeof superclass.name !== 'string') {
		return true;
	}

	const key = `${module.file.href} ${superclass.name}`;
	const declaration = findBinding(superclass.name, module);
	if (declaration === undefined || seen.has(key)) {
		return false;
	}
	if (declaration.kind === 'package') {
		return true;
	}

	seen.add(key);
	const { file, node } = declaration;
	const isClass = node.type === 'ClassDeclaration' || node.type === 'ClassExpression';
	return (
		isClass &&
		isPackageSubclass(
			node.superClass,
			{ file, statements: readStatements(file) },
			seen,
		)
	);
}

/**
 * Tells whether a node runs as part of a method, or of a function that a field holds. A
 * getter does not count, because it returns before a promise settles.
 */
function isInsideMethod(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node;
	while (current) {
		if (current.type === 'PropertyDefinition') {
			return true;
		}
		if (current.type === 'MethodDefinition') {
			return current.kind === 'method';
		}

		current = current.parent;
	}

	return false;
}

export const requireResultMethod = defineRule({
	create: (context) => {
		const awaits: Array<ESTree.AwaitExpression> = [];
		const settling = createSettlingCheck(context.filename);

		return {
			AwaitExpression: (node): void => {
				awaits.push(node);
			},
			FunctionDeclaration: settling.addFunction,
			ImportDeclaration: settling.addImport,
			'Program:exit': (): void => {
				const unwrapped = awaits.filter(
					(node) =>
						isInsideMethod(node) &&
						!isInsideResultCallback(node) &&
						findEnclosingStep(node) === undefined &&
						!settling.isSettling(node.argument),
				);
				if (unwrapped.length === 0) {
					return;
				}

				const file = pathToFileURL(context.filename);
				const statements = parseStatements(file, context.sourceCode.text);
				for (const node of unwrapped) {
					const owner = findClassBody(node)?.parent;
					const isClass =
						owner?.type === 'ClassDeclaration' ||
						owner?.type === 'ClassExpression';
					if (
						!isClass ||
						isPackageSubclass(owner.superClass, { file, statements })
					) {
						continue;
					}

					context.report({ messageId: 'requireResultMethod', node });
				}
			},
			VariableDeclarator: settling.addVariable,
		};
	},
	meta: {
		docs: {
			description: `Disallow an \`await\` that can reject in a method outside a \`Result.tryPromise\` callback, so a method that can fail returns a \`Result\`. A class that extends a class of a package is exempt, because the package calls its methods. So is a Workflow step, because it fails by rejecting.`,
		},
		messages: {
			requireResultMethod: `This promise can reject. Await it inside a \`Result.tryPromise\` callback, and return the \`Result\` from the method, so the caller handles the failure.`,
		},
		type: 'problem',
	},
});
