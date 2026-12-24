import { requireSqliteStorage } from '#/oxlint/rules/cloudflare/require-sqlite-storage.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/require-sqlite-storage', requireSqliteStorage, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig(() => ({
					worker: {
						exports: {
							Counter: exports.durableObject({
								storage: 'legacy-kv',
							}),
						},
					},
				}));
			`,
			errors: [
				{
					messageId: 'requireSqliteStorage',
				},
			],
			name: 'the key-value backend',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig(() => ({
					worker: {
						exports: {
							Counter: exports.durableObject({
								storage: 'sqlite',
							}),
							Old: exports.durableObject({
								state: 'deleted',
							}),
						},
					},
				}));
			`,
			name: 'SQLite, and an export with no storage',
		},
		{
			code: dedent /* javascript */ `
				exports.durableObject({
					storage: backend,
					['storage']: 'legacy-kv',
				});
				exports.durableObject(other, {
					storage: 'legacy-kv',
				});
				exports.workflow({
					storage: 'legacy-kv',
				});
				bindings.durableObject({
					storage: 'legacy-kv',
				});
				durableObject({
					storage: 'legacy-kv',
				});
				const options = {
					storage: 'legacy-kv',
				};
			`,
			name: 'storage that is not a literal, and objects that are not the options of a Durable Object export',
		},
	],
});
