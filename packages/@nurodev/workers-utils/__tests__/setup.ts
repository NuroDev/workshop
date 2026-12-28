import { afterAll, afterEach, beforeAll } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.mock.ts';

beforeAll(() => {
	server.configure({
		onUnhandledFrame: 'bypass',
	});
	server.enable();
});

afterEach(() => {
	server.resetHandlers();
});

afterAll(() => {
	server.disable();
});
