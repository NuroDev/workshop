import { afterAll, afterEach, beforeAll } from 'vite-plus/test';

import { server } from './mocks/server';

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
