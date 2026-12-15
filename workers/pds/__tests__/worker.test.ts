import { describe, it } from 'vite-plus/test';

const sources = import.meta.glob<string>('../src/**', {
	eager: true,
	import: 'default',
	query: '?raw',
});

describe('entrypoint', () => {
	it('is only a re-export of `@getcirrus/pds`, which owns routing, storage and identity', ({
		expect,
	}) => {
		expect(Object.keys(sources)).toEqual(['../src/index.ts']);
		expect(sources['../src/index.ts']?.trim()).toBe(
			"export { default, AccountDurableObject } from '@getcirrus/pds';",
		);
	});
});
