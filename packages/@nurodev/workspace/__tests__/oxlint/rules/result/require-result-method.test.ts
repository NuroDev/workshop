import { it } from 'vite-plus/test';

import { requireResultMethod } from '#/oxlint/rules/result/require-result-method.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'cycle.ts':
		"import { User } from './user.ts'; export class Cycle extends User {} export class Self extends Self {}",
	'gateway.ts':
		"import { DurableObject } from 'cloudflare:workers'; export class Gateway extends DurableObject {} export const create = () => {};",
	'package.json': JSON.stringify({ imports: { '#/*': './*' } }),
	'plain.ts': 'class Base {} export default class Plain extends Base {}',
	'presence.ts':
		"import { Gateway } from '#/gateway.ts'; export const Presence = class extends Gateway {};",
	'user.ts':
		"import { Cycle } from './cycle.ts'; export class User extends Cycle { async load() { await this.kv.get('a'); } }",
});
const filename = resolveFixture('user.ts');
const METHOD = "async load(): Promise<void> { await this.kv.get('user'); }";

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/result/require-result-method']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({
				'nurodev/result/require-result-method': 'off',
			}),
		}),
	);
});

ruleTester.run('result/require-result-method', requireResultMethod, {
	invalid: [
		{
			code: `class User { ${METHOD} }`,
			errors: [{ messageId: 'requireResultMethod' }],
			filename,
			name: 'a class that extends nothing',
		},
		{
			code: `const User = class { ${METHOD} };`,
			errors: 1,
			filename,
			name: 'a class expression',
		},
		{
			code: `import Plain from './plain.ts'; class User extends Plain { ${METHOD} }`,
			errors: 1,
			filename,
			name: 'a class whose ancestors are all in the workspace',
		},
		{
			code: `class User extends EventTarget { ${METHOD} }`,
			errors: 1,
			filename,
			name: 'a subclass of a global',
		},
		{
			code: `import { create } from './gateway.ts'; class User extends create { ${METHOD} }`,
			errors: 1,
			filename,
			name: 'a class that extends a function',
		},
		{
			code: `import { Cycle, Self } from './cycle.ts'; class User extends Cycle { ${METHOD} } class Other extends Self { ${METHOD} }`,
			errors: 2,
			filename,
			name: 'a cycle of classes',
		},
		{
			code: 'class User { load = async (): Promise<void> => { await fetchUser(); }; }',
			errors: 1,
			filename,
			name: 'a function that a field holds',
		},
		{
			code: 'class User { constructor(private readonly reader: Reader) {} read = this.reader.read; async load(): Promise<void> { await this.read(); } }',
			errors: 1,
			filename,
			name: 'a call of a field, which may hold any function',
		},
		{
			code: 'class User { async load(): Promise<void> { await Promise.all(this.ids.map(async (id) => await this.kv.get(id))); } }',
			errors: 2,
			filename,
			name: 'a callback inside a method',
		},
	],
	valid: [
		{
			code: "class User { async load(): Promise<Result<string, unknown>> { return await Result.tryPromise(async () => await this.kv.get('user')); } }",
			filename,
			name: 'an await in a `Result.tryPromise` callback',
		},
		{
			code: 'class User { async load(): Promise<void> { await this.read(); await Promise.all([this.read(), this.#write()]); } async read(): Promise<void> {} async #write(): Promise<void> {} }',
			filename,
			name: 'methods of the same class, which this rule also checks',
		},
		{
			code: "class User { get load() { return async (): Promise<void> => { await this.kv.get('user'); }; } }",
			filename,
			name: 'a getter',
		},
		{
			code: `import { DurableObject } from 'cloudflare:workers'; class User extends DurableObject { ${METHOD} }`,
			filename,
			name: 'a class that extends a class of a package',
		},
		{
			code: `import { Presence } from '#/presence.ts'; class User extends Presence { ${METHOD} }`,
			filename,
			name: 'a class whose ancestor in another file extends a class of a package',
		},
		{
			code: `import * as agents from 'agents'; class User extends agents.Agent { ${METHOD} }`,
			filename,
			name: 'a class that extends a member of a namespace',
		},
		{
			code: "async function load(): Promise<void> { await kv.get('user'); }",
			filename,
			name: 'a function, which `result/no-unwrapped-await` checks',
		},
		{
			code: "class Charger { async charge(step: WorkflowStep): Promise<void> { await step.do('charge', async () => { await this.api.charge(); }); } }",
			filename,
			name: 'a Workflow step and an await in it',
		},
	],
});
