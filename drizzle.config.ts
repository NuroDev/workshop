import { defineConfig } from 'drizzle-kit';

const {
	//
	CLOUDFLARE_ACCOUNT_ID,
	CLOUDFLARE_DATABASE_ID,
	CLOUDFLARE_D1_TOKEN,
} = process.env as Record<string, string>;

export default defineConfig({
	dbCredentials: {
		accountId: CLOUDFLARE_ACCOUNT_ID,
		databaseId: CLOUDFLARE_DATABASE_ID,
		token: CLOUDFLARE_D1_TOKEN,
	},
	dialect: 'sqlite',
	driver: 'd1-http',
	out: './src/db/migrations',
	schema: './src/db/schema.ts',
});
