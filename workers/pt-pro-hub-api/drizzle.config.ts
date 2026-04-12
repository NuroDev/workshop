import { defineConfig } from 'drizzle-kit';

export default defineConfig({
	dialect: 'sqlite',
	out: './src/db/control-plane-migrations/',
	schema: './src/db/control-plane-schema.ts',
});
