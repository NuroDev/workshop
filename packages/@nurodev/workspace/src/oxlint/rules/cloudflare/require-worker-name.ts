import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findProperty } from '#/oxlint/utils/vite-config.ts';

const SEPARATOR = /[/\\]/u;

function findConstant(program: ESTree.Program, name: string): ESTree.Node | null {
	for (const statement of program.body) {
		if (statement.type !== 'VariableDeclaration') continue;

		const declaration = statement.declarations.find(
			({ id }) => id.type === 'Identifier' && id.name === name,
		);
		if (declaration) return declaration.init;
	}

	return null;
}

export const requireWorkerName = defineRule({
	create: (context) => ({
		ObjectExpression: (node): void => {
			const worker = findProperty(node, 'worker');
			if (worker?.value.type !== 'ObjectExpression') return;

			const folder = context.filename.split(SEPARATOR).at(-2);
			const name = findProperty(worker.value, 'name')?.value;
			const value =
				name?.type === 'Identifier'
					? findConstant(context.sourceCode.ast, name.name)
					: name;
			if (value?.type === 'Literal' && value.value === folder) return;

			context.report({
				data: {
					folder,
				},
				messageId: 'requireWorkerName',
				node: name ?? worker.key,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require the \`worker\` of a \`cloudflare.config.ts\` to have the name of its folder, as a string or as a constant of the same file.`,
		},
		messages: {
			requireWorkerName: `Name this Worker \`{{folder}}\`, after its folder. Write the name as a string, or as a constant of this file.`,
		},
		type: 'problem',
	},
});
