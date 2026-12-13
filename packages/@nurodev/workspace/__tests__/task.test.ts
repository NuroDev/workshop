import { describe, expect, it } from 'vite-plus/test';

import { task } from '#/vite-plus/index.ts';
import type { DependsOn } from '#/vite-plus/tasks.ts';

const WORKSPACE_BUILDS = {
	from: ['dependencies', 'devDependencies'],
	task: 'task:build',
} satisfies DependsOn[number];

describe('task.build', () => {
	it('builds with vp after workspace dependencies', () => {
		const definition = task.build();

		expect(definition.command).toBe('vp build');
		expect(definition.dependsOn).toEqual([WORKSPACE_BUILDS]);
	});

	it('keys the cache on preview builds and ignores generated Cloudflare files', () => {
		expect(task.build().cache).toEqual({
			env: ['CLOUDFLARE_PREVIEW_BUILD'],
			input: [{ auto: true }, '!.cloudflare/**'],
		});
	});

	it('appends extra dependencies after the defaults', () => {
		expect(task.build({ dependsOn: ['task:typecheck'] }).dependsOn).toEqual([
			WORKSPACE_BUILDS,
			'task:typecheck',
		]);
	});
});

describe('task.deploy', () => {
	it('deploys uncached after building and typechecking', () => {
		expect(task.deploy()).toEqual({
			cache: false,
			command: 'cf deploy',
			dependsOn: ['task:build', 'task:typecheck'],
		});
	});

	it('uploads a preview when asked', () => {
		expect(task.deploy({ preview: true }).command).toBe('cf previews deploy');
	});
});

describe('task.dev and task.preview', () => {
	it.each([
		['dev', task.dev()],
		['preview', task.preview()],
	])('%s runs uncached after workspace dependencies', (name, definition) => {
		expect(definition).toEqual({
			cache: false,
			command: `vp ${name}`,
			dependsOn: [WORKSPACE_BUILDS],
		});
	});
});

describe('task.pack', () => {
	it('packs with the default cache after workspace dependencies', () => {
		expect(task.pack()).toEqual({
			command: 'vp pack',
			dependsOn: [WORKSPACE_BUILDS],
		});
	});

	it('watches uncached without cleaning the output', () => {
		expect(task.pack({ watch: true })).toEqual({
			cache: false,
			command: 'vp pack --watch --no-clean',
			dependsOn: [WORKSPACE_BUILDS],
		});
	});
});

describe('task.test', () => {
	it.each([
		[{}, 'vp test run'],
		[{ coverage: true }, 'vp test run --coverage'],
		[{ watch: true }, 'vp test'],
		[{ coverage: true, watch: true }, 'vp test --coverage'],
	])('%o runs %s', (options, command) => {
		expect(task.test(options)).toEqual({
			cache: false,
			command,
		});
	});

	it('passes dependencies through', () => {
		expect(
			task.test({
				dependsOn: ['task:build'],
			}).dependsOn,
		).toEqual(['task:build']);
	});
});

describe('task.typecheck', () => {
	it('checks the default project after workspace dependencies', () => {
		expect(task.typecheck()).toEqual({
			command: 'tsrs -b tsconfig.json --noEmit --fast',
			dependsOn: [WORKSPACE_BUILDS],
		});
	});

	it('checks each listed project', () => {
		const definition = task.typecheck({
			projects: ['tsconfig.json', '__tests__/tsconfig.json'],
		});

		expect(definition.command).toBe(
			'tsrs -b tsconfig.json __tests__/tsconfig.json --noEmit --fast',
		);
	});
});

describe('task.typegen', () => {
	it('generates Worker types uncached', () => {
		expect(task.typegen()).toEqual({ cache: false, command: 'cf workers types' });
	});
});
