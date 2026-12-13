import { it } from 'vite-plus/test';

import { preferInferredSchemaType } from '#/oxlint/rules/prefer-inferred-schema-type.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/prefer-inferred-schema-type']).toBe('error');
});

ruleTester.run('prefer-inferred-schema-type', preferInferredSchemaType, {
	invalid: [
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\ntype User = { name: string };",
			errors: [{ data: { name: 'User' }, messageId: 'preferInferredSchemaType' }],
			filename: 'user.ts',
			name: 'a hand-written type alias',
		},
		{
			code: "import { z } from 'zod';\nexport const User = z.object({ name: z.string() });\nexport interface User { name: string }",
			errors: 1,
			filename: 'user.ts',
			name: 'an exported interface',
		},
		{
			code: "import { z } from 'zod';\ninterface User { name: string }\nconst User = z.object({ name: z.string() }).strict();",
			errors: 1,
			filename: 'user.ts',
			name: 'a type declared before a chained schema',
		},
		{
			code: "import * as v from 'valibot';\nconst User = v.object({ name: v.string() });\ntype User = { name: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a namespace import',
		},
		{
			code: "import { object, string } from 'valibot';\nconst User = object({ name: string() });\ntype User = { name: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a valibot schema from a named import',
		},
		{
			code: "import { z } from 'zod/mini';\nconst User = z.object({ name: z.string() });\ntype User = { name: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a schema from a subpath of the library',
		},
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\nconst Admin = User.extend({ role: z.string() });\ntype Admin = { name: string; role: string };",
			errors: 1,
			filename: 'user.ts',
			name: 'a schema built from another schema',
		},
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\nconst Post = z.object({ title: z.string() });\ntype User = z.infer<typeof Post>;",
			errors: 1,
			filename: 'user.ts',
			name: 'a type derived from a different schema',
		},
	],
	valid: [
		{
			code: "import { z } from 'zod';\nexport const User = z.object({ name: z.string() });\nexport type User = z.infer<typeof User>;",
			filename: 'user.ts',
			name: 'a type inferred from a zod schema',
		},
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\ntype User = z.output<typeof User>;\ntype UserInput = z.input<typeof User>;",
			filename: 'user.ts',
			name: 'the input and output types of a zod schema',
		},
		{
			code: "import * as v from 'valibot';\nconst User = v.object({ name: v.string() });\ntype User = v.InferOutput<typeof User>;",
			filename: 'user.ts',
			name: 'a type inferred from a valibot schema',
		},
		{
			code: "import { z } from 'zod';\nconst User = z.object({ name: z.string() });\ninterface Options { strict: boolean }",
			filename: 'user.ts',
			name: 'a type that shares no name with a schema',
		},
		{
			code: 'const User = create({ name: string() });\ntype User = { name: string };',
			filename: 'user.ts',
			name: 'a value that no schema library built',
		},
		{
			code: "import { z } from 'zod';\nconst User = z;\ntype User = { name: string };",
			filename: 'user.ts',
			name: 'a value that is not a call',
		},
	],
});
