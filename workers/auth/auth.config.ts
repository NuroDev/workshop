import { DatabaseSync } from 'node:sqlite';

import { betterAuth } from 'better-auth';

import { authOptions } from '#/lib/auth.ts';

/**
 * Better Auth CLI entry point for `pnpm db:generate`. The CLI diffs the
 * schema against this empty in-memory database, so the output is the full
 * schema the Worker's options need.
 */
export const auth = betterAuth(
	authOptions({
		BETTER_AUTH_SECRET: 'schema-generation-only-not-a-real-secret',
		BETTER_AUTH_URL: 'http://localhost',
		DB: new DatabaseSync(':memory:'),
	}),
);
