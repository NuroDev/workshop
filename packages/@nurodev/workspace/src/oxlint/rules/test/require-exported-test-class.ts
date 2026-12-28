import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import {
	findObject,
	findTestOptions,
	parseBeside,
} from '#/oxlint/utils/cloudflare-test.ts';
import { findProperty } from '#/oxlint/utils/vite-config.ts';

const CLASS_OPTIONS = ['durableObjects', 'workflows'] as const satisfies Array<string>;

function getText(node: ESTree.Node | null | undefined): string | null {
	return node?.type === 'Literal' && typeof node.value === 'string' ? node.value : null;
}

function findClassName(binding: ESTree.Node): ESTree.Node | null {
	if (binding.type !== 'ObjectExpression') return binding;

	// The class of a binding with a `scriptName` lives in another Worker.
	if (findProperty(binding, 'scriptName')) return null;

	return findProperty(binding, 'className')?.value ?? null;
}

function listClassNames(miniflare: ESTree.ObjectExpression): Map<ESTree.Node, string> {
	const names = new Map<ESTree.Node, string>();

	for (const option of CLASS_OPTIONS) {
		for (const property of findObject(miniflare, option)?.properties ?? []) {
			if (property.type !== 'Property') continue;

			const node = findClassName(property.value);
			const name = getText(node);
			if (node && name !== null) {
				names.set(node, name);
			}
		}
	}

	return names;
}

export const requireExportedTestClass = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const options = findTestOptions(node);
			const miniflare = options && findObject(options, 'miniflare');
			if (!miniflare) return;

			const main = getText(findProperty(options, 'main')?.value);
			const classNames = listClassNames(miniflare);
			if (main === null || classNames.size === 0) return;

			const file = parseBeside(context.filename, main);
			const entries = (file?.module.staticExports ?? []).flatMap(
				(statement) => statement.entries,
			);
			// Any class may come through an `export * from`.
			if (entries.some(({ importName }) => importName.kind === 'AllButDefault')) {
				return;
			}

			const exported = new Set(
				entries
					.filter(({ isType }) => !isType)
					.map(({ exportName }) => exportName.name),
			);

			for (const [className, name] of classNames) {
				if (exported.has(name)) continue;

				context.report({
					data: {
						main,
						name,
					},
					messageId: 'requireExportedTestClass',
					node: className,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require each \`className\` of a Durable Object or Workflow that \`cloudflareTest\` binds to be exported from its \`main\` file.`,
		},
		messages: {
			requireExportedTestClass: `Export a class named \`{{name}}\` from \`{{main}}\`, or correct this name. A test that uses the binding fails without the class.`,
		},
		type: 'problem',
	},
});
