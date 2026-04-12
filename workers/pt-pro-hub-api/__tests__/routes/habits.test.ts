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
			body: JSON.stringify({ firstName: 'Habit', lastName: 'Client' }),
			headers: TENANT_HEADERS,
			method: 'POST',
		},
		env,
	);
	const client = await clientRes.json();
	return client.data.id;
}

describe('Habit Routes', () => {
	beforeEach(async () => {
		for (const table of ['habit_logs', 'habits', 'clients', 'tenants']) {
			await env.CONTROL_PLANE_DB.prepare(`DELETE FROM ${table}`).run();
		}
		clientId = await setupTenantAndClient();
	});

	describe('POST /v1/habits', () => {
		it('creates a habit', async () => {
			const res = await app.request(
				'/v1/habits',
				{
					body: JSON.stringify({
						clientId,
						daysOfWeek: '0,1,2,3,4,5,6',
						name: 'Drink 3L water',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.name).toBe('Drink 3L water');
			expect(body.data.id).toMatch(/^hab_/);
		});
	});

	describe('GET /v1/habits', () => {
		it('lists habits', async () => {
			for (const name of ['Drink water', '10,000 steps', 'Take vitamins']) {
				await app.request(
					'/v1/habits',
					{
						body: JSON.stringify({ clientId, name }),
						headers: TENANT_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			const res = await app.request('/v1/habits', { headers: TENANT_HEADERS }, env);
			const body = await res.json();
			expect(body.data).toHaveLength(3);
		});
	});

	describe('POST /v1/habits/:id/log', () => {
		it('logs habit completion', async () => {
			const createRes = await app.request(
				'/v1/habits',
				{
					body: JSON.stringify({ clientId, name: 'Stretch routine' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const habit = await createRes.json();

			const logRes = await app.request(
				`/v1/habits/${habit.data.id}/log`,
				{
					body: JSON.stringify({
						completed: true,
						date: '2026-04-12',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(logRes.status).toBe(201);

			const logBody = await logRes.json();
			expect(logBody.data.completed).toBe(true);
		});

		it('upserts habit log for same date', async () => {
			const createRes = await app.request(
				'/v1/habits',
				{
					body: JSON.stringify({ clientId, name: 'Sleep 8 hours' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const habit = await createRes.json();

			// Log as completed
			await app.request(
				`/v1/habits/${habit.data.id}/log`,
				{
					body: JSON.stringify({ completed: true, date: '2026-04-12' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			// Update to not completed
			const updateRes = await app.request(
				`/v1/habits/${habit.data.id}/log`,
				{
					body: JSON.stringify({ completed: false, date: '2026-04-12' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(updateRes.status).toBe(201);

			const body = await updateRes.json();
			expect(body.data.completed).toBe(false);
		});
	});

	describe('GET /v1/habits/:clientId/streaks', () => {
		it('calculates habit streaks', async () => {
			const createRes = await app.request(
				'/v1/habits',
				{
					body: JSON.stringify({ clientId, name: 'Drink water' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const habit = await createRes.json();

			// Log 3 consecutive days ending today
			const today = new Date();
			for (let i = 0; i < 3; i++) {
				const date = new Date(today);
				date.setDate(date.getDate() - i);
				const dateStr = date.toISOString().split('T')[0];

				await app.request(
					`/v1/habits/${habit.data.id}/log`,
					{
						body: JSON.stringify({ completed: true, date: dateStr }),
						headers: TENANT_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			const res = await app.request(
				`/v1/habits/${clientId}/streaks`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data).toHaveLength(1);
			expect(body.data[0].currentStreak).toBe(3);
			expect(body.data[0].totalCompleted).toBe(3);
		});
	});

	describe('GET /v1/habits/:clientId/compliance', () => {
		it('returns compliance rate', async () => {
			const res = await app.request(
				`/v1/habits/${clientId}/compliance`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.period).toBe('7d');
			expect(body.data.complianceRate).toBeTypeOf('number');
		});
	});
});
