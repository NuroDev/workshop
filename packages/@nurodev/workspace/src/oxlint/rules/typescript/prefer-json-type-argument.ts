import { defineRule } from 'vite-plus/lint/plugins';

import { getMethodName } from '#/oxlint/utils/chain.ts';

export const preferJsonTypeArgument = defineRule({
	create: (context) => {
		const { sourceCode } = context;

		return {
			VariableDeclarator: ({ id, init }): void => {
				const annotation = id.typeAnnotation;
				if (!annotation || init?.type !== 'AwaitExpression') return;

				const call = init.argument;
				if (call.type !== 'CallExpression' || getMethodName(call) !== 'json') {
					return;
				}
				if (call.arguments.length > 0 || call.typeArguments) return;

				// With DOM or Node.js types, ts-reset makes `json()` return `Promise<unknown>`
				// and it takes no type argument. Only an `unknown` annotation compiles there.
				const type = annotation.typeAnnotation;
				if (type.type === 'TSUnknownKeyword') return;

				context.report({
					fix: (fixer) => {
						// Removing the annotation would delete a comment outside the type.
						const { length } = sourceCode.getCommentsInside(type);
						if (sourceCode.getCommentsInside(annotation).length > length)
							return null;

						return [
							fixer.remove(annotation),
							fixer.insertTextAfter(
								call.callee,
								`<${sourceCode.getText(type)}>`,
							),
						];
					},
					messageId: 'preferJsonTypeArgument',
					node: annotation,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Prefer a type argument on \`json()\` to a type annotation on the variable.`,
		},
		fixable: 'code',
		messages: {
			preferJsonTypeArgument: `Pass this type to the call, as in \`await response.json<Type>()\`, instead of annotating the variable.`,
		},
		type: 'suggestion',
	},
});
