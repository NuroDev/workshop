import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import {
	findConfigObject,
	findObject,
	getPropertyName,
} from '#/oxlint/utils/vite-config.ts';

const PLUGIN_FILE = /[\\/]src[\\/]oxlint[\\/]plugin\.ts$/u;
const PRESET_FILE = /[\\/]src[\\/]vite-plus[\\/]oxlint\.ts$/u;
const RULE_PREFIX = 'nurodev/';

/**
 * Lists the rules that a directory holds a file for. A file in a subdirectory holds a
 * rule of that group, such as `cloudflare/no-plain-secret-binding`.
 *
 * @param directory File URL of the directory, with a trailing slash
 * @param extension The extension that follows the name of the rule
 * @returns The names of the rules
 */
function listRuleFiles(directory: URL, extension: string): Set<string> {
	const files = readdirSync(directory, { encoding: 'utf8', recursive: true });
	return new Set(
		files
			.filter((file) => file.endsWith(extension))
			.map((file) => file.slice(0, -extension.length).replaceAll('\\', '/')),
	);
}

/**
 * Lists the keys of an object literal.
 */
function listKeys(object: ESTree.ObjectExpression): Set<string> {
	const keys = object.properties.map((property) =>
		property.type === 'Property' ? getPropertyName(property) : undefined,
	);
	return new Set(keys.filter((key) => key !== undefined));
}

/**
 * Finds the object that the preset exports as `oxlint`.
 */
function findPreset(program: ESTree.Program): ESTree.ObjectExpression | undefined {
	for (const statement of program.body) {
		if (
			statement.type !== 'ExportNamedDeclaration' ||
			statement.declaration?.type !== 'VariableDeclaration'
		) {
			continue;
		}

		const [variable] = statement.declaration.declarations;
		const init = variable?.init;
		const value = init?.type === 'TSSatisfiesExpression' ? init.expression : init;
		if (value?.type === 'ObjectExpression') {
			return value;
		}
	}

	return undefined;
}

export const requireRegisteredRule = defineRule({
	create: (context) => {
		const file = pathToFileURL(context.filename);

		function reportEach(
			messageId: string,
			names: Set<string>,
			node: ESTree.Node,
		): void {
			for (const name of names) {
				context.report({ data: { name }, messageId, node });
			}
		}

		if (PLUGIN_FILE.test(context.filename)) {
			return {
				Program: (program): void => {
					const plugin = findConfigObject(program);
					const rules = plugin && findObject(plugin, ['rules']);
					const registered = rules ? listKeys(rules) : new Set<string>();
					const sources = listRuleFiles(new URL('rules/', file), '.ts');
					const tests = listRuleFiles(
						new URL('../../__tests__/oxlint/rules/', file),
						'.test.ts',
					);

					const node = rules ?? program;
					reportEach('unregisteredRule', sources.difference(registered), node);
					reportEach('missingSource', registered.difference(sources), node);
					reportEach('missingTest', sources.difference(tests), node);
					reportEach('staleTest', tests.difference(sources), node);
				},
			};
		}
		if (!PRESET_FILE.test(context.filename)) {
			return {};
		}

		return {
			Program: (program): void => {
				const preset = findPreset(program);
				const rules = preset && findObject(preset, ['rules']);
				const keys = Array.from(rules ? listKeys(rules) : []);
				const set = new Set(
					keys
						.filter((key) => key.startsWith(RULE_PREFIX))
						.map((key) => key.slice(RULE_PREFIX.length)),
				);
				const sources = listRuleFiles(new URL('../oxlint/rules/', file), '.ts');

				const node = rules ?? program;
				reportEach('unsetRule', sources.difference(set), node);
				reportEach('missingSource', set.difference(sources), node);
			},
		};
	},
	meta: {
		docs: {
			description: `Require each file in \`src/oxlint/rules\` to be registered in the plugin, set in the shared preset, and tested, all under the path of the file in that folder.`,
		},
		messages: {
			missingSource: `\`{{name}}\` has no file in \`src/oxlint/rules\`. Name the file after the rule, with its group as the folder, or remove this entry.`,
			missingTest: `Test \`{{name}}\` in \`__tests__/oxlint/rules/{{name}}.test.ts\`.`,
			staleTest: `\`__tests__/oxlint/rules/{{name}}.test.ts\` tests a rule that does not exist. Rename or remove the test.`,
			unregisteredRule: `Register \`{{name}}\` in \`rules\`. The plugin does not have the rule until it is listed.`,
			unsetRule: `Set \`${RULE_PREFIX}{{name}}\` in \`rules\`. The rule does not run until the preset sets it.`,
		},
		type: 'problem',
	},
});
