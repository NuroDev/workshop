import { noRandomToken } from '#/oxlint/rules/no-random-token.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('no-random-token', noRandomToken, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const token = Math.random().toString(36).substring(2);
				const id = Math.random().toString(16).slice(2, 10);
				const plain = Math.random().toString();
			`,
			errors: [
				{
					messageId: 'noRandomToken',
				},
				{
					messageId: 'noRandomToken',
				},
				{
					messageId: 'noRandomToken',
				},
			],
			name: 'a random number turned into a string',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const id = crypto.randomUUID();
				const bytes = crypto.getRandomValues(new Uint8Array(32));
				const jitter = Math.random() * interval;
				const delay = Math.floor(Math.random() * 1_000).toString();
				const other = random().toString(36);
				const seeded = rng.random().toString(36);
				const computed = Math['random']().toString(36);
				const value = count.toString(36);
			`,
			name: 'secure randomness, arithmetic, and other calls',
		},
	],
});
