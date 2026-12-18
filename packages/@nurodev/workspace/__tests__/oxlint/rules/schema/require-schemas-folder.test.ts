import { requireSchemasFolder } from '#/oxlint/rules/schema/require-schemas-folder.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const SOURCE_FILE = '/packages/example/src/utils/gateway.ts';

ruleTester.run('schema/require-schemas-folder', requireSchemasFolder, {
	invalid: [
		{
			code: /* javascript */ `import { z } from 'zod';\nconst UserSchema = z.object({ id: z.string() });`,
			errors: [{ data: { module: 'zod' }, messageId: 'requireSchemasFolder' }],
			filename: SOURCE_FILE,
			name: 'a zod schema in a utility',
		},
		{
			code: /* javascript */ `import * as v from 'valibot';\nconst UserSchema = v.object({ id: v.string() });`,
			errors: [{ data: { module: 'valibot' }, messageId: 'requireSchemasFolder' }],
			filename: SOURCE_FILE,
			name: 'a valibot schema in a utility',
		},
		{
			code: /* javascript */ `import { z } from 'zod/mini';`,
			errors: [{ data: { module: 'zod/mini' }, messageId: 'requireSchemasFolder' }],
			filename: '/workers/api/src/index.ts',
			name: 'a subpath of a schema library',
		},
		{
			code: /* typescript */ `import { type ZodType, z } from 'zod';`,
			errors: [{ data: { module: 'zod' }, messageId: 'requireSchemasFolder' }],
			filename: SOURCE_FILE,
			name: 'a value beside an inline type import',
		},
		{
			code: /* javascript */ `import { z } from 'zod';`,
			errors: [{ data: { module: 'zod' }, messageId: 'requireSchemasFolder' }],
			filename: '/packages/example/src/schemas.ts',
			name: 'a file named `schemas` that sits in no such folder',
		},
	],
	valid: [
		{
			code: /* javascript */ `import { z } from 'zod';\nexport const UserSchema = z.object({ id: z.string() });`,
			filename: '/packages/example/src/schemas/user.ts',
			name: 'a schema in the `schemas` folder',
		},
		{
			code: /* javascript */ `import * as v from 'valibot';`,
			filename: '/apps/web/src/features/login/schemas/form.ts',
			name: 'a nested `schemas` folder',
		},
		{
			code: /* typescript */ `import type { z } from 'zod';\nimport { type ZodType } from 'zod';\nimport { UserSchema } from '#/schemas/user.ts';`,
			filename: SOURCE_FILE,
			name: 'type imports, and a schema imported from the folder',
		},
		{
			code: /* javascript */ `import { z } from 'zodiac';`,
			filename: SOURCE_FILE,
			name: 'a module whose name only starts with `zod`',
		},
	],
});
