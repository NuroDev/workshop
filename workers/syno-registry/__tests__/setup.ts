import { afterAll, afterEach, beforeAll, beforeEach } from 'vite-plus/test';

import { useRexRelease } from '#/tests/mocks/rex.ts';
import { server } from '#/tests/mocks/server.ts';

beforeAll(() => {
	server.configure({
		onUnhandledFrame: 'bypass',
	});
	server.enable();
});

/**
 * Rex has no Linux build unless a test serves one, so a test that sets up
 * Tailscale sees a catalog of Tailscale alone.
 */
beforeEach(async () => {
	await useRexRelease({ artifacts: {} });
});

afterEach(() => {
	server.resetHandlers();
});

afterAll(() => {
	server.disable();
});
