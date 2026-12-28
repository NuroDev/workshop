import { HttpResponse } from 'msw/http';
import { beforeEach, describe, it } from 'vite-plus/test';

import { GithubKeys } from '#/lib/github-keys.ts';
import { authorizeWrite } from '#/lib/write-policy.ts';
import type { Scope } from '#/schemas/database.schema.ts';
import { getUnixTime } from '#/tests/helpers/entries.ts';
import {
	encodeSegment,
	generateKeys,
	PUBLIC_KEY,
	signToken,
} from '#/tests/helpers/github-token.ts';
import type { TokenOptions } from '#/tests/helpers/github-token.ts';
import { getCode } from '#/tests/helpers/result.ts';
import { mockGithubKeys } from '#/tests/mocks/github.mock.ts';

const SCOPE = {
	branch: 'refs/heads/main',
	endpoint: 'https://vp-remote-cache.nuro.workers.dev/projects/workshop',
	policy_version: 1,
	pull_requests: false,
	repository_id: '1195151822',
	repository_owner_id: '4991309',
	scope_id: 'workshop',
	writes_enabled: true,
} as const satisfies Scope;

const PULL_REQUEST_CLAIMS = {
	base_ref: 'main',
	event_name: 'pull_request',
	head_ref: 'feature',
	ref: 'refs/pull/12/merge',
} as const satisfies TokenOptions['claims'];

async function authorize(
	authorization: string | null,
	scope: Scope = SCOPE,
): ReturnType<typeof authorizeWrite> {
	const request = new Request(`${SCOPE.endpoint}/store`, {
		headers:
			authorization === null
				? {}
				: {
						Authorization: authorization,
					},
		method: 'POST',
	});
	return authorizeWrite(request, scope, new GithubKeys());
}

async function authorizeToken(
	options: TokenOptions = {},
	scope?: Scope,
): ReturnType<typeof authorizeWrite> {
	const token = await signToken(options);
	return authorize(`Bearer ${token}`, scope);
}

beforeEach(() => {
	mockGithubKeys();
});

describe('`authorizeWrite`', () => {
	it('accepts a push to the branch, from a private repository', async ({ expect }) => {
		const authorized = await authorizeToken();
		expect(authorized.unwrapOr(null)).toEqual({
			event_name: 'push',
			exp: expect.any(Number),
			head_ref: undefined,
			repository_id: '1195151822',
			run_attempt: '1',
			run_id: '42',
			sha: 'a'.repeat(40),
			workflow_ref: 'NuroDev/workshop/.github/workflows/ci.yml@refs/heads/main',
		});
	});

	it('accepts the scheme in any case', async ({ expect }) => {
		const token = await signToken();
		const authorized = await authorize(`bEARER ${token}`);
		expect(getCode(authorized)).toBeNull();
	});

	it('refuses another scheme', async ({ expect }) => {
		const token = await signToken();
		const authorized = await authorize(`Digest ${token}`);
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('leaves claims that are too long or of another type out of the identity', async ({
		expect,
	}) => {
		const authorized = await authorizeToken({
			claims: {
				run_id: 42,
				sha: 'a'.repeat(513),
				workflow_ref: 'a'.repeat(512),
			},
		});
		expect(authorized.unwrapOr(null)).toMatchObject({
			run_id: undefined,
			sha: undefined,
			workflow_ref: 'a'.repeat(512),
		});
	});

	it.for([
		{
			claims: {
				aud: 'https://vp-remote-cache.nuro.workers.dev/projects/other',
			},
			name: 'another audience',
		},
		{
			claims: {
				aud: [SCOPE.endpoint],
			},
			name: 'a list of audiences',
		},
		{
			claims: {
				aud: undefined,
			},
			name: 'no audience',
		},
		{
			claims: {
				repository_id: '1',
			},
			name: 'another repository',
		},
		{
			claims: {
				repository_id: 1_195_151_822,
			},
			name: 'a repository ID that is a number',
		},
		{
			claims: {
				repository_id: undefined,
			},
			name: 'no repository ID',
		},
		{
			claims: {
				repository_owner_id: '1',
			},
			name: 'another owner',
		},
		{
			claims: {
				repository_owner_id: undefined,
			},
			name: 'no owner ID',
		},
		{
			claims: {
				ref: 'refs/heads/feature',
			},
			name: 'another branch',
		},
		{
			claims: {
				ref: 'main',
			},
			name: 'the short name of the branch',
		},
		{
			claims: {
				ref: undefined,
			},
			name: 'no branch',
		},
		{
			claims: {
				ref_type: 'tag',
			},
			name: 'a tag',
		},
		{
			claims: {
				ref_type: undefined,
			},
			name: 'no type of ref',
		},
		{
			claims: {
				event_name: 'workflow_dispatch',
			},
			name: 'another event on the branch',
		},
		{
			claims: {
				event_name: 'pull_request_target',
			},
			name: 'a pull request event that runs on the branch',
		},
		{
			claims: {
				event_name: undefined,
			},
			name: 'no event',
		},
		{
			claims: PULL_REQUEST_CLAIMS,
			name: 'a pull request, without the opt-in',
		},
	])('refuses $name', async ({ claims }, { expect }) => {
		const authorized = await authorizeToken({
			claims,
		});
		expect(getCode(authorized)).toBe('write_policy');
	});

	it('refuses a valid token while writes are turned off', async ({ expect }) => {
		const authorized = await authorizeToken(
			{},
			{
				...SCOPE,
				writes_enabled: false,
			},
		);
		expect(getCode(authorized)).toBe('write_policy');
	});

	it('accepts a pull request to the branch, with the opt-in', async ({ expect }) => {
		const authorized = await authorizeToken(
			{
				claims: PULL_REQUEST_CLAIMS,
			},
			{
				...SCOPE,
				pull_requests: true,
			},
		);
		expect(authorized.unwrapOr(null)).toMatchObject({
			event_name: 'pull_request',
			head_ref: 'feature',
		});
	});

	it('never takes a missing target branch for the name of one', async ({ expect }) => {
		const authorized = await authorizeToken(
			{
				claims: {
					...PULL_REQUEST_CLAIMS,
					base_ref: undefined,
				},
			},
			{
				...SCOPE,
				branch: 'refs/heads/undefined',
				pull_requests: true,
			},
		);
		expect(getCode(authorized)).toBe('write_policy');
	});

	it.for([
		{
			claims: {
				base_ref: 'release',
			},
			name: 'another target branch',
		},
		{
			claims: {
				base_ref: undefined,
			},
			name: 'no target branch',
		},
		{
			claims: {
				ref: 'refs/heads/main',
			},
			name: 'the branch as its ref, as when a pull request closes',
		},
		{
			claims: {
				ref: 'refs/pull/0/merge',
			},
			name: 'number 0',
		},
		{
			claims: {
				ref: 'refs/pull/12/merge/x',
			},
			name: 'a longer ref',
		},
		{
			claims: {
				ref: undefined,
			},
			name: 'no ref',
		},
		{
			claims: {
				event_name: 'pull_request_target',
			},
			name: 'the event `pull_request_target`',
		},
		{
			claims: {
				repository_id: '1',
			},
			name: 'another repository',
		},
	])('refuses a pull request with $name', async ({ claims }, { expect }) => {
		const authorized = await authorizeToken(
			{
				claims: {
					...PULL_REQUEST_CLAIMS,
					...claims,
				},
			},
			{
				...SCOPE,
				pull_requests: true,
			},
		);
		expect(getCode(authorized)).toBe('write_policy');
	});

	it.for([
		{
			change: {
				exp: -1,
				iat: -300,
			},
			name: 'has expired',
		},
		{
			change: {
				iat: -931,
			},
			name: 'was issued more than 15 minutes ago',
		},
		{
			change: {
				exp: 400,
				iat: 60,
			},
			name: 'was issued in the future',
		},
		{
			change: {
				nbf: 60,
			},
			name: 'is not valid yet',
		},
		{
			change: {
				exp: 901,
				iat: 0,
			},
			name: 'lives longer than 15 minutes',
		},
		{
			change: {
				exp: 10,
				iat: 10,
			},
			name: 'expires when it is issued',
		},
		{
			change: {
				exp: 10,
				nbf: 20,
			},
			name: 'expires before it is valid',
		},
	])('refuses a token that $name', async ({ change }, { expect }) => {
		const now = getUnixTime();
		const claims = Object.fromEntries(
			Object.entries(change).map(([name, offset]) => [name, now + offset]),
		);

		const authorized = await authorizeToken({
			claims,
		});
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it.for([
		{
			change: {
				iat: 20,
				nbf: 20,
			},
			name: 'a clock that is 20 seconds ahead',
		},
		{
			change: {
				exp: 5,
				iat: -890,
			},
			name: 'a token at the end of its 15 minutes',
		},
	])('accepts $name', async ({ change }, { expect }) => {
		const now = getUnixTime();
		const claims = Object.fromEntries(
			Object.entries(change).map(([name, offset]) => [name, now + offset]),
		);

		const authorized = await authorizeToken({
			claims,
		});
		expect(getCode(authorized)).toBeNull();
	});

	it.for([
		{
			claims: {
				exp: undefined,
			},
			name: 'no `exp`',
		},
		{
			claims: {
				iat: undefined,
			},
			name: 'no `iat`',
		},
		{
			claims: {
				nbf: undefined,
			},
			name: 'no `nbf`',
		},
		{
			claims: {
				exp: '9999999999',
			},
			name: 'an `exp` that is text',
		},
		{
			claims: {
				nbf: 0.5,
			},
			name: 'an `nbf` that is not a whole number',
		},
		{
			claims: {
				iss: 'https://token.actions.githubusercontent.com/',
			},
			name: 'another issuer',
		},
		{
			claims: {
				iss: undefined,
			},
			name: 'no issuer',
		},
	])('refuses a token with $name', async ({ claims }, { expect }) => {
		const authorized = await authorizeToken({
			claims,
		});
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it.for([
		{
			header: {
				alg: 'none',
			},
			name: 'the algorithm `none`',
		},
		{
			header: {
				alg: 'HS256',
			},
			name: 'a symmetric algorithm',
		},
		{
			header: {
				alg: 'RS512',
			},
			name: 'another RSA algorithm',
		},
		{
			header: {
				alg: undefined,
			},
			name: 'no algorithm',
		},
		{
			header: {
				kid: undefined,
			},
			name: 'no key ID',
		},
		{
			header: {
				kid: '',
			},
			name: 'an empty key ID',
		},
		{
			header: {
				kid: 1,
			},
			name: 'a key ID that is a number',
		},
		{
			header: {
				kid: 'k'.repeat(257),
			},
			name: 'a key ID over 256 characters',
		},
		{
			header: {
				jku: 'https://attacker.example.com/jwks',
			},
			name: 'a `jku`',
		},
		{
			header: {
				x5u: 'https://attacker.example.com/cert',
			},
			name: 'an `x5u`',
		},
		{
			header: {
				jwk: PUBLIC_KEY,
			},
			name: 'a `jwk`',
		},
		{
			header: {
				crit: ['b64'],
			},
			name: 'a `crit`',
		},
	])(
		'refuses a header with $name, before it asks GitHub for its keys',
		async ({ header }, { expect }) => {
			const github = mockGithubKeys();

			const authorized = await authorizeToken({
				header,
			});
			expect(getCode(authorized)).toBe('invalid_token');
			expect(github.requests).toBe(0);
		},
	);

	it('refuses a key ID that GitHub does not know', async ({ expect }) => {
		const authorized = await authorizeToken({
			header: {
				kid: 'unknown',
			},
		});
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('refuses a token that another key signed', async ({ expect }) => {
		const { privateKey } = await generateKeys();

		const authorized = await authorizeToken({
			key: privateKey,
		});
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('refuses a token whose claims changed after it was signed', async ({ expect }) => {
		const token = await signToken({
			claims: {
				repository_id: '1',
			},
		});
		const other = await signToken();
		const [header, , signature] = token.split('.');
		const [, payload] = other.split('.');

		const authorized = await authorize(`Bearer ${header}.${payload}.${signature}`);
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('refuses a token whose header changed after it was signed', async ({ expect }) => {
		const token = await signToken();
		const rest = token.slice(token.indexOf('.'));
		const header = encodeSegment({
			alg: 'RS256',
			kid: PUBLIC_KEY.kid,
		});

		const authorized = await authorize(`Bearer ${header}${rest}`);
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it.for([
		{
			authorization: null,
			name: 'no header',
		},
		{
			authorization: '',
			name: 'an empty header',
		},
		{
			authorization: 'Bearer a.b',
			name: 'two segments',
		},
		{
			authorization: 'Bearer a.b.c.d',
			name: 'four segments',
		},
		{
			authorization: 'Bearer e30.e30.',
			name: 'an empty signature',
		},
		{
			authorization: 'Bearer e30=.e30.e30',
			name: 'padding',
		},
		{
			authorization: 'Bearer a.e30.e30',
			name: 'a header that is not Base64url',
		},
		{
			authorization: 'Bearer eee.e30.e30',
			name: 'a header that is not JSON',
		},
		{
			authorization: 'Bearer W10.e30.e30',
			name: 'a header that is not an object',
		},
	])('refuses a request with $name', async ({ authorization }, { expect }) => {
		const authorized = await authorize(authorization);
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('refuses a signature that is not Base64url', async ({ expect }) => {
		const token = await signToken();
		const unsigned = token.slice(0, token.lastIndexOf('.'));

		const authorized = await authorize(`Bearer ${unsigned}.a`);
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('refuses a payload that is signed but is not JSON', async ({ expect }) => {
		const { jwk, privateKey } = await generateKeys();
		mockGithubKeys(() =>
			HttpResponse.json({
				keys: [jwk],
			}),
		);
		const signed = `${encodeSegment({
			alg: 'RS256',
			kid: jwk.kid,
		})}.eee`;
		const signature = await crypto.subtle.sign(
			'RSASSA-PKCS1-v1_5',
			privateKey,
			new TextEncoder().encode(signed),
		);

		const authorized = await authorize(
			`Bearer ${signed}.${new Uint8Array(signature).toBase64({
				alphabet: 'base64url',
				omitPadding: true,
			})}`,
		);
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('refuses a valid token in a header over 16 KiB', async ({ expect }) => {
		const authorized = await authorizeToken({
			claims: {
				padding: 'x'.repeat(16 * 1_024),
			},
		});
		expect(getCode(authorized)).toBe('invalid_token');
	});

	it('is unavailable when the keys of GitHub cannot be read', async ({ expect }) => {
		mockGithubKeys(() => HttpResponse.error());

		const authorized = await authorizeToken();
		expect(getCode(authorized)).toBe('unavailable');
	});
});
