import { Result } from 'better-result';

import { fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import type { GithubKeys } from '#/lib/github-keys.ts';
import { verifyGithubToken } from '#/lib/github-token.ts';
import type { Scope } from '#/schemas/database.schema.ts';
import type { TokenClaims } from '#/schemas/github-token.schema.ts';

export type WriteIdentity = Pick<
	TokenClaims,
	| 'event_name'
	| 'exp'
	| 'head_ref'
	| 'repository_id'
	| 'run_attempt'
	| 'run_id'
	| 'sha'
	| 'workflow_ref'
>;

/**
 * Decides whether a request may upload to a namespace. A token that cannot be verified
 * fails with `invalid_token`, and a valid token that the namespace does not permit fails
 * with `write_policy`.
 *
 * This check keeps entries that nobody trusts out of the builds that get deployed.
 */
export async function authorizeWrite(
	request: Request,
	scope: Scope,
	keys: GithubKeys,
): Promise<Result<WriteIdentity, CacheError>> {
	const verified = await verifyGithubToken(request.headers.get('Authorization'), keys);
	return verified.andThen((claims) => {
		const isPermitted =
			scope.writes_enabled &&
			claims.aud === scope.endpoint &&
			claims.repository_id === scope.repository_id &&
			claims.repository_owner_id === scope.repository_owner_id &&
			claims.ref_type === 'branch' &&
			(isPushToBranch(claims, scope) || isPullRequestToBranch(claims, scope));
		if (!isPermitted) return fail('write_policy');

		return Result.ok({
			event_name: claims.event_name,
			exp: claims.exp,
			head_ref: claims.head_ref,
			repository_id: claims.repository_id,
			run_attempt: claims.run_attempt,
			run_id: claims.run_id,
			sha: claims.sha,
			workflow_ref: claims.workflow_ref,
		});
	});
}

function isPushToBranch(claims: TokenClaims, scope: Scope): boolean {
	return claims.event_name === 'push' && claims.ref === scope.branch;
}

/**
 * GitHub signs `refs/pull/<number>/merge` as the `ref` of such a run, and the short name
 * of the target branch as its `base_ref`. The `closed` run of a merged pull request has
 * the target branch in `ref` instead, so it is refused.
 *
 * The run of a pull request from a fork has the IDs of this repository too. Only GitHub
 * keeps it out, because by default it gives such a run no permission to request a token.
 */
function isPullRequestToBranch(claims: TokenClaims, scope: Scope): boolean {
	return (
		scope.pull_requests &&
		claims.event_name === 'pull_request' &&
		/^refs\/pull\/[1-9]\d*\/merge$/u.test(claims.ref ?? '') &&
		claims.base_ref !== undefined &&
		`refs/heads/${claims.base_ref}` === scope.branch
	);
}
