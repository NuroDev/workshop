import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Matches what means something else in an arrow function, which has no `this`,
 * `arguments`, `super` or `new.target` of its own.
 */
const FUNCTION_BINDING = /\b(?:arguments|super|this)\b|new\.target/u;
const JSX_FILE = /x$/u;

export const preferArrowProperty = defineRule({
	create: (context) => ({
		Property: (node): void => {
			const { key, value } = node;
			if (node.kind !== 'init' || value.type !== 'FunctionExpression') {
				return;
			}

			// A generator has no arrow form.
			if (value.generator || !value.body) {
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

					const afterKey = sourceCode.text.slice(key.range[1], body.range[0]);
					const signatureStart =
						typeParameters?.range[0] ?? key.range[1] + afterKey.indexOf('(');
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
	}),
	meta: {
		docs: {
			description: `Prefer an arrow function over a method or a \`function\` expression as an object property.`,
		},
		fixable: 'code',
		messages: {
			preferArrowProperty: `Write this property as an arrow function, as in \`key: () => {}\`.`,
		},
		type: 'suggestion',
	},
});
