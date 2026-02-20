import { applyD1Migrations, env } from 'cloudflare:test';
import { beforeAll } from 'vitest';

declare module 'cloudflare:test' {
	interface ProvidedEnv extends Cloudflare.Env {
		API_TOKEN: string;
		TEST_MIGRATIONS: Array<D1Migration>;
	}
}

beforeAll(async () => {
	await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
