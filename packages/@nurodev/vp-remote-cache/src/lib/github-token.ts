import { safeJsonParse } from '@nurodev/workers-utils/json';
import { Result } from 'better-result';
import type * as z from 'zod';

import { attempt, CacheError, fail } from '#/lib/errors.ts';
import type { GithubKeys } from '#/lib/github-keys.ts';
import { TokenClaimsSchema, TokenHeaderSchema } from '#/schemas/github-token.schema.ts';
import type { GithubKey, TokenClaims } from '#/schemas/github-token.schema.ts';

const ALGORITHM = {
	hash: 'SHA-256',
	name: 'RSASSA-PKCS1-v1_5',
} as const satisfies SubtleCryptoImportKeyAlgorithm;

const CLOCK_TOLERANCE_SECONDS = 30;
const MAX_AUTHORIZATION_LENGTH = 16 * 1_024;
const MAX_LIFETIME_SECONDS = 15 * 60;
const SCHEME = 'bearer ';

/**
 * Verifies the token that GitHub signed for a workflow run, and returns its claims. A
 * token that it cannot verify fails with `invalid_token`.
 *
 * It proves only who sent the request. `authorizeWrite` decides what the claims permit.
 */
export async function verifyGithubToken(
	authorization: string | null,
	keys: GithubKeys,
): Promise<Result<TokenClaims, CacheError>> {
	return Result.gen(async function* () {
		const [header, payload, signature] = yield* splitToken(authorization ?? '');
		const { kid } = yield* parseSegment(header, TokenHeaderSchema);
		const key = yield* Result.await(keys.find(kid));
		yield* Result.await(
			verifySignature(key, {
				data: `${header}.${payload}`,
				signature,
			}),
		);

		const claims = yield* parseSegment(payload, TokenClaimsSchema);
		return isCurrent(claims) ? Result.ok(claims) : fail('invalid_token');
	});
}

function splitToken(
	authorization: string,
): Result<[header: string, payload: string, signature: string], CacheError> {
	const scheme = authorization.slice(0, SCHEME.length).toLowerCase();
	if (authorization.length > MAX_AUTHORIZATION_LENGTH || scheme !== SCHEME) {
		return fail('invalid_token');
	}

	const match = /^([\w-]+)\.([\w-]+)\.([\w-]+)$/u.exec(
		authorization.slice(SCHEME.length),
	);
	if (!match) return fail('invalid_token');

	const [, header = '', payload = '', signature = ''] = match;
	return Result.ok([header, payload, signature]);
}

function parseSegment<Value>(
	segment: string,
	schema: z.ZodType<Value>,
): Result<Value, CacheError> {
	return Result.try(() => new TextDecoder().decode(decodeBase64Url(segment)))
		.andThen((text) => safeJsonParse(text, schema))
		.mapError(
			(cause) =>
				new CacheError({
					cause,
					code: 'invalid_token',
				}),
		);
}

async function verifySignature(
	{ e, kty, n }: GithubKey,
	{ data, signature }: { data: string; signature: string },
): Promise<Result<void, CacheError>> {
	return Result.gen(async function* () {
		const key = yield* Result.await(
			attempt(
				async () =>
					crypto.subtle.importKey(
						'jwk',
						{
							e,
							kty,
							n,
						},
						ALGORITHM,
						false,
						['verify'],
					),
				'invalid_token',
			),
		);
		const isValid = yield* Result.await(
			attempt(
				async () =>
					crypto.subtle.verify(
						ALGORITHM,
						key,
						decodeBase64Url(signature),
						new TextEncoder().encode(data),
					),
				'invalid_token',
			),
		);
		return isValid ? Result.ok() : fail('invalid_token');
	});
}

function isCurrent({ exp, iat, nbf }: TokenClaims): boolean {
	const now = Date.now() / 1_000;
	return (
		exp > now &&
		nbf <= now + CLOCK_TOLERANCE_SECONDS &&
		iat <= now + CLOCK_TOLERANCE_SECONDS &&
		iat >= now - MAX_LIFETIME_SECONDS - CLOCK_TOLERANCE_SECONDS &&
		nbf <= exp &&
		iat < exp &&
		exp - iat <= MAX_LIFETIME_SECONDS
	);
}

function decodeBase64Url(text: string): Uint8Array<ArrayBuffer> {
	return Uint8Array.fromBase64(text, {
		alphabet: 'base64url',
	});
}
