import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import {
	findConfigObject,
	findProperty,
	isPresetMember,
} from '#/oxlint/utils/vite-config.ts';

function isSharedConfig(value: ESTree.Node): boolean {
	return value.type === 'CallExpression' && isPresetMember(value.callee, 'test');
}

export const requireSharedConfig = defineRule({
	create: (context) => ({
		Program: (node): void => {
			const config = findConfigObject(node);
			if (config === null) return;

			const test = findProperty(config, 'test')?.value;
			if (test && isSharedConfig(test)) return;

			context.report({
				messageId: 'requireSharedConfig',
				node: test ?? config,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a workspace \`vite.config.ts\` to build its test config with the shared \`vp.test\` helper, so every workspace is held to the same coverage thresholds.`,
		},
		messages: {
			requireSharedConfig: `Set \`test\` to \`vp.test()\`, with \`import * as vp from '@nurodev/workspace/vite-plus'\`.`,
		},
		type: 'problem',
	},
});
