import { glob } from 'node:fs/promises';

import { describe, it } from 'vite-plus/test';

import plugin from '#/oxlint/plugin.ts';
import { oxlint } from '#/vite-plus/index.ts';

const RULES = new URL('../../src/oxlint/rules/', import.meta.url);
const RULE_NAMES = await Array.fromAsync(
	glob('**/*.ts', {
		cwd: RULES,
	}),
).then((files) => files.map((file) => file.replace(/\.ts$/u, '')).toSorted());

describe('nurodev plugin', () => {
	it('is registered in the shared preset under its own name', ({ expect }) => {
		expect(plugin.meta?.name).toBe('nurodev');
		expect(oxlint.jsPlugins).toContainEqual({
			name: 'nurodev',
			specifier: import.meta.resolve('@nurodev/workspace/oxlint/plugin'),
		});
	});

	it('registers one rule for each rule file, named after its path', ({ expect }) => {
		expect(Object.keys(plugin.rules).toSorted()).toEqual(RULE_NAMES);
	});

	it.for(
		RULE_NAMES.map((name) => ({
			name,
		})),
	)('registers the rule that $name exports', async ({ name }, { expect }) => {
		const rule: object = await import(new URL(`${name}.ts`, RULES).href);
		expect(Object.values(rule)).toContain(plugin.rules[name]);
	});
});
