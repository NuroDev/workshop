import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '~/router';

const ADMIN_HEADERS = {
	Authorization: 'Bearer test-admin-key',
	'Content-Type': 'application/json',
};

const TENANT_HEADERS = {
	'Content-Type': 'application/json',
	'X-Tenant-Slug': 'test-pt',
};

let clientId: string;

async function setupTenantAndClient() {
	await app.request(
		'/admin/tenants',
		{
			body: JSON.stringify({
				name: 'Test PT',
				ownerEmail: 'pt@example.com',
				slug: 'test-pt',
			}),
			headers: ADMIN_HEADERS,
			method: 'POST',
		},
		env,
	);

	const clientRes = await app.request(
		'/v1/clients',
		{
			body: JSON.stringify({ firstName: 'Nutrition', lastName: 'Client' }),
			headers: TENANT_HEADERS,
			method: 'POST',
		},
		env,
	);
	const client = await clientRes.json();
	return client.data.id;
}

describe('Nutrition Routes', () => {
	beforeEach(async () => {
		for (const table of [
			'supplements',
			'meal_items',
			'meals',
			'meal_plans',
			'daily_macro_logs',
			'macro_targets',
			'clients',
			'tenants',
		]) {
			await env.CONTROL_PLANE_DB.prepare(`DELETE FROM ${table}`).run();
		}
		clientId = await setupTenantAndClient();
	});

	describe('Macro targets', () => {
		it('creates and retrieves macro targets', async () => {
			const createRes = await app.request(
				`/v1/nutrition/macro-targets/${clientId}`,
				{
					body: JSON.stringify({
						calories: 2500,
						carbs: 300,
						fat: 80,
						protein: 180,
						type: 'training',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(createRes.status).toBe(201);

			// Create rest day targets
			await app.request(
				`/v1/nutrition/macro-targets/${clientId}`,
				{
					body: JSON.stringify({
						calories: 2000,
						carbs: 200,
						fat: 70,
						protein: 160,
						type: 'rest',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			const listRes = await app.request(
				`/v1/nutrition/macro-targets/${clientId}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			const list = await listRes.json();
			expect(list.data).toHaveLength(2);
		});
	});

	describe('Daily macro logs', () => {
		it('logs daily macros', async () => {
			const res = await app.request(
				`/v1/nutrition/daily-log/${clientId}`,
				{
					body: JSON.stringify({
						calories: 2400,
						carbs: 280,
						date: '2026-04-12',
						fat: 75,
						protein: 170,
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const listRes = await app.request(
				`/v1/nutrition/daily-log/${clientId}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			const list = await listRes.json();
			expect(list.data).toHaveLength(1);
			expect(list.data[0].protein).toBe(170);
		});
	});

	describe('Supplements', () => {
		it('creates and lists supplements', async () => {
			await app.request(
				`/v1/nutrition/supplements/${clientId}`,
				{
					body: JSON.stringify({
						dosage: '5g',
						frequency: 'daily',
						name: 'Creatine',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			const listRes = await app.request(
				`/v1/nutrition/supplements/${clientId}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			const list = await listRes.json();
			expect(list.data).toHaveLength(1);
			expect(list.data[0].name).toBe('Creatine');
		});
	});
});
