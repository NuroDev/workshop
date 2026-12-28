import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findObject, findTestOptions } from '#/oxlint/utils/cloudflare-test.ts';
import { findProperty } from '#/oxlint/utils/vite-config.ts';
import { readSecretNames } from '#/oxlint/utils/worker-secrets.ts';

const CONFIG_FILE = 'cloudflare.config.ts';
const TEST_SERVER = '@cloudflare/test-server';

interface Setup {
	config: URL;
	holder: ESTree.ObjectExpression;
	option: string;
}

function importsTestServer(program: ESTree.Program): boolean {
	return program.body.some(
		(statement) =>
			statement.type === 'ImportDeclaration' &&
			statement.source.value === TEST_SERVER,
	);
}

export const requireTestSecrets = defineRule({
	create: (context) => {
		const file = pathToFileURL(context.filename);

		function readProjectPath(value: ESTree.Node): string | null {
			if (
				value.type !== 'NewExpression' ||
				value.callee.type !== 'Identifier' ||
				value.callee.name !== 'URL'
			) {
				return null;
			}

			const [path, base] = value.arguments;
			return path?.type === 'Literal' &&
				typeof path.value === 'string' &&
				base !== undefined &&
				context.sourceCode.getText(base) === 'import.meta.url'
				? path.value
				: null;
		}

		function reportMissing({ config, holder, option }: Setup): void {
			for (const name of readSecretNames(config)) {
				if (findProperty(holder, name) !== null) continue;

				context.report({
					data: {
						name,
						option,
					},
					messageId: 'missingSecret',
					node: holder,
				});
			}
		}

		return {
			CallExpression: (node): void => {
				const options = findTestOptions(node);
				if (!options) return;

				// Without `config: true`, the plugin does not read the secrets of the Worker.
				const config = findProperty(options, 'config')?.value;
				if (config?.type !== 'Literal' || config.value !== true) return;

				const miniflare = findObject(options, 'miniflare') ?? options;
				reportMissing({
					config: new URL(CONFIG_FILE, file),
					holder: findObject(miniflare, 'bindings') ?? miniflare,
					option: 'miniflare.bindings',
				});
			},
			ObjectExpression: (node): void => {
				const projectDir = findProperty(node, 'projectDir')?.value;
				if (!projectDir || !importsTestServer(context.sourceCode.ast)) return;

				const path = readProjectPath(projectDir);
				if (path === null) {
					context.report({
						messageId: 'unreadableProject',
						node: projectDir,
					});
					return;
				}

				reportMissing({
					config: new URL(`${path}/${CONFIG_FILE}`, file),
					holder: findObject(node, 'envOverrides') ?? node,
					option: 'envOverrides',
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require a test that runs a Worker to give each secret of that Worker a stand-in value, in \`miniflare.bindings\` of \`cloudflareTest\` or in \`envOverrides\` of \`createTestServer\`.`,
		},
		messages: {
			missingSecret: `Set \`{{name}}\` in \`{{option}}\` to a stand-in value. Without one, the test uses the real secret from a local \`.env\`, or runs without the secret.`,
			unreadableProject: `Write \`projectDir\` as \`new URL('<path>', import.meta.url)\`, so this rule can check that the test replaces each secret of that Worker.`,
		},
		type: 'problem',
	},
});
