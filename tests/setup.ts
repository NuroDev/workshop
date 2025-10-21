import { applyD1Migrations, env } from 'cloudflare:test';
import { reset } from '@logtape/logtape';
import { beforeAll, beforeEach } from 'vitest';

declare module 'cloudflare:test' {
	interface ProvidedEnv extends Cloudflare.Env {
		TEST_MIGRATIONS: Array<D1Migration>;
		TEST_SEED_DATA: Array<D1Migration>;
	}
}

beforeAll(async () => {
	await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
	await applyD1Migrations(env.DB, env.TEST_SEED_DATA);
});

beforeEach(async () => {
	await reset();
});
