#!/usr/bin/env bun
/**
 * Tenant Provisioning Script
 *
 * Creates a new tenant by:
 * 1. Creating a D1 database via Cloudflare API
 * 2. Creating an R2 bucket via Cloudflare API
 * 3. Applying tenant migrations to the new D1
 * 4. Inserting the tenant record into the control plane D1
 *
 * Usage:
 *   bun run scripts/provision-tenant.ts \
 *     --name "Coach Mike Training" \
 *     --slug "coach-mike" \
 *     --email "mike@example.com"
 *
 * Required env vars: CF_ACCOUNT_ID, CF_API_TOKEN
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { nanoid } from 'nanoid';

// ──────────────────────────────────────────
// Parse CLI arguments
// ──────────────────────────────────────────

function parseArgs(): { email: string; name: string; slug: string } {
	const args = process.argv.slice(2);
	const map = new Map<string, string>();

	for (let i = 0; i < args.length; i += 2) {
		const key = args[i]?.replace(/^--/, '');
		const value = args[i + 1];
		if (key && value) map.set(key, value);
	}

	const name = map.get('name');
	const slug = map.get('slug');
	const email = map.get('email');

	if (!name || !slug || !email) {
		console.error(
			'Usage: bun run scripts/provision-tenant.ts --name "Name" --slug "slug" --email "email@example.com"',
		);
		process.exit(1);
	}

	if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug)) {
		console.error(
			'Error: slug must be lowercase alphanumeric with hyphens (e.g. "coach-mike")',
		);
		process.exit(1);
	}

	return { email, name, slug };
}

// ──────────────────────────────────────────
// Cloudflare API helpers
// ──────────────────────────────────────────

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';

async function cfApi(
	path: string,
	options: {
		body?: unknown;
		method?: string;
	} = {},
): Promise<unknown> {
	const accountId = process.env.CF_ACCOUNT_ID;
	const apiToken = process.env.CF_API_TOKEN;

	if (!accountId || !apiToken) {
		console.error(
			'Error: CF_ACCOUNT_ID and CF_API_TOKEN env vars are required',
		);
		process.exit(1);
	}

	const url = `${CF_API_BASE}/accounts/${accountId}${path}`;
	const res = await fetch(url, {
		body: options.body ? JSON.stringify(options.body) : undefined,
		headers: {
			Authorization: `Bearer ${apiToken}`,
			'Content-Type': 'application/json',
		},
		method: options.method ?? 'GET',
	});

	const data = (await res.json()) as {
		errors?: Array<{ message: string }>;
		result: unknown;
		success: boolean;
	};
	if (!data.success) {
		const msg = data.errors?.map((e) => e.message).join(', ') ?? 'Unknown error';
		throw new Error(`Cloudflare API error: ${msg}`);
	}

	return data.result;
}

// ──────────────────────────────────────────
// Provisioning steps
// ──────────────────────────────────────────

async function createD1Database(
	name: string,
): Promise<{ id: string; name: string }> {
	console.log(`  Creating D1 database: ${name}`);
	const result = (await cfApi('/d1/database', {
		body: { name },
		method: 'POST',
	})) as { name: string; uuid: string };

	return { id: result.uuid, name: result.name };
}

async function createR2Bucket(name: string): Promise<void> {
	console.log(`  Creating R2 bucket: ${name}`);
	await cfApi('/r2/buckets', {
		body: { name },
		method: 'POST',
	});
}

async function applyMigrations(
	databaseId: string,
): Promise<void> {
	console.log('  Applying tenant migrations...');

	const migrationPath = join(
		import.meta.dir,
		'..',
		'src',
		'db',
		'tenant-migrations',
		'0000_hesitant_colleen_wing.sql',
	);

	const sql = readFileSync(migrationPath, 'utf-8');

	// Split by statement-breakpoint and execute each
	const statements = sql
		.split('--> statement-breakpoint')
		.map((s) => s.trim())
		.filter(Boolean);

	const accountId = process.env.CF_ACCOUNT_ID;
	const apiToken = process.env.CF_API_TOKEN;

	for (const statement of statements) {
		const res = await fetch(
			`${CF_API_BASE}/accounts/${accountId}/d1/database/${databaseId}/query`,
			{
				body: JSON.stringify({ sql: statement }),
				headers: {
					Authorization: `Bearer ${apiToken}`,
					'Content-Type': 'application/json',
				},
				method: 'POST',
			},
		);

		const data = (await res.json()) as { success: boolean };
		if (!data.success) {
			throw new Error(
				`Failed to apply migration statement: ${statement.slice(0, 80)}...`,
			);
		}
	}

	console.log(`  Applied ${statements.length} migration statements`);
}

async function insertTenantRecord(tenant: {
	d1DatabaseId: string;
	d1DatabaseName: string;
	email: string;
	name: string;
	r2BucketName: string;
	slug: string;
}): Promise<string> {
	console.log('  Inserting tenant into control plane...');

	const id = `ten_${nanoid()}`;
	const now = Date.now();
	const trialEndsAt = now + 14 * 24 * 60 * 60 * 1000;

	// This would use the control plane D1 via wrangler or API
	// For now, output the SQL for manual execution
	const sql = `INSERT INTO tenants (id, name, slug, owner_email, d1_database_id, d1_database_name, r2_bucket_name, status, plan, trial_ends_at, created_at, updated_at) VALUES ('${id}', '${tenant.name}', '${tenant.slug}', '${tenant.email}', '${tenant.d1DatabaseId}', '${tenant.d1DatabaseName}', '${tenant.r2BucketName}', 'active', 'trial', ${trialEndsAt}, ${now}, ${now});`;

	console.log('\n  Run this SQL against the control plane D1:');
	console.log(`  ${sql}\n`);

	return id;
}

// ──────────────────────────────────────────
// Main
// ──────────────────────────────────────────

async function main() {
	const { email, name, slug } = parseArgs();

	console.log(`\nProvisioning tenant: ${name} (${slug})\n`);

	try {
		// 1. Create D1 database
		const dbName = `pt-pro-hub-${slug}`;
		const db = await createD1Database(dbName);

		// 2. Create R2 bucket
		const bucketName = `pt-pro-hub-${slug}`;
		await createR2Bucket(bucketName);

		// 3. Apply tenant migrations
		await applyMigrations(db.id);

		// 4. Insert tenant record
		const tenantId = await insertTenantRecord({
			d1DatabaseId: db.id,
			d1DatabaseName: db.name,
			email,
			name,
			r2BucketName: bucketName,
			slug,
		});

		console.log('Provisioning complete!');
		console.log(`  Tenant ID: ${tenantId}`);
		console.log(`  D1 Database: ${db.name} (${db.id})`);
		console.log(`  R2 Bucket: ${bucketName}`);
		console.log(`  URL: https://${slug}.ptprohub.com`);
	} catch (error) {
		console.error('\nProvisioning failed:', error);
		process.exit(1);
	}
}

main();
