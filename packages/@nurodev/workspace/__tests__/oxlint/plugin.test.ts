import { describe, it } from 'vite-plus/test';

import plugin from '#/oxlint/plugin.ts';
import { oxlint } from '#/vite-plus/index.ts';

describe('nurodev plugin', () => {
	it('is registered in the shared preset under its own name', ({ expect }) => {
		expect(plugin.meta?.name).toBe('nurodev');
		expect(oxlint.jsPlugins).toContainEqual({
			name: 'nurodev',
			specifier: import.meta.resolve('@nurodev/workspace/oxlint/plugin'),
		});
	});

	it.for(Object.keys(plugin.rules))(
		'enables %s in the shared preset',
		(rule, { expect }) => {
			expect(oxlint.rules).toHaveProperty([`nurodev/${rule}`]);
		},
	);
});
