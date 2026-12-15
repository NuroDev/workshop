import { it } from 'vite-plus/test';

import { preferTestContextExpect } from '#/oxlint/rules/test/prefer-test-context-expect.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/test/prefer-test-context-expect']).toBe('error');
});

ruleTester.run('test/prefer-test-context-expect', preferTestContextExpect, {
	invalid: [
		{
			code: "import { expect, it } from 'vite-plus/test';",
			errors: [{ messageId: 'preferTestContextExpect' }],
			filename: 'a.test.ts',
			name: '`expect` imported from Vite+',
		},
		{
			code: "import { expect } from 'vitest';",
			errors: 1,
			filename: 'a.test.ts',
			name: '`expect` imported from Vitest',
		},
		{
			code: "import { expect as assert } from 'vite-plus/test';",
			errors: 1,
			filename: 'a.test.ts',
			name: '`expect` imported under another name',
		},
	],
	valid: [
		{
			code: "import { it } from 'vite-plus/test';\nit('adds', ({ expect }) => { expect(1 + 1).toBe(2); });",
			filename: 'a.test.ts',
			name: '`expect` taken from the test context',
		},
		{
			code: "import { describe, it, vi } from 'vite-plus/test';",
			filename: 'a.test.ts',
			name: 'other test imports',
		},
		{
			code: "import { expect } from 'chai';",
			filename: 'a.test.ts',
			name: '`expect` imported from another module',
		},
		{
			code: "import type { ExpectStatic } from 'vite-plus/test';",
			filename: 'a.test.ts',
			name: 'a type import',
		},
	],
});
