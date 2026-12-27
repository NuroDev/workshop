import { afterAll, afterEach, beforeAll } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.mock.ts';

const unhandledRequests: Array<string> = [];

beforeAll(() => {
	server.configure({
		onUnhandledFrame: async ({ frame }) => {
			const message = await frame.getUnhandledMessage();
			unhandledRequests.push(message);
			throw new Error(message);
		},
	});
	server.enable();
});

afterEach(() => {
	server.resetHandlers();
	failOnUnhandledRequests();
});

afterAll(() => {
	server.disable();
});

function failOnUnhandledRequests(): void {
	const messages = unhandledRequests.splice(0);
	if (messages.length > 0) {
		throw new Error(messages.join('\n'));
	}
}
