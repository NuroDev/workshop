import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';
import { getGatewayUrl } from '#/utils/gateway.ts';

describe('getGatewayUrl', () => {
	beforeEach(() => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('returns the URL from the Discord API on success', async ({ expect }) => {
		server.use(
			http.get('https://discord.com/api/gateway', () =>
				HttpResponse.json({ url: 'wss://custom.gateway.example/?v=10' }),
			),
		);

		const url = await getGatewayUrl();
		expect(url).toBe('wss://custom.gateway.example/?v=10');
	});

	it('returns the default endpoint when the response is not ok', async ({ expect }) => {
		server.use(
			http.get('https://discord.com/api/gateway', () =>
				HttpResponse.text('oops', { status: 500 }),
			),
		);

		const url = await getGatewayUrl();
		expect(url).toBe('wss://gateway.discord.gg/?v=10&encoding=json');
	});

	it('returns the default endpoint when the response is missing the url field', async ({
		expect,
	}) => {
		server.use(
			http.get('https://discord.com/api/gateway', () => HttpResponse.json({})),
		);

		const url = await getGatewayUrl();
		expect(url).toBe('wss://gateway.discord.gg/?v=10&encoding=json');
	});

	it('returns the default endpoint when fetch throws', async ({ expect }) => {
		server.use(
			http.get('https://discord.com/api/gateway', () => HttpResponse.error()),
		);

		const url = await getGatewayUrl();
		expect(url).toBe('wss://gateway.discord.gg/?v=10&encoding=json');
	});
});
