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

async function createExercise(name: string) {
	const res = await app.request(
		'/v1/exercises',
		{
			body: JSON.stringify({ category: 'strength', name }),
			headers: TENANT_HEADERS,
			method: 'POST',
		},
		env,
	);
	const body = await res.json();
	return body.data;
}

describe('Workout Routes', () => {
	beforeEach(async () => {
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM workout_exercises').run();
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM workout_sections').run();
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM workouts').run();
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

	describe('POST /v1/workouts', () => {
		it('creates a workout with sections and exercises', async () => {
			const exercise = await createExercise('Bench Press');

			const res = await app.request(
				'/v1/workouts',
				{
					body: JSON.stringify({
						difficulty: 'intermediate',
						estimatedDuration: 60,
						name: 'Push Day',
						sections: [
							{
								exercises: [
									{
										exerciseId: exercise.id,
										reps: '8-12',
										rpe: 8,
										sets: 4,
										sortOrder: 0,
									},
								],
								name: 'Main Set',
								sortOrder: 0,
								type: 'normal',
							},
						],
						type: 'strength',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.name).toBe('Push Day');
			expect(body.data.id).toMatch(/^wkt_/);
			expect(body.data.sections).toHaveLength(1);
			expect(body.data.sections[0].name).toBe('Main Set');
			expect(body.data.sections[0].exercises).toHaveLength(1);
			expect(body.data.sections[0].exercises[0].rpe).toBe(8);
		});

		it('creates a workout without sections', async () => {
			const res = await app.request(
				'/v1/workouts',
				{
					body: JSON.stringify({ name: 'Empty Workout' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.sections).toHaveLength(0);
		});
	});

	describe('GET /v1/workouts/:id', () => {
		it('returns workout with nested sections and exercises', async () => {
			const exercise = await createExercise('Squat');

			const createRes = await app.request(
				'/v1/workouts',
				{
					body: JSON.stringify({
						name: 'Leg Day',
						sections: [
							{
								exercises: [
									{
										exerciseId: exercise.id,
										reps: '5',
										sets: 5,
										sortOrder: 0,
										weight: '100kg',
									},
								],
								name: 'Heavy Squats',
								sortOrder: 0,
							},
						],
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/workouts/${created.data.id}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.name).toBe('Leg Day');
			expect(body.data.sections).toHaveLength(1);
			expect(body.data.sections[0].exercises).toHaveLength(1);
			expect(body.data.sections[0].exercises[0].weight).toBe('100kg');
		});
	});

	describe('POST /v1/workouts/:id/duplicate', () => {
		it('duplicates a workout as a template', async () => {
			const exercise = await createExercise('Deadlift');

			const createRes = await app.request(
				'/v1/workouts',
				{
					body: JSON.stringify({
						name: 'Original Workout',
						sections: [
							{
								exercises: [
									{
										exerciseId: exercise.id,
										reps: '5',
										sets: 3,
										sortOrder: 0,
									},
								],
								name: 'Main',
								sortOrder: 0,
							},
						],
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/workouts/${created.data.id}/duplicate`,
				{ headers: TENANT_HEADERS, method: 'POST' },
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.name).toBe('Original Workout (Copy)');
			expect(body.data.isTemplate).toBe(true);
			expect(body.data.id).not.toBe(created.data.id);
		});
	});

	describe('DELETE /v1/workouts/:id', () => {
		it('deletes a workout and its sections', async () => {
			const createRes = await app.request(
				'/v1/workouts',
				{
					body: JSON.stringify({ name: 'To Delete' }),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/workouts/${created.data.id}`,
				{ headers: TENANT_HEADERS, method: 'DELETE' },
				env,
			);
			expect(res.status).toBe(200);

			const getRes = await app.request(
				`/v1/workouts/${created.data.id}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(getRes.status).toBe(404);
		});
	});
});
