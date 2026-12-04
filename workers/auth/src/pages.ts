import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';

type Html = HtmlEscapedString | Promise<HtmlEscapedString>;

/** Serialises a value for an inline `<script>` without closing the element. */
function inlineJson(value: unknown): HtmlEscapedString | Promise<HtmlEscapedString> {
	return raw(JSON.stringify(value ?? null).replaceAll('<', '\\u003c'));
}

function layout(title: string, body: Html): Html {
	return html`<!doctype html>
		<html lang="en">
			<head>
				<meta charset="utf-8" />
				<meta
					name="viewport"
					content="width=device-width, initial-scale=1" />
				<title>${title}</title>
			</head>
			<body>
				<main>
					<h1>${title}</h1>
					${body}
					<p
						id="error"
						role="alert"></p>
				</main>
			</body>
		</html>`;
}

/**
 * Posts JSON to the auth API and follows the redirect the OAuth provider
 * returns. Sends no explicit `Accept` header, like Better Auth's own client,
 * so this page exercises better-auth#8081.
 */
const POST_AND_FOLLOW = `
async function postAndFollow(path, body, fallback) {
	const response = await fetch(path, {
		body: JSON.stringify(body),
		headers: { 'content-type': 'application/json' },
		method: 'POST',
	});
	const data = await response.json().catch(() => ({}));
	if (!response.ok) throw new Error(data.message ?? data.error_description ?? response.statusText);
	location.assign(data.url ?? fallback);
}
function showError(error) {
	document.getElementById('error').textContent = String(error?.message ?? error);
}`;

/**
 * Sign-in page: passkey sign-in, plus the test-only form when enabled.
 *
 * @returns The page.
 */
export function signInPage(options: {
	oauthQuery: string | undefined;
	testSignIn: boolean;
}): Html {
	const testForm = options.testSignIn
		? html`<form
				method="post"
				action="/api/auth/test/sign-in">
				<input
					type="hidden"
					name="oauth_query"
					value="${options.oauthQuery ?? ''}" />
				<button
					id="test-sign-in"
					type="submit">
					Test sign-in (local only)
				</button>
			</form>`
		: '';

	return layout(
		'Sign in',
		html`<button
				id="passkey-sign-in"
				type="button">
				Sign in with a passkey
			</button>
			${testForm}
			<script type="module">
				${raw(POST_AND_FOLLOW)};
				const oauthQuery = ${inlineJson(options.oauthQuery)};
				document
					.getElementById('passkey-sign-in')
					.addEventListener('click', async () => {
						try {
							const options = await fetch(
								'/api/auth/passkey/generate-authenticate-options',
							).then((r) => r.json());
							const credential = await navigator.credentials.get({
								publicKey:
									PublicKeyCredential.parseRequestOptionsFromJSON(
										options,
									),
							});
							await postAndFollow(
								'/api/auth/passkey/verify-authentication',
								{
									response: credential.toJSON(),
									...(oauthQuery ? { oauth_query: oauthQuery } : {}),
								},
								'/account',
							);
						} catch (error) {
							showError(error);
						}
					});
			</script>`,
	);
}

/**
 * Consent page for clients that do not skip consent. A plain form, so it works
 * without JavaScript; `POST /consent` forwards the decision to Better Auth.
 *
 * @returns The page.
 */
export function consentPage(options: {
	clientId: string | null;
	oauthQuery: string | undefined;
	scope: string | null;
}): Html {
	return layout(
		'Allow access?',
		html`<p>
				<code>${options.clientId ?? 'Unknown client'}</code> asks for
				<code>${options.scope ?? ''}</code>.
			</p>
			<form
				method="post"
				action="/consent">
				<input
					type="hidden"
					name="oauth_query"
					value="${options.oauthQuery ?? ''}" />
				<button
					id="allow"
					type="submit"
					name="accept"
					value="true">
					Allow
				</button>
				<button
					id="deny"
					type="submit"
					name="accept"
					value="false">
					Deny
				</button>
			</form>`,
	);
}

/**
 * Account page: add a passkey and sign out.
 *
 * @returns The page.
 */
export function accountPage(options: { email: string; passkeys: number }): Html {
	return layout(
		'Account',
		html`<p>Signed in as <strong>${options.email}</strong>.</p>
			<p id="passkey-count">Passkeys: ${options.passkeys}</p>
			<button
				id="add-passkey"
				type="button">
				Add a passkey
			</button>
			<button
				id="sign-out"
				type="button">
				Sign out
			</button>
			<script type="module">
				${raw(POST_AND_FOLLOW)};
				document
					.getElementById('add-passkey')
					.addEventListener('click', async () => {
						try {
							const options = await fetch(
								'/api/auth/passkey/generate-register-options',
							).then((r) => r.json());
							const credential = await navigator.credentials.create({
								publicKey:
									PublicKeyCredential.parseCreationOptionsFromJSON(
										options,
									),
							});
							await postAndFollow(
								'/api/auth/passkey/verify-registration',
								{ response: credential.toJSON() },
								'/account',
							);
						} catch (error) {
							showError(error);
						}
					});
				document
					.getElementById('sign-out')
					.addEventListener('click', () =>
						postAndFollow('/api/auth/sign-out', {}, '/sign-in').catch(
							showError,
						),
					);
			</script>`,
	);
}
