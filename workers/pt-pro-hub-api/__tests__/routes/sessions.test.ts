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

async function createClient(firstName: string) {
	const res = await app.request(
		'/v1/clients',
		{
			body: JSON.stringify({ firstName, lastName: 'Test' }),
			headers: TENANT_HEADERS,
			method: 'POST',
		},
		env,
	);
	const body = await res.json();
	return body.data;
}

describe('Session Routes', () => {
	beforeEach(async () => {
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM sessions').run();
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM clients').run();
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM tenants').run();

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
	});

	describe('POST /v1/sessions', () => {
		it('creates a session', async () => {
			const client = await createClient('John');

			const res = await app.request(
				'/v1/sessions',
				{
					body: JSON.stringify({
						clientId: client.id,
						duration: 60,
						location: 'Gym Floor',
						scheduledAt: '2026-04-15T10:00:00Z',
						title: 'PT Session',
						type: 'one_on_one',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.error).toBeNull();
			expect(body.data.title).toBe('PT Session');
			expect(body.data.duration).toBe(60);
			expect(body.data.status).toBe('scheduled');
			expect(body.data.id).toMatch(/^bks_/);
		});
	});

	describe('GET /v1/sessions', () => {
		it('lists sessions with client filter', async () => {
			const client1 = await createClient('Alice');
			const client2 = await createClient('Bob');

			for (const [clientId, title] of [
				[client1.id, 'Session A'],
				[client2.id, 'Session B'],
				[client1.id, 'Session C'],
			]) {
				await app.request(
					'/v1/sessions',
					{
						body: JSON.stringify({
							clientId,
							duration: 60,
							scheduledAt: '2026-04-15T10:00:00Z',
							title,
						}),
						headers: TENANT_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			// All sessions
			const allRes = await app.request(
				'/v1/sessions',
				{ headers: TENANT_HEADERS },
				env,
			);
			const all = await allRes.json();
			expect(all.data).toHaveLength(3);

			// Filter by client
			const filteredRes = await app.request(
				`/v1/sessions?clientId=${client1.id}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			const filtered = await filteredRes.json();
			expect(filtered.data).toHaveLength(2);
		});
	});

	describe('PATCH /v1/sessions/:id', () => {
		it('updates session status', async () => {
			const client = await createClient('Jane');

			const createRes = await app.request(
				'/v1/sessions',
				{
					body: JSON.stringify({
						clientId: client.id,
						duration: 60,
						scheduledAt: '2026-04-15T10:00:00Z',
						title: 'Morning Session',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			// Confirm session
			const confirmRes = await app.request(
				`/v1/sessions/${created.data.id}`,
				{
					body: JSON.stringify({ status: 'confirmed' }),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(confirmRes.status).toBe(200);
			const confirmed = await confirmRes.json();
			expect(confirmed.data.status).toBe('confirmed');

			// Complete session
			const completeRes = await app.request(
				`/v1/sessions/${created.data.id}`,
				{
					body: JSON.stringify({ status: 'completed' }),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(completeRes.status).toBe(200);
			const completed = await completeRes.json();
			expect(completed.data.status).toBe('completed');
		});

		it('marks session as no-show', async () => {
			const client = await createClient('NoShow');

			const createRes = await app.request(
				'/v1/sessions',
				{
					body: JSON.stringify({
						clientId: client.id,
						duration: 60,
						scheduledAt: '2026-04-10T10:00:00Z',
						title: 'Missed Session',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/sessions/${created.data.id}`,
				{
					body: JSON.stringify({ status: 'no_show' }),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.status).toBe('no_show');
		});

		it('cancels session with reason', async () => {
			const client = await createClient('Cancel');

			const createRes = await app.request(
				'/v1/sessions',
				{
					body: JSON.stringify({
						clientId: client.id,
						duration: 60,
						scheduledAt: '2026-04-20T10:00:00Z',
						title: 'To Cancel',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/sessions/${created.data.id}`,
				{
					body: JSON.stringify({
						cancellationReason: 'Client requested reschedule',
						status: 'cancelled',
					}),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.status).toBe('cancelled');
			expect(body.data.cancellationReason).toBe('Client requested reschedule');
		});
	});
});
