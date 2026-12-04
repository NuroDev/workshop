/**
 * Registers the conformance clients with the local Worker and prints the
 * suite's plan configuration. Requires `vp dev` with AUTH_TEST_SIGN_IN=true.
 */
const DEV_SERVER = process.env.AUTH_DEV_SERVER ?? 'http://localhost:5173';
const ISSUER = 'https://auth.localhost';
const ALIAS = 'workshop-auth';
const SUITE = 'https://localhost.emobix.co.uk:8443';

interface Client {
	client_id: string;
	client_secret: string;
}

type AuthMethod = 'client_secret_basic' | 'client_secret_post';

/** Registers a confidential client. The Basic OP profile sends no PKCE. */
async function register(name: string, method: AuthMethod): Promise<Client> {
	const response = await fetch(`${DEV_SERVER}/test/clients`, {
		body: JSON.stringify({
			client_name: name,
			redirect_uris: [`${SUITE}/test/a/${ALIAS}/callback`],
			require_pkce: false,
			skip_consent: true,
			token_endpoint_auth_method: method,
		}),
		headers: { 'content-type': 'application/json' },
		method: 'POST',
	});
	if (!response.ok) throw new Error(`POST /test/clients: ${response.status}`);

	const { client_id, client_secret } = (await response.json()) as Client;
	return { client_id, client_secret };
}

/** A scripted-browser task that snapshots an error page for review. */
function errorPage(text: string): object {
	return {
		browser: [
			{
				match: `${ISSUER}/api/auth/oauth2/authorize*`,
				tasks: [
					{
						commands: [
							[
								'wait',
								'xpath',
								'//*',
								10,
								text,
								'update-image-placeholder',
							],
						],
						match: `${ISSUER}/api/auth/error*`,
						task: 'Expect error page',
					},
				],
			},
		],
	};
}

/** The authorize flow: test sign-in, consent when `prompt=consent` asks, callback. */
function authorizeFlow(loginCommands: Array<Array<string | number>>): object {
	return {
		match: `${ISSUER}/api/auth/oauth2/authorize*`,
		tasks: [
			{
				commands: loginCommands,
				match: `${ISSUER}/sign-in*`,
				optional: true,
				task: 'Login',
			},
			{
				commands: [['click', 'id', 'allow']],
				match: `${ISSUER}/consent*`,
				optional: true,
				task: 'Consent',
			},
			{
				commands: [['wait', 'id', 'submission_complete', 10]],
				match: '*/test/*/callback*',
				task: 'Verify Complete',
			},
		],
	};
}

const SIGN_IN = ['click', 'id', 'test-sign-in'];
/** prompt=login and max_age=1 snapshot the second login page for review. */
const secondLogin = {
	browser: [
		authorizeFlow([
			[
				'wait',
				'id',
				'test-sign-in',
				10,
				'Test sign-in',
				'update-image-placeholder-optional',
			],
			SIGN_IN,
		]),
	],
};

const [client, client2, clientSecretPost] = await Promise.all([
	register('conformance-1', 'client_secret_basic'),
	register('conformance-2', 'client_secret_basic'),
	register('conformance-post', 'client_secret_post'),
]);

const config = {
	alias: ALIAS,
	browser: [authorizeFlow([SIGN_IN])],
	client,
	client2,
	client_secret_post: clientSecretPost,
	description: 'workshop workers/auth on vp dev',
	override: {
		'oidcc-ensure-registered-redirect-uri': errorPage('invalid'),
		'oidcc-ensure-request-object-with-redirect-uri': errorPage('not supported'),
		'oidcc-max-age-1': secondLogin,
		'oidcc-prompt-login': secondLogin,
	},
	server: { discoveryUrl: `${ISSUER}/.well-known/openid-configuration` },
};

process.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
