import {
	oauthProviderAuthServerMetadata,
	oauthProviderOpenIdConfigMetadata,
} from '@better-auth/oauth-provider';
import { Hono } from 'hono';

import { type Auth, createAuth } from '#/lib/auth.ts';
import { signedOAuthQuery } from '#/lib/oauth-query.ts';
import { isTestSignInEnabled } from '#/lib/test-sign-in.ts';
import { accountPage, consentPage, signInPage } from '#/pages.ts';

const authByEnv = new WeakMap<Env, Auth>();

/** One Better Auth instance per isolate's `env`, built on first use. */
function getAuth(env: Env): Auth {
	const cached = authByEnv.get(env);
	if (cached) return cached;

	const auth = createAuth(env);
	authByEnv.set(env, auth);
	return auth;
}

/** The Worker's routes. */
export const app = new Hono<{ Bindings: Env }>()
	.get('/.well-known/openid-configuration', (c) =>
		oauthProviderOpenIdConfigMetadata(getAuth(c.env))(c.req.raw),
	)
	.get('/.well-known/oauth-authorization-server', (c) =>
		oauthProviderAuthServerMetadata(getAuth(c.env))(c.req.raw),
	)
	.on(['GET', 'POST'], '/api/auth/*', (c) => getAuth(c.env).handler(c.req.raw))
	.get('/sign-in', (c) =>
		c.html(
			signInPage({
				oauthQuery: signedOAuthQuery(new URL(c.req.url).search),
				testSignIn: isTestSignInEnabled(c.env),
			}),
		),
	)
	.get('/consent', (c) =>
		c.html(
			consentPage({
				clientId: c.req.query('client_id') ?? null,
				oauthQuery: signedOAuthQuery(new URL(c.req.url).search),
				scope: c.req.query('scope') ?? null,
			}),
		),
	)
	.post('/consent', async (c) => {
		const form = await c.req.formData();
		const { origin } = new URL(c.env.BETTER_AUTH_URL);
		const response = await getAuth(c.env).handler(
			new Request(`${origin}/api/auth/oauth2/consent`, {
				body: JSON.stringify({
					accept: form.get('accept') === 'true',
					oauth_query: form.get('oauth_query'),
				}),
				headers: {
					accept: 'application/json',
					'content-type': 'application/json',
					cookie: c.req.header('cookie') ?? '',
					// Forward the browser's Origin so Better Auth's CSRF check still applies.
					origin: c.req.header('origin') ?? '',
				},
				method: 'POST',
			}),
		);
		const { url } = await response.json<{ url?: string }>();
		if (!response.ok || !url) return c.text('Consent failed', 400);

		return c.redirect(url);
	})
	.get('/account', async (c) => {
		const auth = getAuth(c.env);
		const session = await auth.api.getSession({ headers: c.req.raw.headers });
		if (!session) return c.redirect('/sign-in');

		const passkeys = await auth.api.listPasskeys({ headers: c.req.raw.headers });
		return c.html(
			accountPage({ email: session.user.email, passkeys: passkeys.length }),
		);
	})
	.get('/', (c) => c.redirect('/account'))
	// Test-only: registers an OAuth client owned by the test user, so the
	// conformance run can be set up without an admin UI.
	.post('/test/clients', async (c) => {
		if (!isTestSignInEnabled(c.env)) return c.notFound();

		const auth = getAuth(c.env);
		const { origin } = new URL(c.env.BETTER_AUTH_URL);
		const signIn = await auth.handler(
			new Request(`${origin}/api/auth/test/sign-in`, {
				body: '{}',
				headers: { 'content-type': 'application/json', origin },
				method: 'POST',
			}),
		);
		const cookie = signIn.headers
			.getSetCookie()
			.map((value) => value.split(';')[0])
			.join('; ');
		const client = await auth.api.adminCreateOAuthClient({
			body: await c.req.json(),
			headers: { cookie },
		});

		return c.json(client, 201);
	});

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
