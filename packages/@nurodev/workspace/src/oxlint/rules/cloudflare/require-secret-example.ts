import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const CLOUDFLARE_CONFIG = /(?:^|[\\/])cloudflare\.config\.ts$/u;
const EXAMPLE_FILE = '.env.example';

/**
 * Reads the variables that the `.env.example` beside a file lists.
 *
 * @param filename Absolute path of the linted file
 * @returns The value of each variable by its name, empty when the file does not exist
 */
function readExampleVariables(filename: string): Map<string, string> {
	const example = new URL(EXAMPLE_FILE, pathToFileURL(filename));
	if (!existsSync(example)) {
		return new Map();
	}

	return new Map(
		readFileSync(example, 'utf8')
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line !== '' && !line.startsWith('#'))
			.map((line): [string, string] => {
				const [name = '', ...value] = line.split('=');
				return [name.trim(), value.join('=').trim()];
			}),
	);
}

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

export const requireSecretExample = defineRule({
	create: (context) => {
		if (!CLOUDFLARE_CONFIG.test(context.filename)) {
			return {};
		}

		const variables = readExampleVariables(context.filename);
		const secrets = new Set<string>();

		return {
			'Program:exit': (node): void => {
				for (const name of variables.keys()) {
					if (secrets.has(name)) {
						continue;
					}

					context.report({ data: { name }, messageId: 'staleExample', node });
				}
			},
			Property: (node): void => {
				if (
					node.computed ||
					node.key.type !== 'Identifier' ||
					!isSecretBinding(node.value)
				) {
					return;
				}

				const { name } = node.key;
				secrets.add(name);

				const value = variables.get(name);
				if (value === '') {
					return;
				}

				context.report({
					data: { name },
					messageId: value === undefined ? 'missingExample' : 'valuedExample',
					node: node.key,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require the \`${EXAMPLE_FILE}\` beside a \`cloudflare.config.ts\` to list every secret binding, and nothing else, without a value.`,
		},
		messages: {
			missingExample: `Add \`{{name}}=\` to \`${EXAMPLE_FILE}\`, so a new checkout knows which secrets the Worker needs.`,
			staleExample: `\`${EXAMPLE_FILE}\` lists \`{{name}}\`, which is not a secret binding of this Worker. Remove the line, or bind it with \`bindings.secret()\`.`,
			valuedExample: `\`${EXAMPLE_FILE}\` gives \`{{name}}\` a value. Leave it as \`{{name}}=\`, because the file is committed.`,
		},
		type: 'problem',
	},
});
