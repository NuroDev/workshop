import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const SETTINGS = ['issues', 'logs', 'traces'];

function hasSpread(object: ESTree.ObjectExpression): boolean {
	return object.properties.some((property) => property.type === 'SpreadElement');
}

/**
 * Finds the value of a property of an object, such as `{ enabled: true }` for `logs`.
 */
function getProperty(object: ESTree.ObjectExpression, name: string): ESTree.Node | null {
	for (const property of object.properties) {
		if (
			property.type === 'Property' &&
			!property.computed &&
			property.key.type === 'Identifier' &&
			property.key.name === name
		) {
			return property.value;
		}
	}

	return null;
}

function isEnabled(object: ESTree.ObjectExpression): boolean {
	const enabled = getProperty(object, 'enabled');
	return enabled?.type === 'Literal' && enabled.value === true;
}

/**
 * Tells whether a setting is missing or written without `enabled: true`. A setting the
 * file cannot read, such as one held in a variable, does not count.
 */
function isOff(setting: ESTree.Node | null): boolean {
	if (setting === null) return true;

	return (
		setting.type === 'ObjectExpression' && !hasSpread(setting) && !isEnabled(setting)
	);
}

export const requireObservability = defineRule({
	create: (context) => ({
		Property: (node): void => {
			const { key, value } = node;
			if (node.computed || key.type !== 'Identifier') return;
			if (key.name !== 'worker') return;
			if (value.type !== 'ObjectExpression' || hasSpread(value)) return;

			const observability = getProperty(value, 'observability');
			if (observability === null) {
				context.report({
					data: { setting: 'observability' },
					messageId: 'requireObservability',
					node: key,
				});
				return;
			}

			if (observability.type !== 'ObjectExpression') return;
			if (hasSpread(observability)) return;

			for (const setting of SETTINGS) {
				const property = getProperty(observability, setting);
				// `observability.enabled` is shorthand for `observability.logs.enabled`.
				const isLogsShorthand =
					setting === 'logs' && property === null && isEnabled(observability);
				if (isLogsShorthand || !isOff(property)) continue;

				context.report({
					data: { setting: `observability.${setting}` },
					messageId: 'requireObservability',
					node: key,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require the \`worker\` of a \`cloudflare.config.ts\` to enable logs, traces and issues in \`observability\`.`,
		},
		messages: {
			requireObservability: `Enable \`{{ setting }}\` for this Worker, as in \`observability: { issues: { enabled: true }, logs: { enabled: true }, traces: { enabled: true } }\`, so its errors and slow requests show up in the dashboard.`,
		},
		type: 'suggestion',
	},
});
