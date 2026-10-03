import { afterAll, afterEach, beforeAll } from 'vite-plus/test';

import { server } from './mocks/server';

beforeAll(async () => {
	server.listen({
		onUnhandledRequest: 'bypass',
	});
});

afterEach(() => {
	server.resetHandlers();
});

afterAll(() => {
	server.close();
});
