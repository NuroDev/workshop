import { defineRule } from 'vite-plus/lint/plugins';

import { getPropertyName } from '#/oxlint/utils/vite-config.ts';

interface Options {
	date: string;
}

function isOptions(value: unknown): value is Options {
	return (
		typeof value === 'object' &&
		value !== null &&
		'date' in value &&
		typeof value.date === 'string'
	);
}

export const requireCompatibilityDate = defineRule({
	create: (context) => {
		const [options] = context.options;
		if (!isOptions(options)) {
			return {};
		}

		const { date } = options;

		return {
			Property: (node): void => {
				if (getPropertyName(node) !== 'compatibilityDate') {
					return;
				}
				if (node.value.type === 'Literal' && node.value.value === date) {
					return;
				}

				context.report({
					data: { date },
					messageId: 'requireCompatibilityDate',
					node: node.value,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require each \`compatibilityDate\` to be the \`date\` that the lint config sets, so tests run on the same version of the Workers runtime as production.`,
		},
		messages: {
			requireCompatibilityDate: `Set \`compatibilityDate\` to '{{date}}'. To move to a newer runtime, change the date in the lint config and in every file that this rule then reports.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					date: { type: 'string' },
				},
				required: ['date'],
				type: 'object',
			},
		],
		type: 'problem',
	},
});
