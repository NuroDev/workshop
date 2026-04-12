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
let exerciseId: string;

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
			body: JSON.stringify({ firstName: 'Progress', lastName: 'Client' }),
			headers: TENANT_HEADERS,
			method: 'POST',
		},
		env,
	);
	const client = await clientRes.json();

	const exerciseRes = await app.request(
		'/v1/exercises',
		{
			body: JSON.stringify({ category: 'strength', name: 'Bench Press' }),
			headers: TENANT_HEADERS,
			method: 'POST',
		},
		env,
	);
	const exercise = await exerciseRes.json();

	return { clientId: client.data.id, exerciseId: exercise.data.id };
}

describe('Progress Routes', () => {
	beforeEach(async () => {
		for (const table of [
			'personal_records',
			'exercise_logs',
			'progress_photos',
			'body_measurements',
			'exercises',
			'clients',
			'tenants',
		]) {
			await env.CONTROL_PLANE_DB.prepare(`DELETE FROM ${table}`).run();
		}
		const ids = await setup();
		clientId = ids.clientId;
		exerciseId = ids.exerciseId;
	});

	describe('Body measurements', () => {
		it('creates and retrieves measurements', async () => {
			const res = await app.request(
				`/v1/progress/${clientId}/measurements`,
				{
					body: JSON.stringify({
						chest: 1020,
						measuredAt: '2026-04-12T10:00:00Z',
						waist: 850,
						weight: 85000,
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.weight).toBe(85000);
			expect(body.data.id).toMatch(/^msr_/);

			const listRes = await app.request(
				`/v1/progress/${clientId}/measurements`,
				{ headers: TENANT_HEADERS },
				env,
			);
			const list = await listRes.json();
			expect(list.data).toHaveLength(1);
		});
	});

	describe('Progress photos', () => {
		it('creates a progress photo', async () => {
			const res = await app.request(
				`/v1/progress/${clientId}/photos`,
				{
					body: JSON.stringify({
						angle: 'front',
						photoUrl: 'https://r2.example.com/photo.jpg',
						takenAt: '2026-04-12T10:00:00Z',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.angle).toBe('front');
			expect(body.data.id).toMatch(/^pho_/);
		});
	});

	describe('Exercise logs', () => {
		it('logs exercise performance', async () => {
			const setsData = JSON.stringify([
				{ reps: 10, rpe: 7, weight: 60 },
				{ reps: 8, rpe: 8, weight: 65 },
				{ reps: 6, rpe: 9, weight: 70 },
			]);

			const res = await app.request(
				`/v1/progress/${clientId}/exercise-logs`,
				{
					body: JSON.stringify({
						exerciseId,
						performedAt: '2026-04-12T10:00:00Z',
						sets: setsData,
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const listRes = await app.request(
				`/v1/progress/${clientId}/exercise-logs`,
				{ headers: TENANT_HEADERS },
				env,
			);
			const list = await listRes.json();
			expect(list.data).toHaveLength(1);
			expect(JSON.parse(list.data[0].sets)).toHaveLength(3);
		});
	});

	describe('Personal records', () => {
		it('retrieves PRs (initially empty)', async () => {
			const res = await app.request(
				`/v1/progress/${clientId}/prs`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data).toHaveLength(0);
		});
	});
});
