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

describe('Message Routes', () => {
	beforeEach(async () => {
		for (const table of [
			'messages',
			'conversation_participants',
			'conversations',
			'tenants',
		]) {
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

	describe('Conversations', () => {
		it('creates a direct conversation', async () => {
			const res = await app.request(
				'/v1/messages/conversations',
				{
					body: JSON.stringify({
						participantIds: ['user-1', 'user-2'],
						type: 'direct',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.type).toBe('direct');
			expect(body.data.id).toMatch(/^cnv_/);
		});

		it('creates a group conversation with name', async () => {
			const res = await app.request(
				'/v1/messages/conversations',
				{
					body: JSON.stringify({
						name: 'Team Chat',
						participantIds: ['user-1', 'user-2', 'user-3'],
						type: 'group',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.name).toBe('Team Chat');
			expect(body.data.type).toBe('group');
		});

		it('lists conversations', async () => {
			await app.request(
				'/v1/messages/conversations',
				{
					body: JSON.stringify({
						participantIds: ['user-1'],
						type: 'direct',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			const res = await app.request(
				'/v1/messages/conversations',
				{ headers: TENANT_HEADERS },
				env,
			);
			const body = await res.json();
			expect(body.data).toHaveLength(1);
		});
	});

	describe('Messages', () => {
		it('sends and retrieves messages', async () => {
			// Create conversation
			const convRes = await app.request(
				'/v1/messages/conversations',
				{
					body: JSON.stringify({
						participantIds: ['user-1', 'user-2'],
						type: 'direct',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const conv = await convRes.json();

			// Send messages
			await app.request(
				`/v1/messages/conversations/${conv.data.id}`,
				{
					body: JSON.stringify({ content: 'Hello!' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			await app.request(
				`/v1/messages/conversations/${conv.data.id}`,
				{
					body: JSON.stringify({
						content: 'How was your workout?',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			// Get conversation with messages
			const getRes = await app.request(
				`/v1/messages/conversations/${conv.data.id}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(getRes.status).toBe(200);

			const body = await getRes.json();
			expect(body.data.messages).toHaveLength(2);
			expect(body.data.participants).toHaveLength(2);
			expect(body.data.messages[0].content).toBe('Hello!');
		});

		it('returns 404 for non-existent conversation', async () => {
			const res = await app.request(
				'/v1/messages/conversations/cnv_nonexistent',
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(404);
		});
	});
});
