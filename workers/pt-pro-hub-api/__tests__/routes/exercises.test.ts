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

describe('Exercise Routes', () => {
	beforeEach(async () => {
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM exercises').run();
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

	describe('POST /v1/exercises', () => {
		it('creates an exercise', async () => {
			const res = await app.request(
				'/v1/exercises',
				{
					body: JSON.stringify({
						category: 'strength',
						description: 'A compound chest exercise',
						difficulty: 'intermediate',
						name: 'Bench Press',
						primaryMuscleGroup: 'chest',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.error).toBeNull();
			expect(body.data.name).toBe('Bench Press');
			expect(body.data.category).toBe('strength');
			expect(body.data.id).toMatch(/^exe_/);
		});

		it('validates required fields', async () => {
			const res = await app.request(
				'/v1/exercises',
				{
					body: JSON.stringify({ name: 'Missing Category' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(400);
		});
	});

	describe('GET /v1/exercises', () => {
		it('lists exercises with filtering', async () => {
			// Create exercises in different categories
			for (const [name, category] of [
				['Bench Press', 'strength'],
				['Running', 'cardio'],
				['Squat', 'strength'],
			]) {
				await app.request(
					'/v1/exercises',
					{
						body: JSON.stringify({ category, name }),
						headers: TENANT_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			// List all
			const allRes = await app.request(
				'/v1/exercises',
				{ headers: TENANT_HEADERS },
				env,
			);
			const all = await allRes.json();
			expect(all.data).toHaveLength(3);

			// Filter by category
			const strengthRes = await app.request(
				'/v1/exercises?category=strength',
				{ headers: TENANT_HEADERS },
				env,
			);
			const strength = await strengthRes.json();
			expect(strength.data).toHaveLength(2);
		});

		it('supports search', async () => {
			await app.request(
				'/v1/exercises',
				{
					body: JSON.stringify({
						category: 'strength',
						name: 'Barbell Bench Press',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			await app.request(
				'/v1/exercises',
				{
					body: JSON.stringify({
						category: 'strength',
						name: 'Dumbbell Curl',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			const res = await app.request(
				'/v1/exercises?search=Bench',
				{ headers: TENANT_HEADERS },
				env,
			);
			const body = await res.json();
			expect(body.data).toHaveLength(1);
			expect(body.data[0].name).toBe('Barbell Bench Press');
		});
	});

	describe('PATCH /v1/exercises/:id', () => {
		it('updates an exercise', async () => {
			const createRes = await app.request(
				'/v1/exercises',
				{
					body: JSON.stringify({
						category: 'strength',
						name: 'Original',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/exercises/${created.data.id}`,
				{
					body: JSON.stringify({
						name: 'Updated Exercise',
						videoType: 'youtube',
						videoUrl: 'https://youtube.com/watch?v=123',
					}),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.name).toBe('Updated Exercise');
			expect(body.data.videoType).toBe('youtube');
		});
	});

	describe('DELETE /v1/exercises/:id', () => {
		it('deletes an exercise', async () => {
			const createRes = await app.request(
				'/v1/exercises',
				{
					body: JSON.stringify({
						category: 'cardio',
						name: 'To Delete',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/exercises/${created.data.id}`,
				{ headers: TENANT_HEADERS, method: 'DELETE' },
				env,
			);
			expect(res.status).toBe(200);

			// Verify deleted
			const getRes = await app.request(
				`/v1/exercises/${created.data.id}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(getRes.status).toBe(404);
		});
	});
});
