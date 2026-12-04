import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vite-plus/test';

import { isTestSignInEnabled } from '#/lib/test-sign-in.ts';
import { localTestEnv, send } from '#/tests/helpers.ts';

import config from '../cloudflare.config.ts';

const signInForm = {
	body: new URLSearchParams({ oauth_query: '' }),
	headers: { origin: 'http://localhost' },
	method: 'POST',
};

describe('isTestSignInEnabled', () => {
	it.each([
		['true', 'http://localhost:5173', true],
		['true', 'https://auth.localhost', true],
		['true', 'http://127.0.0.1:8787', true],
		['true', 'https://auth.nuro.dev', false],
		['true', 'https://auth.workers.dev', false],
		['true', 'https://localhost.example.com', false],
		['1', 'http://localhost:5173', false],
		[undefined, 'http://localhost:5173', false],
	])('flag %s with issuer %s is %s', (flag, url, expected) => {
		expect(
			isTestSignInEnabled({ AUTH_TEST_SIGN_IN: flag, BETTER_AUTH_URL: url }),
		).toBe(expected);
	});
});

describe('test-only sign-in in production config', () => {
	it.each([
		{ isPreview: false, mode: 'production' },
		{ isPreview: true, mode: 'production' },
	])('is not declared for %o', (context) => {
		const { worker } = config(context);

		expect(Object.keys(worker.env)).not.toContain('AUTH_TEST_SIGN_IN');
	});

	it('is off by default', async () => {
		expect(isTestSignInEnabled(env)).toBe(false);
		expect(await (await send('/sign-in')).text()).not.toContain('test-sign-in');
		expect((await send('/api/auth/test/sign-in', signInForm)).status).toBe(404);
		expect((await send('/test/clients', { body: '{}', method: 'POST' })).status).toBe(
			404,
		);
	});

	it('stays off when the flag is set on a deployed issuer', async () => {
		const deployed = {
			...localTestEnv(),
			BETTER_AUTH_URL: 'https://auth.nuro.dev',
		} as Env;

		expect((await send('/api/auth/test/sign-in', signInForm, deployed)).status).toBe(
			404,
		);
		expect(
			(await send('/test/clients', { body: '{}', method: 'POST' }, deployed))
				.status,
		).toBe(404);
	});

	it('signs in the test user when enabled locally', async () => {
		const response = await send('/api/auth/test/sign-in', signInForm, localTestEnv());

		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toBe('/account');
		expect(response.headers.getSetCookie().join()).toContain(
			'better-auth.session_token',
		);
	});
});
