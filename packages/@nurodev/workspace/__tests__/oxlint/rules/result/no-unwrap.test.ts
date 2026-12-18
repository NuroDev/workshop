import { noUnwrap } from '#/oxlint/rules/result/no-unwrap.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/no-unwrap', noUnwrap, {
	invalid: [
		{
			code: /* javascript */ `import { Result } from 'better-result';\nconst user = Result.try(() => load()).unwrap();`,
			errors: [{ messageId: 'noUnwrap' }],
			name: 'a `Result` unwrapped where it is made',
		},
		{
			code: /* javascript */ `import { Result } from 'better-result';\nconst loaded = await loadUser();\nsave(loaded.unwrap());`,
			errors: [{ messageId: 'noUnwrap' }],
			name: 'a `Result` from another function',
		},
		{
			code: /* typescript */ `import type { Result } from 'better-result';\nfunction read(result: Result<string, Error>): string { return result.unwrap('missing'); }`,
			errors: [{ messageId: 'noUnwrap' }],
			filename: 'read.ts',
			name: 'a file that imports only the type',
		},
	],
	valid: [
		{
			code: /* javascript */ `import { Result } from 'better-result';\nconst name = Result.try(() => load()).unwrapOr('unknown');`,
			name: 'a fallback',
		},
		{
			code: /* javascript */ `import { Result } from 'better-result';\nconst name = Result.try(() => load()).match({ err: () => 'unknown', ok: (user) => user.name });`,
			name: 'a `match`',
		},
		{
			code: /* javascript */ `import { parse } from 'some-parser';\nconst node = parse(source).unwrap();`,
			name: 'an `unwrap` method in a file without `better-result`',
		},
		{
			code: /* javascript */ `import { Result } from 'better-result';\nfunction unwrap(value) { return value; }\nunwrap(input);`,
			name: 'a function named `unwrap`',
		},
	],
});
