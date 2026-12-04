import { describe, expect, it } from 'vite-plus/test';

import { signedOAuthQuery } from '#/lib/oauth-query.ts';
import { TEST_USER } from '#/lib/test-sign-in.ts';
import { cookiesFrom, ISSUER, localTestEnv, send } from '#/tests/helpers.ts';

const REDIRECT_URI = 'https://rp.example/callback';
const NAVIGATE = { 'sec-fetch-mode': 'navigate' };

interface RegisteredClient {
	client_id: string;
	client_secret: string;
}

function base64url(bytes: ArrayBuffer | Uint8Array): string {
	return btoa(String.fromCharCode(...new Uint8Array(bytes)))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');
}

function decodeSegment(segment: string): Record<string, unknown> {
	return JSON.parse(atob(segment.replaceAll('-', '+').replaceAll('_', '/')));
}

async function registerClient(
	bindings: Env,
	skipConsent = true,
): Promise<RegisteredClient> {
	const response = await send(
		'/test/clients',
		{
			body: JSON.stringify({
				client_name: 'oidc-test',
				redirect_uris: [REDIRECT_URI],
				skip_consent: skipConsent,
				token_endpoint_auth_method: 'client_secret_basic',
			}),
			headers: { 'content-type': 'application/json' },
			method: 'POST',
		},
		bindings,
	);
	expect(response.status).toBe(201);
	return response.json();
}

/** Runs authorize, then the test sign-in, and returns the code from the callback. */
async function authorize(
	bindings: Env,
	client: RegisteredClient,
	challenge: string,
): Promise<URL> {
	const params = new URLSearchParams({
		client_id: client.client_id,
		code_challenge: challenge,
		code_challenge_method: 'S256',
		nonce: 'n-0S6_WzA2Mj',
		redirect_uri: REDIRECT_URI,
		response_type: 'code',
		scope: 'openid profile email',
		state: 'af0ifjsldkj',
	});
	const toLogin = await send(
		`/api/auth/oauth2/authorize?${params}`,
		{ headers: NAVIGATE },
		bindings,
	);
	expect(toLogin.status).toBe(302);

	const loginUrl = new URL(toLogin.headers.get('location') ?? '', ISSUER);
	expect(loginUrl.pathname).toBe('/sign-in');

	const signedIn = await send(
		'/api/auth/test/sign-in',
		{
			body: new URLSearchParams({
				oauth_query: signedOAuthQuery(loginUrl.search) ?? '',
			}),
			headers: { ...NAVIGATE, origin: ISSUER },
			method: 'POST',
		},
		bindings,
	);
	expect(signedIn.status).toBe(302);
	expect(cookiesFrom(signedIn)).toContain('session_token');
	return new URL(signedIn.headers.get('location') ?? '');
}

async function exchange(
	bindings: Env,
	client: RegisteredClient,
	grant: { code: string; verifier: string },
): Promise<Response> {
	const { code, verifier } = grant;
	return send(
		'/api/auth/oauth2/token',
		{
			body: new URLSearchParams({
				code,
				code_verifier: verifier,
				grant_type: 'authorization_code',
				redirect_uri: REDIRECT_URI,
			}),
			headers: {
				authorization: `Basic ${btoa(`${client.client_id}:${client.client_secret}`)}`,
			},
			method: 'POST',
		},
		bindings,
	);
}

describe('discovery', () => {
	it('advertises an RS256, S256-only OpenID provider', async () => {
		const metadata = await (
			await send('/.well-known/openid-configuration')
		).json<Record<string, unknown>>();

		expect(metadata).toMatchObject({
			authorization_endpoint: `${ISSUER}/api/auth/oauth2/authorize`,
			code_challenge_methods_supported: ['S256'],
			issuer: ISSUER,
			jwks_uri: `${ISSUER}/api/auth/jwks`,
			response_types_supported: ['code'],
			token_endpoint: `${ISSUER}/api/auth/oauth2/token`,
			userinfo_endpoint: `${ISSUER}/api/auth/oauth2/userinfo`,
		});
		expect(metadata.id_token_signing_alg_values_supported).toContain('RS256');
		expect(metadata.scopes_supported).toContain('openid');
	});
});

describe('authorization code flow with PKCE', () => {
	it('issues a verifiable RS256 ID token, UserInfo, and single-use codes', async () => {
		const bindings = localTestEnv();
		const client = await registerClient(bindings);
		const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
		const challenge = base64url(
			await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
		);

		const callback = await authorize(bindings, client, challenge);
		expect(`${callback.origin}${callback.pathname}`).toBe(REDIRECT_URI);
		expect(callback.searchParams.get('state')).toBe('af0ifjsldkj');
		expect(callback.searchParams.get('iss')).toBe(ISSUER);
		const code = callback.searchParams.get('code') ?? '';

		const tokenResponse = await exchange(bindings, client, { code, verifier });
		expect(tokenResponse.status).toBe(200);
		const tokens = await tokenResponse.json<{
			access_token: string;
			id_token: string;
		}>();

		const [header = '', payload = '', signature = ''] = tokens.id_token.split('.');
		const { kid, alg } = decodeSegment(header);
		expect(alg).toBe('RS256');
		const { keys } = await (
			await send('/api/auth/jwks', {}, bindings)
		).json<{
			keys: Array<JsonWebKey & { kid: string }>;
		}>();
		const jwk = keys.find((key) => key.kid === kid);
		expect(jwk?.kty).toBe('RSA');
		const key = await crypto.subtle.importKey(
			'jwk',
			{ alg: 'RS256', e: jwk?.e, kty: 'RSA', n: jwk?.n },
			{ hash: 'SHA-256', name: 'RSASSA-PKCS1-v1_5' },
			false,
			['verify'],
		);
		const signatureBytes = Uint8Array.from(
			atob(signature.replaceAll('-', '+').replaceAll('_', '/')),
			(char) => char.charCodeAt(0),
		);
		expect(
			await crypto.subtle.verify(
				'RSASSA-PKCS1-v1_5',
				key,
				signatureBytes,
				new TextEncoder().encode(`${header}.${payload}`),
			),
		).toBe(true);
		expect(decodeSegment(payload)).toMatchObject({
			aud: client.client_id,
			iss: ISSUER,
			nonce: 'n-0S6_WzA2Mj',
		});

		const userInfo = await send(
			'/api/auth/oauth2/userinfo',
			{ headers: { authorization: `Bearer ${tokens.access_token}` } },
			bindings,
		);
		expect(await userInfo.json()).toMatchObject({
			email: TEST_USER.email,
			email_verified: true,
			name: TEST_USER.name,
		});

		const replay = await exchange(bindings, client, { code, verifier });
		expect(replay.status).toBe(400);
		expect(await replay.json()).toMatchObject({ error: 'invalid_grant' });
	});

	it('rejects a code redeemed with the wrong verifier', async () => {
		const bindings = localTestEnv();
		const client = await registerClient(bindings);
		const challenge = base64url(
			await crypto.subtle.digest(
				'SHA-256',
				new TextEncoder().encode('right-verifier'),
			),
		);
		const code =
			(await authorize(bindings, client, challenge)).searchParams.get('code') ?? '';

		const response = await exchange(bindings, client, {
			code,
			verifier: 'wrong-verifier'.padEnd(43, 'x'),
		});
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ error: 'invalid_grant' });
	});

	it('asks for consent and resumes through the no-JavaScript consent form', async () => {
		const bindings = localTestEnv();
		const client = await registerClient(bindings, false);
		const challenge = base64url(crypto.getRandomValues(new Uint8Array(32)));
		const params = new URLSearchParams({
			client_id: client.client_id,
			code_challenge: challenge,
			code_challenge_method: 'S256',
			redirect_uri: REDIRECT_URI,
			response_type: 'code',
			scope: 'openid',
			state: 'consent-state',
		});
		const toLogin = await send(
			`/api/auth/oauth2/authorize?${params}`,
			{ headers: NAVIGATE },
			bindings,
		);
		const loginUrl = new URL(toLogin.headers.get('location') ?? '', ISSUER);
		const signedIn = await send(
			'/api/auth/test/sign-in',
			{
				body: new URLSearchParams({
					oauth_query: signedOAuthQuery(loginUrl.search) ?? '',
				}),
				headers: { ...NAVIGATE, origin: ISSUER },
				method: 'POST',
			},
			bindings,
		);
		const consentUrl = new URL(signedIn.headers.get('location') ?? '', ISSUER);
		expect(consentUrl.pathname).toBe('/consent');

		const consent = (origin: string): Promise<Response> =>
			send(
				'/consent',
				{
					body: new URLSearchParams({
						accept: 'true',
						oauth_query: signedOAuthQuery(consentUrl.search) ?? '',
					}),
					headers: { ...NAVIGATE, cookie: cookiesFrom(signedIn), origin },
					method: 'POST',
				},
				bindings,
			);

		expect((await consent('https://attacker.example')).status).toBe(400);

		const allowed = await consent(ISSUER);
		expect(allowed.status).toBe(302);
		const callback = new URL(allowed.headers.get('location') ?? '');
		expect(`${callback.origin}${callback.pathname}`).toBe(REDIRECT_URI);
		expect(callback.searchParams.get('state')).toBe('consent-state');
		expect(callback.searchParams.get('code')).toBeTruthy();
	});
});
