import { afterAll, afterEach, beforeAll, beforeEach } from 'vite-plus/test';

import { mockRex } from '#/tests/mocks/rex.mock.ts';
import { server } from '#/tests/mocks/server.mock.ts';

beforeAll(() => {
	server.configure({
		onUnhandledFrame: 'bypass',
	});
	server.enable();
});

beforeEach(async () => {
	await mockRex({
		archives: {},
	});
});

afterEach(() => {
	server.resetHandlers();
});

afterAll(() => {
	server.disable();
});
