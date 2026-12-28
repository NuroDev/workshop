import { applyD1Migrations, reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

import { ENDPOINT } from '#/tests/helpers/app.ts';

/**
 * Empties D1 and R2, applies the migrations again, and registers the `workshop` namespace
 * the way a deployment does.
 */
export async function resetStorage(): Promise<void> {
	await reset();
	await applyD1Migrations(env.INDEX, env.TEST_MIGRATIONS);
	await sql(
		`INSERT INTO scopes (scope_id, endpoint, repository, repository_id, repository_owner_id, branch)
			VALUES ('workshop', ?, 'NuroDev/workshop', '1195151822', '4991309', 'refs/heads/main')`,
		ENDPOINT,
	);
}

/**
 * Runs one SQL statement, and returns its rows.
 */
export async function sql<Row extends object = object>(
	query: string,
	...params: ReadonlyArray<ArrayBuffer | number | string | null>
): Promise<Array<Row>> {
	const { results } = await env.INDEX.prepare(query)
		.bind(...params)
		.all<Row>();
	return results;
}

/**
 * Lists the names of the objects in R2.
 */
export async function listObjects(): Promise<Array<string>> {
	const { objects } = await env.ARTIFACTS.list();
	return objects.map(({ key }) => key);
}
