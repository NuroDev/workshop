import { readdirSync } from 'node:fs';

import { describe, it } from 'vite-plus/test';

import plugin from '#/oxlint/plugin.ts';
import { oxlint } from '#/vite-plus/index.ts';

const RULE_SOURCES = new URL('../../src/oxlint/rules/', import.meta.url);
const RULE_TESTS = new URL('rules/', import.meta.url);

/**
 * Lists the rule names a directory holds a file for.
 *
 * @param directory Directory of rule files
 * @param extension Extension that follows the rule name, such as `.test.ts`
 * @returns The rule names, sorted
 */
function listRuleFiles(directory: URL, extension: string): Array<string> {
	return readdirSync(directory)
		.map((file) => file.slice(0, -extension.length))
		.toSorted();
}

const registeredRules = Object.keys(plugin.rules).toSorted();

describe('nurodev plugin', () => {
	it('is registered in the shared preset under its own name', ({ expect }) => {
		expect(plugin.meta?.name).toBe('nurodev');
		expect(oxlint.jsPlugins).toContainEqual({
			name: 'nurodev',
			specifier: import.meta.resolve('@nurodev/workspace/oxlint/plugin'),
		});
	});

	it('registers every rule file under the name of the file', ({ expect }) => {
		expect(registeredRules).toEqual(listRuleFiles(RULE_SOURCES, '.ts'));
	});

	it('tests every rule in a file named after the rule', ({ expect }) => {
		expect(listRuleFiles(RULE_TESTS, '.test.ts')).toEqual(registeredRules);
	});

	it('sets every rule in the shared preset, and no rule that it lacks', ({
		expect,
	}) => {
		const presetRules = Object.keys(oxlint.rules).filter((rule) =>
			rule.startsWith('nurodev/'),
		);

		expect(presetRules.toSorted()).toEqual(
			registeredRules.map((rule) => `nurodev/${rule}`),
		);
	});
});
