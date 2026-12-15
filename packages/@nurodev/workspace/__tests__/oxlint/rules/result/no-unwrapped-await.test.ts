import { it } from 'vite-plus/test';

import { noUnwrappedAwait } from '#/oxlint/rules/result/no-unwrapped-await.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'barrel.ts':
		"export * from './cycle.ts'; export * from 'loader'; export * from './load.ts'; export { load as renamed } from './load.ts';",
	'cycle.ts': "export * from './barrel.ts';",
	'default.ts': 'async function load() {} export default load;',
	'load.ts':
		'export async function load() {} export const loadLater = async () => {}; export default async function () {}',
	'package.json': JSON.stringify({ imports: { '#/*': './*' } }),
	'package.ts':
		"import start, { load } from 'loader'; export { load, start }; export { load as reload } from 'loader';",
	'packages/shared/index.ts': 'export async function load() {}',
	'packages/shared/package.json': JSON.stringify({
		exports: { '.': './index.ts' },
		name: '@scope/shared',
	}),
	'pnpm-workspace.yaml': '',
	'value.ts':
		'export const load = cache(async () => {}); export class Loader {} export default cache(load);',
});
const filename = resolveFixture('user.ts');

/**
 * Writes a file that imports one function and awaits it.
 *
 * @param clause The import clause, which names the function `load`
 * @param specifier The file to import it from
 * @returns The source text
 */
function createAwaitedImport(clause: string, specifier: string): string {
	return `import ${clause} from '${specifier}'; export async function getUser(): Promise<unknown> { return await load(); }`;
}

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/result/no-unwrapped-await']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({
				'nurodev/result/no-unwrapped-await': 'off',
			}),
		}),
	);
});

ruleTester.run('result/no-unwrapped-await', noUnwrappedAwait, {
	invalid: [
		{
			code: 'async function getUser(response: Response): Promise<unknown> { return await response.json(); }',
			errors: [{ messageId: 'noUnwrappedAwait' }],
			filename: 'user.ts',
			name: 'an awaited method of a value',
		},
		{
			code: "import { load } from 'loader'; async function getUser(): Promise<unknown> { return await load(); }",
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited function of a package',
		},
		{
			code: 'async function getUser(): Promise<unknown> { return await load(); }',
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited global function',
		},
		{
			code: 'async function getUser(pending: Promise<unknown>): Promise<unknown> { return await pending; }',
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited promise that a variable holds',
		},
		{
			code: "import { getName } from './name.ts'; async function getUser(env: Env): Promise<unknown> { return await Promise.all([getName(), env.KV.get('user')]); }",
			errors: 1,
			filename: 'user.ts',
			name: 'a `Promise.all` with a promise that can reject',
		},
		{
			code: 'async function getUser(pending: Array<Promise<unknown>>): Promise<unknown> { return await Promise.all(pending); }',
			errors: 1,
			filename: 'user.ts',
			name: 'a `Promise.all` of promises that the file cannot see',
		},
		{
			code: 'async function getUser(pending: Array<Promise<unknown>>): Promise<unknown> { return await Promise.race(pending); }',
			errors: 1,
			filename: 'user.ts',
			name: 'another `Promise` method',
		},
		{
			code: "import * as users from './users.ts'; async function getUser(): Promise<unknown> { return await users.load(); }",
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited member of a workspace namespace, which may be any value',
		},
		{
			code: 'const handler = async (c: Context): Promise<unknown> => await c.req.json();',
			errors: 1,
			filename: 'user.ts',
			name: 'an await in an arrow function',
		},
		{
			code: 'const user = await Result.map(async () => await response.json());',
			errors: 1,
			filename: 'user.ts',
			name: 'an await in the callback of another `Result` method',
		},
		{
			code: 'async function getUser(env: Env): Promise<unknown> { await env.API.load().catch(); return await env.API.load().catch(() => null).then(read); }',
			errors: 2,
			filename: 'user.ts',
			name: 'a `catch` without a handler, and a `catch` before another call',
		},
		{
			code: "async function charge(event: Event, step: WorkflowStep): Promise<void> { await env.API.charge(); await step.prompt(); await step.do('charge', async () => null); }",
			errors: 2,
			filename: 'order.ts',
			name: 'awaits beside the steps of a Workflow',
		},
		...[
			{
				clause: '{ load }',
				name: 'a re-exported import',
				specifier: './package.ts',
			},
			{
				clause: '{ reload as load }',
				name: 'a re-export',
				specifier: '#/package.ts',
			},
			{ clause: '{ start as load }', name: 'a default', specifier: './package.ts' },
			{ clause: '{ other as load }', name: 'a star', specifier: './barrel.ts' },
		].map(({ clause, name, specifier }) => ({
			code: createAwaitedImport(clause, specifier),
			errors: 1,
			filename,
			name: `an awaited function of a package that the workspace passes on through ${name}`,
		})),
		{
			code: createAwaitedImport('{ load }', './value.ts'),
			errors: 1,
			filename,
			name: 'an awaited import that is not declared as a function',
		},
		{
			code: createAwaitedImport('load', './value.ts'),
			errors: 1,
			filename,
			name: 'an awaited default import that is not declared as a function',
		},
	],
	valid: [
		{
			code: createAwaitedImport('{ load }', '@scope/shared'),
			filename,
			name: 'an awaited function of another workspace, which the rules also check',
		},
		...[
			{ clause: '{ load }', specifier: './load.ts' },
			{ clause: '{ loadLater as load }', specifier: '#/load.ts' },
			{ clause: 'load', specifier: './load.ts' },
			{ clause: 'load', specifier: './default.ts' },
			{ clause: '{ load }', specifier: './barrel.ts' },
			{ clause: '{ renamed as load }', specifier: './barrel.ts' },
			{ clause: '{ missing as load }', specifier: './load.ts' },
		].map(({ clause, specifier }) => ({
			code: createAwaitedImport(clause, specifier),
			filename,
			name: `\`import ${clause}\` from '${specifier}', which leads to a function of the workspace or to nothing`,
		})),
		{
			code: 'async function getUser(response: Response): Promise<unknown> { return Result.tryPromise(async () => await response.json()); }',
			filename: 'user.ts',
			name: 'an await in a `Result.tryPromise` callback',
		},
		{
			code: 'async function getUser(response: Response): Promise<unknown> { return await Result.tryPromise({ catch: (cause) => cause, try: async () => response.json() }); }',
			filename: 'user.ts',
			name: 'an awaited `Result.tryPromise`',
		},
		{
			code: "import { fetchBody } from '#/utils/fetch.ts'; async function getUser(): Promise<unknown> { return await fetchBody('/user'); }",
			filename: 'user.ts',
			name: 'an awaited function of the workspace, which this rule also checks',
		},
		{
			code: "import { fetchBody } from './fetch.ts'; async function getUser(): Promise<unknown> { return await fetchBody('/user'); }",
			filename: 'user.ts',
			name: 'an awaited function that a relative import brings in',
		},
		{
			code: 'async function getUser(): Promise<unknown> { return await loadUser(); } async function loadUser(): Promise<unknown> { return null; }',
			filename: 'user.ts',
			name: 'an awaited function that the file declares later',
		},
		{
			code: 'const loadUser = async (): Promise<unknown> => null; async function getUser(): Promise<unknown> { return await loadUser(); }',
			filename: 'user.ts',
			name: 'an awaited arrow function of the file',
		},
		{
			code: 'async function getUser(input: unknown): Promise<unknown> { return await UserSchema.safeParseAsync(input); }',
			filename: 'user.ts',
			name: 'an awaited safe parse',
		},
		{
			code: "import { getName } from './name.ts'; async function getUser(pending: Array<Promise<unknown>>): Promise<unknown> { await Promise.all([getName(), getName()]); return await Promise.allSettled(pending); }",
			filename: 'user.ts',
			name: 'a `Promise.all` of workspace functions and a `Promise.allSettled`',
		},
		{
			code: "async function loadPlugin(): Promise<unknown> { return await import('./plugin.ts'); }",
			filename: 'user.ts',
			name: 'a dynamic import',
		},
		{
			code: "class Account { async alarm(): Promise<void> { await this.ctx.storage.put('key', 1); const save = async (): Promise<void> => { await this.ctx.storage.deleteAll(); }; await save(); } }",
			filename: 'user.ts',
			name: 'an await inside a class, whose methods the runtime calls',
		},
		{
			code: 'async function getUser(env: Env): Promise<unknown> { return await env.API.load().catch(() => null); }',
			filename: 'user.ts',
			name: 'a promise with a `catch` handler',
		},
		{
			code: "async function charge(step: WorkflowStep): Promise<void> { await step.do('charge', async () => { const response = await env.API.charge(); return await response.json(); }); }",
			filename: 'order.ts',
			name: 'an await in a Workflow step, which a rejection fails',
		},
		{
			code: "async function wait(step: WorkflowStep): Promise<void> { await step.sleep('wait', '1 hour'); await step.sleepUntil('due', date); await step.waitForEvent('paid', { type: 'paid' }); await Promise.all([step.do('a', async () => null), step.do('b', async () => null)]); }",
			filename: 'order.ts',
			name: 'the steps of a Workflow, whose failure ends the Workflow',
		},
	],
});
