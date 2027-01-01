import { bytesOf } from '#/tests/helpers/bytes.ts';
import { getUnixTime } from '#/tests/helpers/entries.ts';

const ALGORITHM = {
	hash: 'SHA-256',
	modulusLength: 2_048,
	name: 'RSASSA-PKCS1-v1_5',
	publicExponent: Uint8Array.of(1, 0, 1),
} as const satisfies SubtleCryptoGenerateKeyAlgorithm;

export const KEY_ID = 'test-key';

export interface TokenOptions {
	claims?: object;
	header?: object;
	key?: CryptoKey;
}

/**
 * Generates a pair of keys, with the public one as GitHub publishes it.
 */
export async function generateKeys(
	algorithm: Partial<SubtleCryptoGenerateKeyAlgorithm> = {},
): Promise<{ jwk: JsonWebKey & { kid: string }; privateKey: CryptoKey }> {
	const pair = await crypto.subtle.generateKey(
		{
			...ALGORITHM,
			...algorithm,
		},
		true,
		['sign', 'verify'],
	);
	if (!('privateKey' in pair)) throw new Error('Expected a pair of keys');

	const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
	if (!('kty' in jwk)) throw new Error('Expected a JSON Web Key');

	return {
		jwk: {
			alg: 'RS256',
			e: jwk.e,
			kid: KEY_ID,
			kty: jwk.kty,
			n: jwk.n,
			use: 'sig',
		},
		privateKey: pair.privateKey,
	};
}

export const { jwk: PUBLIC_KEY, privateKey: PRIVATE_KEY } = await generateKeys();

/**
 * Encodes one segment of a token.
 */
export function encodeSegment(value: object): string {
	return bytesOf(JSON.stringify(value)).toBase64({
		alphabet: 'base64url',
		omitPadding: true,
	});
}

/**
 * Signs a token like the one GitHub gives to a push to `main` of this repository.
 */
export async function signToken({
	claims = {},
	header = {},
	key = PRIVATE_KEY,
}: TokenOptions = {}): Promise<string> {
	const now = getUnixTime();
	const signed = [
		encodeSegment({
			alg: 'RS256',
			kid: KEY_ID,
			typ: 'JWT',
			...header,
		}),
		encodeSegment({
			aud: 'https://vp-remote-cache.nuro.workers.dev/projects/workshop',
			base_ref: '',
			event_name: 'push',
			exp: now + 300,
			head_ref: '',
			iat: now,
			iss: 'https://token.actions.githubusercontent.com',
			nbf: now - 600,
			ref: 'refs/heads/main',
			ref_type: 'branch',
			repository: 'NuroDev/workshop',
			repository_id: '1195151822',
			repository_owner_id: '4991309',
			repository_visibility: 'private',
			run_attempt: '1',
			run_id: '42',
			sha: 'a'.repeat(40),
			workflow_ref: 'NuroDev/workshop/.github/workflows/ci.yml@refs/heads/main',
			...claims,
		}),
	].join('.');

	const signature = await crypto.subtle.sign(ALGORITHM.name, key, bytesOf(signed));
	const encoded = new Uint8Array(signature).toBase64({
		alphabet: 'base64url',
		omitPadding: true,
	});
	return `${signed}.${encoded}`;
}
