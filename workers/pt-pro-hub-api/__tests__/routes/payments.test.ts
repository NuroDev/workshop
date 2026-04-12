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

async function setup() {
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
			body: JSON.stringify({ firstName: 'Pay', lastName: 'Client' }),
			headers: TENANT_HEADERS,
			method: 'POST',
		},
		env,
	);
	const client = await clientRes.json();
	return client.data.id;
}

describe('Payment Routes', () => {
	beforeEach(async () => {
		for (const table of ['invoices', 'payment_plans', 'clients', 'tenants']) {
			await env.CONTROL_PLANE_DB.prepare(`DELETE FROM ${table}`).run();
		}
		clientId = await setup();
	});

	describe('Payment plans', () => {
		it('creates a package payment plan with session credits', async () => {
			const res = await app.request(
				'/v1/payments/plans',
				{
					body: JSON.stringify({
						amount: 30000,
						clientId,
						name: '10 Session Package',
						sessionsIncluded: 10,
						type: 'package',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.name).toBe('10 Session Package');
			expect(body.data.amount).toBe(30000);
			expect(body.data.sessionsIncluded).toBe(10);
			expect(body.data.sessionsRemaining).toBe(10);
			expect(body.data.id).toMatch(/^pp_/);
		});

		it('lists payment plans', async () => {
			await app.request(
				'/v1/payments/plans',
				{
					body: JSON.stringify({
						amount: 5000,
						clientId,
						name: 'Single Session',
						type: 'one_off',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			const res = await app.request(
				'/v1/payments/plans',
				{ headers: TENANT_HEADERS },
				env,
			);
			const body = await res.json();
			expect(body.data).toHaveLength(1);
		});

		it('updates plan status and session credits', async () => {
			const createRes = await app.request(
				'/v1/payments/plans',
				{
					body: JSON.stringify({
						amount: 30000,
						clientId,
						name: 'Package',
						sessionsIncluded: 10,
						type: 'package',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/payments/plans/${created.data.id}`,
				{
					body: JSON.stringify({ sessionsRemaining: 7 }),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.sessionsRemaining).toBe(7);
		});
	});

	describe('Invoices', () => {
		it('creates and pays an invoice', async () => {
			const createRes = await app.request(
				'/v1/payments/invoices',
				{
					body: JSON.stringify({
						amount: 5000,
						clientId,
						dueAt: '2026-04-30T00:00:00Z',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(createRes.status).toBe(201);

			const created = await createRes.json();
			expect(created.data.status).toBe('draft');
			expect(created.data.id).toMatch(/^inv_/);

			// Mark as paid
			const paidRes = await app.request(
				`/v1/payments/invoices/${created.data.id}`,
				{
					body: JSON.stringify({ status: 'paid' }),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(paidRes.status).toBe(200);

			const paid = await paidRes.json();
			expect(paid.data.status).toBe('paid');
			expect(paid.data.paidAt).not.toBeNull();
		});
	});
});
