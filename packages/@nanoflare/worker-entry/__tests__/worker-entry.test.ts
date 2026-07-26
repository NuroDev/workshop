import { describe, expect, it } from 'vitest';
import { entryWorkerSource, USER_SERVICE_BINDING } from '~/index';

describe('entryWorkerSource', () => {
	it('is bundled ES module source with a default fetch handler', () => {
		expect(entryWorkerSource).toBeTypeOf('string');
		expect(entryWorkerSource).toContain('export ');
		expect(entryWorkerSource).toContain('fetch');
	});

	it('proxies requests through the user service binding', () => {
		expect(entryWorkerSource).toContain(`${USER_SERVICE_BINDING}.fetch`);
	});

	it('is compiled from TypeScript, not shipped as one', () => {
		// The `?worker-source` plugin must have bundled the real .ts file, so
		// no TypeScript-only syntax may survive into the emitted string.
		expect(entryWorkerSource).not.toContain('interface EntryEnv');
		expect(entryWorkerSource).not.toContain(': Promise<Response>');
	});
});
