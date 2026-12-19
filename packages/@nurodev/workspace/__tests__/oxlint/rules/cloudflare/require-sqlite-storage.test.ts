import { requireSqliteStorage } from '#/oxlint/rules/cloudflare/require-sqlite-storage.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/require-sqlite-storage', requireSqliteStorage, {
	invalid: [
		{
			code: /* javascript */ `export default defineConfig(() => ({ worker: { exports: { Counter: exports.durableObject({ storage: 'legacy-kv' }) } } }));`,
			errors: [{ messageId: 'requireSqliteStorage' }],
			name: 'the key-value backend',
		},
	],
	valid: [
		{
			code: /* javascript */ `export default defineConfig(() => ({ worker: { exports: { Counter: exports.durableObject({ storage: 'sqlite' }), Old: exports.durableObject({ state: 'deleted' }) } } }));`,
			name: 'SQLite, and an export with no storage',
		},
		{
			code: /* javascript */ `exports.durableObject({ storage: backend, ['storage']: 'legacy-kv' });\nexports.durableObject(other, { storage: 'legacy-kv' });\nexports.workflow({ storage: 'legacy-kv' });\nbindings.durableObject({ storage: 'legacy-kv' });\ndurableObject({ storage: 'legacy-kv' });\nconst options = { storage: 'legacy-kv' };`,
			name: 'storage that is not a literal, and objects that are not the options of a Durable Object export',
		},
	],
});
