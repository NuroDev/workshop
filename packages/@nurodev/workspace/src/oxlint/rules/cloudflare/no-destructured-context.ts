import { defineRule } from 'vite-plus/lint/plugins';

// Methods of `ExecutionContext` that throw "Illegal invocation" without their receiver.
const CONTEXT_METHODS = new Set(['passThroughOnException', 'waitUntil']);

export const noDestructuredContext = defineRule({
	create: (context) => ({
		ObjectPattern: (node): void => {
			for (const property of node.properties) {
				if (
					property.type !== 'Property' ||
					property.computed ||
					property.key.type !== 'Identifier' ||
					!CONTEXT_METHODS.has(property.key.name)
				) {
					continue;
				}

				context.report({
					data: { method: property.key.name },
					messageId: 'noDestructuredContext',
					node: property,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Disallow destructuring \`waitUntil\` or \`passThroughOnException\` from an \`ExecutionContext\`, because the method throws "Illegal invocation" without its receiver.`,
		},
		messages: {
			noDestructuredContext: `Call \`ctx.{{ method }}()\` on the context. A destructured \`{{ method }}\` loses its receiver and throws "Illegal invocation".`,
		},
		type: 'problem',
	},
});
