import { describe, expect, it } from 'vitest';
import { entryWorkerModule, USER_SERVICE_BINDING } from '~/index';

describe('entryWorkerModule', () => {
	it('is an ES module with a default fetch handler', () => {
		expect(entryWorkerModule.name).toMatch(/\.mjs$/);
		expect(entryWorkerModule.esModule).toContain('export default');
		expect(entryWorkerModule.esModule).toContain('async fetch(request, env)');
	});

	it('proxies requests through the user service binding', () => {
		expect(entryWorkerModule.esModule).toContain(
			`env.${USER_SERVICE_BINDING}.fetch(request)`,
		);
	});
});
