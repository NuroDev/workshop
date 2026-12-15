import { it } from 'vite-plus/test';

import { noInternalOverride } from '#/oxlint/rules/no-internal-override.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'packages/shared/package.json': JSON.stringify({
		exports: { '.': './src/index.ts' },
		name: '@scope/shared',
	}),
	'packages/shared/src/gateway.ts': `
		export class Gateway {
			/**
			 * @deprecated Do not override internal methods
			 */
			public async alarm() {}

			/**
			 * Override it to react to events.
			 */
			onDispatch() {}

			close() {}
		}
	`,
	'packages/shared/src/index.ts': `
		import { Gateway } from './gateway.ts';
		import { Missing } from 'missing';

		export class Presence extends Gateway {
			/** @deprecated Do not override internal methods */
			override onDispatch() {}
		}
		export function createPresence() {
			return class extends Presence {};
		}
		export class Loop extends Loop {}
		export class Other extends Missing {}
		export const createOther = () => Other;
		export function createNothing() {}
	`,
	'pnpm-workspace.yaml': '',
});
const filename = resolveFixture('workers/app/src/index.ts');

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-internal-override']).toBe('error');
});

ruleTester.run('no-internal-override', noInternalOverride, {
	invalid: [
		{
			code: "import { Presence } from '@scope/shared'; export class App extends Presence { override onDispatch() {} override async alarm() {} }",
			errors: ['onDispatch', 'alarm'].map((name) => ({
				data: { name },
				messageId: 'noInternalOverride',
			})),
			filename,
			name: 'a member of the parent, and one of its parent',
		},
		{
			code: "import { createPresence } from '@scope/shared'; export const App = class extends createPresence() { alarm = async () => {}; };",
			errors: 1,
			filename,
			name: 'a member of a class that a function creates',
		},
		{
			code: "import { createPresence } from '@scope/shared'; const Base = createPresence(); export class App extends Base { alarm() {} }",
			errors: 1,
			filename,
			name: 'a member of a created class that a variable holds',
		},
		{
			code: "class Base { /** @deprecated Do not override internal methods */ alarm() {} } class App extends Base { 'alarm'() {} }",
			errors: 1,
			filename,
			name: 'a quoted member, with the parent in the same file',
		},
	],
	valid: [
		{
			code: "import { Gateway } from '../../../packages/shared/src/gateway.ts'; export class App extends Gateway { onDispatch() {} close() {} [alarm]() {} static alarm() {} static {} }",
			filename,
			name: 'members that the parent does not mark as internal',
		},
		{
			code: "import { Loop, Other, createNothing, createOther } from '@scope/shared'; class A extends Loop { alarm() {} } class B extends Other { alarm() {} } class C extends createNothing() { alarm() {} } class D extends createOther() { alarm() {} }",
			filename,
			name: 'parents that lead nowhere',
		},
		{
			code: 'class A { alarm() {} } class B extends DurableObject { alarm() {} } class C extends base.Gateway { alarm() {} }',
			filename,
			name: 'a class without a parent in the repository',
		},
	],
});
