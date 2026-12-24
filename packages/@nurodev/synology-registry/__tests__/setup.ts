import { afterAll, afterEach, beforeAll, beforeEach } from 'vite-plus/test';

import { mockBuilt } from '#/tests/mocks/built.mock.ts';
import { server } from '#/tests/mocks/server.mock.ts';
import { mockUpstream } from '#/tests/mocks/upstream.mock.ts';

beforeAll(() => {
	server.configure({
		onUnhandledFrame: 'bypass',
	});
	server.enable();
});

beforeEach(() => {
	mockUpstream();
	mockBuilt();
});

afterEach(() => {
	server.resetHandlers();
});

afterAll(() => {
	server.disable();
});
