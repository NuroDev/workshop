import { defineConfig } from 'drizzle-kit';

export default defineConfig({
	dialect: 'sqlite',
	out: './src/db/tenant-migrations/',
	schema: './src/db/schema.ts',
});
