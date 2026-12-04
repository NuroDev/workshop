/** Query parameter that lists the names covered by the signature. */
const SIGNED_NAMES_PARAM = 'ba_param';

/**
 * Extracts the signed authorization request that the OAuth provider appends
 * to the login and consent page URLs. Mirrors `buildSignedOAuthQuery` in
 * `@better-auth/oauth-provider/client`, so server-rendered pages can post it
 * back without shipping the client bundle.
 *
 * @returns The signed query string, or `undefined` outside an OAuth flow.
 */
export function signedOAuthQuery(search: string): string | undefined {
	const params = new URLSearchParams(search);
	const signedNames = new Set(params.getAll(SIGNED_NAMES_PARAM));
	if (!params.has('sig') || signedNames.size === 0) return undefined;

	const signed = new URLSearchParams();
	for (const [key, value] of params) {
		if (key === 'sig' || key === SIGNED_NAMES_PARAM || signedNames.has(key)) {
			signed.append(key, value);
		}
	}

	return signed.toString();
}
