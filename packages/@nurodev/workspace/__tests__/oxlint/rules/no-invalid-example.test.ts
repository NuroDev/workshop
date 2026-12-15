import { it } from 'vite-plus/test';

import { noInvalidExample } from '#/oxlint/rules/no-invalid-example.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'packages/shared/package.json': JSON.stringify({
		exports: {
			'.': './src/index.ts',
			'./built': { default: './dist/built.mjs' },
			'./package.json': './package.json',
		},
		name: '@scope/shared',
	}),
	'packages/shared/src/index.ts':
		"export function load() {} export interface User { id: string } export enum Role { Admin } export const { a, b: [c] } = load(); export * as types from './types.ts'; export * from './types.ts'; export * from './index.ts';",
	'packages/shared/src/types.ts': 'export type Id = string; export default 1;',
	'packages/wild/index.ts': "export * from 'zod';",
	'packages/wild/package.json': JSON.stringify({
		exports: { '.': './index.ts', './*': './src/*.ts' },
		name: '@scope/wild',
	}),
	'pnpm-workspace.yaml': '',
});
const filename = resolveFixture('packages/shared/src/load.ts');

/**
 * Writes a function whose JSDoc comment holds a code example.
 *
 * @param example The lines of the example
 * @returns The source text
 */
function createExample(...example: Array<string>): string {
	return [
		'/**',
		' * Loads a user.',
		' *',
		' * @example',
		' * \t```ts',
		...example.map((line) => ` * \t${line}`),
		' * \t```;',
		' */',
		'export function load() {}',
	].join('\n');
}

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-invalid-example']).toBe('error');
});

ruleTester.run('no-invalid-example', noInvalidExample, {
	invalid: [
		{
			code: createExample('const user = load(;'),
			errors: [{ messageId: 'noInvalidExample' }],
			filename,
			name: 'an example that does not parse',
		},
		{
			code: createExample(
				"import { load, loadAll } from '@scope/shared';",
				"import { save } from '@scope/shared/save';",
			),
			errors: [
				"'@scope/shared' does not export `loadAll`",
				"'@scope/shared/save' is not an export of the package",
			].map((problem) => ({ data: { problem }, messageId: 'noInvalidExample' })),
			filename,
			name: 'a name and an entry point that the workspace does not export',
		},
		{
			code: createExample("import type { Account } from '@scope/shared';"),
			errors: 1,
			filename,
			name: 'a type that the workspace does not export',
		},
		{
			code: '/**\n * ```typescript title="load.ts"\n * load(;\n * ```\n */\nexport const a = 1;',
			errors: 1,
			filename,
			name: 'a long language name with a title',
		},
	],
	valid: [
		{
			code: createExample(
				"import { load } from '@scope/shared';",
				"import * as shared from '@scope/shared';",
				"import type { User } from '@scope/shared';",
				"import { type Id, Role, User as Member, a, c, types } from '@scope/shared';",
				"import pkg from '@scope/shared/package.json' with { type: 'json' };",
				"import { built } from '@scope/shared/built';",
				"import { z as y } from '@scope/wild';",
				"import { page } from '@scope/wild/page';",
				"import { z } from 'zod';",
				'',
				'const user = await load();',
			),
			filename,
			name: 'exports of the workspace, types and an npm package',
		},
		{
			code: createExample("userId: '42',", 'onLoad: () => {},'),
			filename,
			name: 'properties of an object',
		},
		{
			code: '/** Run `load(;` */\n/* ```ts\nload(;\n``` */\n// ```ts\nexport const a = 1;',
			filename,
			name: 'comments that hold no JSDoc example',
		},
	],
});
