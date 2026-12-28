import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findProperty } from '#/oxlint/utils/vite-config.ts';

function isSecretBinding(value: ESTree.Node): boolean {
	return (
		value.type === 'CallExpression' &&
		value.callee.type === 'MemberExpression' &&
		value.callee.object.type === 'Identifier' &&
		value.callee.object.name === 'bindings' &&
		value.callee.property.type === 'Identifier' &&
		value.callee.property.name === 'secret'
	);
}

function listSecrets(env: ESTree.Node | undefined): Map<string, ESTree.Node> {
	const secrets = new Map<string, ESTree.Node>();
	if (env?.type !== 'ObjectExpression') return secrets;

	for (const property of env.properties) {
		if (
			property.type === 'Property' &&
			property.key.type === 'Identifier' &&
			isSecretBinding(property.value)
		) {
			secrets.set(`${property.key.name}="000"`, property);
		}
	}

	return secrets;
}

export const requireEnvExample = defineRule({
	create: (context) => ({
		ObjectExpression: (node): void => {
			const worker = findProperty(node, 'worker');
			if (worker?.value.type !== 'ObjectExpression') return;

			const example = new URL('.env.example', pathToFileURL(context.filename));
			if (!existsSync(example)) {
				context.report({
					messageId: 'missingFile',
					node: worker.key,
				});
				return;
			}

			const listed = new Set(
				readFileSync(example, 'utf8')
					.split('\n')
					.filter((line) => line !== '' && !line.startsWith('#')),
			);
			const secrets = listSecrets(findProperty(worker.value, 'env')?.value);

			for (const [line, property] of secrets) {
				if (listed.has(line)) continue;

				context.report({
					data: {
						line,
					},
					messageId: 'missingLine',
					node: property,
				});
			}

			for (const line of listed) {
				if (secrets.has(line)) continue;

				context.report({
					data: {
						line,
					},
					messageId: 'unknownLine',
					node: worker.key,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require the \`.env.example\` beside a \`cloudflare.config.ts\` to list exactly the secrets that the Worker binds, each set to \`"000"\`.`,
		},
		messages: {
			missingFile: `Add an \`.env.example\` beside this file that lists each secret of the Worker, or only a comment when it has none.`,
			missingLine: `Add \`{{line}}\` to \`.env.example\`, which lists every secret of the Worker.`,
			unknownLine: `Remove \`{{line}}\` from \`.env.example\`. It lists only what this Worker binds with \`bindings.secret()\`, each set to \`"000"\`.`,
		},
		type: 'problem',
	},
});
