import { it } from 'vite-plus/test';

import { requireSchemasFolder } from '#/oxlint/rules/schema/require-schemas-folder.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const SOURCE_FILE = '/packages/presence/src/utils/gateway.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/schema/require-schemas-folder']).toBe('error');
});

ruleTester.run('schema/require-schemas-folder', requireSchemasFolder, {
	invalid: [
		{
			code: "import { z } from 'zod';\nconst UserSchema = z.object({ id: z.string() });",
			errors: [{ data: { module: 'zod' }, messageId: 'requireSchemasFolder' }],
			filename: SOURCE_FILE,
			name: 'a zod schema in a utility',
		},
		{
			code: "import * as v from 'valibot';\nconst UserSchema = v.object({ id: v.string() });",
			errors: [{ data: { module: 'valibot' }, messageId: 'requireSchemasFolder' }],
			filename: SOURCE_FILE,
			name: 'a valibot schema in a utility',
		},
		{
			code: "import { z } from 'zod/mini';",
			errors: [{ data: { module: 'zod/mini' }, messageId: 'requireSchemasFolder' }],
			filename: '/workers/api/src/index.ts',
			name: 'a subpath of a schema library',
		},
		{
			code: "import { type ZodType, z } from 'zod';",
			errors: 1,
			filename: SOURCE_FILE,
			name: 'a value beside an inline type import',
		},
	],
	valid: [
		{
			code: "import { z } from 'zod';\nexport const UserSchema = z.object({ id: z.string() });",
			filename: '/packages/presence/src/schemas/user.ts',
			name: 'a schema in the `schemas` folder',
		},
		{
			code: "import * as v from 'valibot';",
			filename: '/apps/web/src/features/login/schemas/form.ts',
			name: 'a nested `schemas` folder',
		},
		{
			code: "import type { z } from 'zod';\nimport { type ZodType } from 'zod';\nimport { UserSchema } from '#/schemas/user.ts';",
			filename: SOURCE_FILE,
			name: 'type imports, and a schema imported from the folder',
		},
		{
			code: "import { ZodError } from 'zod';",
			filename: '/packages/presence/__tests__/utils/gateway.test.ts',
			name: 'a test',
		},
		{
			code: "import { z } from 'zodiac';",
			filename: SOURCE_FILE,
			name: 'a module whose name only starts with `zod`',
		},
	],
});
