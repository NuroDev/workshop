import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Matches text that may mean something else in an arrow function, which has no `this`,
 * `arguments`, `super` or `new.target` of its own. The fix leaves such a function alone.
 */
const FUNCTION_BINDING = /\b(?:arguments|super|this)\b|new\.target/u;
const JSX_FILE = /x$/u;

/**
 * Finds the function that gives a `this`, `super` or `new.target` its value, which an
 * arrow function does not.
 */
function findBindingFunction(node: ESTree.Node): ESTree.Node | undefined {
	let current: ESTree.Node | null = node.parent;
	while (current) {
		if (current.type === 'PropertyDefinition' || current.type === 'StaticBlock') {
			return undefined;
		}
		if (
			current.type === 'FunctionDeclaration' ||
			current.type === 'FunctionExpression'
		) {
			return current;
		}

		current = current.parent;
	}

	return undefined;
}

export const preferArrowProperty = defineRule({
	create: (context) => {
		const boundFunctions = new Set<ESTree.Node | undefined>();

		function addBoundFunction(node: ESTree.Node): void {
			boundFunctions.add(findBindingFunction(node));
		}

		function readsArguments(node: ESTree.Node): boolean {
			const variable = context.sourceCode.getScope(node).set.get('arguments');
			return variable !== undefined && variable.references.length > 0;
		}

		return {
			MetaProperty: (node): void => {
				if (node.meta.name !== 'new') {
					return;
				}

				addBoundFunction(node);
			},
			'Property:exit': (node): void => {
				const { key, value } = node;
				if (node.kind !== 'init' || value.type !== 'FunctionExpression') {
					return;
				}

				// A generator has no arrow form.
				if (value.generator || !value.body) {
					return;
				}

				// Such a function stops working as an arrow function.
				if (boundFunctions.has(value) || readsArguments(value)) {
					return;
				}

				const { sourceCode } = context;
				const { body, typeParameters } = value;
				// A generic arrow function reads as a JSX element in a `.tsx` file.
				const isAmbiguous = typeParameters && JSX_FILE.test(context.filename);
				const isRewritable =
					!value.id &&
					!isAmbiguous &&
					!FUNCTION_BINDING.test(sourceCode.getText(value));

				context.report({
					fix: (fixer) => {
						if (!isRewritable) {
							return null;
						}

						const afterKey = sourceCode.text.slice(
							key.range[1],
							body.range[0],
						);
						const signatureStart =
							typeParameters?.range[0] ??
							key.range[1] + afterKey.indexOf('(');
						const signature = sourceCode.text
							.slice(signatureStart, body.range[0])
							.trimEnd();
						const name = sourceCode.getText(key);
						const property = node.computed ? `[${name}]` : name;
						const prefix = value.async ? 'async ' : '';

						return fixer.replaceText(
							node,
							`${property}: ${prefix}${signature} => ${sourceCode.getText(body)}`,
						);
					},
					messageId: 'preferArrowProperty',
					node: key,
				});
			},
			Super: addBoundFunction,
			ThisExpression: addBoundFunction,
		};
	},
	meta: {
		docs: {
			description: `Prefer an arrow function over a method or a \`function\` expression as an object property. A function that reads its own \`this\`, \`arguments\`, \`super\` or \`new.target\` is exempt, because an arrow function has none.`,
		},
		fixable: 'code',
		messages: {
			preferArrowProperty: `Write this property as an arrow function, as in \`key: () => {}\`.`,
		},
		type: 'suggestion',
	},
});
