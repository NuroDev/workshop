import type { MiddlewareHandler } from 'hono';
import type { Context } from '~/types';

interface AccessJwtPayload {
	aud?: Array<string> | string;
	email?: string;
	exp?: number;
	iat?: number;
	iss?: string;
	nbf?: number;
}

interface AccessJwk {
	alg: string;
	e: string;
	kid: string;
	kty: string;
	n: string;
	use: string;
}

interface AccessCerts {
	keys: Array<AccessJwk>;
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
	const normalised = value.replace(/-/g, '+').replace(/_/g, '/');
	const padding =
		normalised.length % 4 === 0 ? '' : '='.repeat(4 - (normalised.length % 4));
	const binary = atob(normalised + padding);
	const buffer = new ArrayBuffer(binary.length);
	const bytes = new Uint8Array(buffer);
	for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

function decodeJson<T>(segment: string): T {
	return JSON.parse(new TextDecoder().decode(base64UrlDecode(segment))) as T;
}

const certsCache = new Map<string, { expiresAt: number; keys: Array<AccessJwk> }>();
const CERTS_TTL_MS = 60 * 60 * 1000;

async function fetchCerts(teamDomain: string): Promise<Array<AccessJwk>> {
	const cached = certsCache.get(teamDomain);
	if (cached && cached.expiresAt > Date.now()) return cached.keys;

	const url = `https://${teamDomain}/cdn-cgi/access/certs`;
	const response = await fetch(url);
	if (!response.ok) throw new Error(`Access certs fetch failed: ${response.status}`);

	const certs = (await response.json()) as AccessCerts;
	certsCache.set(teamDomain, {
		expiresAt: Date.now() + CERTS_TTL_MS,
		keys: certs.keys,
	});
	return certs.keys;
}

async function verifyRs256(
	jwt: string,
	keys: Array<AccessJwk>,
): Promise<AccessJwtPayload | null> {
	const parts = jwt.split('.');
	if (parts.length !== 3) return null;
	const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string];

	const header = decodeJson<{ alg: string; kid: string }>(rawHeader);
	const jwk = keys.find((k) => k.kid === header.kid);
	if (!jwk) return null;

	const key = await crypto.subtle.importKey(
		'jwk',
		jwk as JsonWebKey,
		{ hash: 'SHA-256', name: 'RSASSA-PKCS1-v1_5' },
		false,
		['verify'],
	);

	const signature = base64UrlDecode(rawSignature);
	const data = new TextEncoder().encode(`${rawHeader}.${rawPayload}`);

	const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, data);
	if (!ok) return null;

	return decodeJson<AccessJwtPayload>(rawPayload);
}

/**
 * Verifies the Cloudflare Access JWT injected as `Cf-Access-Jwt-Assertion`.
 *
 * In local dev (or when `CF_ACCESS_TEAM_DOMAIN` is empty) the middleware is a no-op
 * so `wrangler dev` works without setting up Access.
 */
export const accessAuth: () => MiddlewareHandler<Context> = () => async (c, next) => {
	const teamDomain = c.env.CF_ACCESS_TEAM_DOMAIN;
	const expectedAud = c.env.CF_ACCESS_AUD;

	if (!teamDomain || !expectedAud) return next();

	const token =
		c.req.header('cf-access-jwt-assertion') ??
		c.req.header('Cf-Access-Jwt-Assertion');
	if (!token)
		return c.json(
			{ data: null, error: { message: 'Missing Cloudflare Access token' } },
			401,
		);

	try {
		const keys = await fetchCerts(teamDomain);
		const payload = await verifyRs256(token, keys);
		if (!payload)
			return c.json(
				{ data: null, error: { message: 'Invalid Access token' } },
				401,
			);

		const now = Math.floor(Date.now() / 1000);
		if (payload.exp && payload.exp < now)
			return c.json(
				{ data: null, error: { message: 'Access token expired' } },
				401,
			);

		const auds = Array.isArray(payload.aud)
			? payload.aud
			: payload.aud
				? [payload.aud]
				: [];
		if (!auds.includes(expectedAud))
			return c.json({ data: null, error: { message: 'Audience mismatch' } }, 401);

		if (payload.email) c.set('accessEmail', payload.email);
	} catch {
		return c.json(
			{ data: null, error: { message: 'Access verification failed' } },
			401,
		);
	}

	await next();
};
