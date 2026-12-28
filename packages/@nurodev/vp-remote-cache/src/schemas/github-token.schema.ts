import * as z from 'zod';

export const GITHUB_ISSUER = 'https://token.actions.githubusercontent.com';

const KeyIdSchema = z.string().min(1).max(256);

const GithubKeySchema = z.object({
	alg: z.literal('RS256').optional(),
	e: z.string(),
	kid: KeyIdSchema,
	kty: z.literal('RSA'),
	// 342 characters hold 2048 bits, the smallest modulus that RS256 allows.
	n: z.string().min(342),
	use: z.literal('sig').optional(),
});

export type GithubKey = z.infer<typeof GithubKeySchema>;

export const GithubKeySetSchema = z.object({
	keys: z.array(GithubKeySchema.nullable().catch(null)),
});

const ForbiddenSchema = z.never().optional();

export const TokenHeaderSchema = z.object({
	alg: z.literal('RS256'),
	crit: ForbiddenSchema,
	jku: ForbiddenSchema,
	jwk: ForbiddenSchema,
	kid: KeyIdSchema,
	x5u: ForbiddenSchema,
});

const PolicyClaimSchema = z.string().optional().catch(undefined);

const LogClaimSchema = z.string().min(1).max(512).optional().catch(undefined);

/**
 * The claims of a token. GitHub documents them at
 * https://docs.github.com/en/actions/reference/security/oidc.
 */
export const TokenClaimsSchema = z.object({
	aud: PolicyClaimSchema,
	base_ref: PolicyClaimSchema,
	event_name: PolicyClaimSchema,
	exp: z.int(),
	head_ref: LogClaimSchema,
	iat: z.int(),
	iss: z.literal(GITHUB_ISSUER),
	nbf: z.int(),
	ref: PolicyClaimSchema,
	ref_type: PolicyClaimSchema,
	repository_id: PolicyClaimSchema,
	repository_owner_id: PolicyClaimSchema,
	run_attempt: LogClaimSchema,
	run_id: LogClaimSchema,
	sha: LogClaimSchema,
	workflow_ref: LogClaimSchema,
});

export type TokenClaims = z.infer<typeof TokenClaimsSchema>;
