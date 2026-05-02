import { defineConfig } from 'drizzle-kit';

export default defineConfig({
	dialect: 'sqlite',
	out: 'src/worker/db/migrations',
	schema: 'src/worker/db/schema/index.ts',
});
