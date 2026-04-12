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

describe('Notification Routes', () => {
	beforeEach(async () => {
		for (const table of ['notifications', 'tenants']) {
			await env.CONTROL_PLANE_DB.prepare(`DELETE FROM ${table}`).run();
		}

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

	describe('POST /v1/notifications', () => {
		it('creates a notification', async () => {
			const res = await app.request(
				'/v1/notifications',
				{
					body: JSON.stringify({
						body: 'Your session with John is tomorrow at 10am',
						title: 'Session Reminder',
						type: 'session_reminder',
						userId: 'usr_test',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.error).toBeNull();
			expect(body.data.title).toBe('Session Reminder');
			expect(body.data.type).toBe('session_reminder');
			expect(body.data.readAt).toBeNull();
		});
	});

	describe('GET /v1/notifications', () => {
		it('lists notifications with unread count', async () => {
			// Create 3 notifications
			for (const title of ['First', 'Second', 'Third']) {
				await app.request(
					'/v1/notifications',
					{
						body: JSON.stringify({
							title,
							type: 'session_booked',
							userId: 'system',
						}),
						headers: TENANT_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			const res = await app.request(
				'/v1/notifications',
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data).toHaveLength(3);
			expect(body.unreadCount).toBe(3);
		});

		it('filters unread only', async () => {
			// Create a notification and mark it read
			const createRes = await app.request(
				'/v1/notifications',
				{
					body: JSON.stringify({
						title: 'Read Me',
						type: 'payment_received',
						userId: 'system',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			await app.request(
				`/v1/notifications/${created.data.id}/read`,
				{ headers: TENANT_HEADERS, method: 'PATCH' },
				env,
			);

			// Create an unread one
			await app.request(
				'/v1/notifications',
				{
					body: JSON.stringify({
						title: 'Unread',
						type: 'message_received',
						userId: 'system',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			const res = await app.request(
				'/v1/notifications?unreadOnly=true',
				{ headers: TENANT_HEADERS },
				env,
			);
			const body = await res.json();
			expect(body.data).toHaveLength(1);
			expect(body.data[0].title).toBe('Unread');
		});
	});

	describe('PATCH /v1/notifications/:id/read', () => {
		it('marks a notification as read', async () => {
			const createRes = await app.request(
				'/v1/notifications',
				{
					body: JSON.stringify({
						title: 'Mark Me',
						type: 'session_cancelled',
						userId: 'system',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();
			expect(created.data.readAt).toBeNull();

			const res = await app.request(
				`/v1/notifications/${created.data.id}/read`,
				{ headers: TENANT_HEADERS, method: 'PATCH' },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.readAt).not.toBeNull();
		});
	});

	describe('POST /v1/notifications/read-all', () => {
		it('marks all notifications as read', async () => {
			for (const title of ['A', 'B', 'C']) {
				await app.request(
					'/v1/notifications',
					{
						body: JSON.stringify({
							title,
							type: 'habit_reminder',
							userId: 'system',
						}),
						headers: TENANT_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			const res = await app.request(
				'/v1/notifications/read-all',
				{ headers: TENANT_HEADERS, method: 'POST' },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.count).toBe(3);

			// Verify all read
			const listRes = await app.request(
				'/v1/notifications?unreadOnly=true',
				{ headers: TENANT_HEADERS },
				env,
			);
			const list = await listRes.json();
			expect(list.data).toHaveLength(0);
			expect(list.unreadCount).toBe(0);
		});
	});
});
