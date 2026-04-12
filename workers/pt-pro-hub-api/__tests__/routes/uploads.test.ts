import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '~/router';

const ADMIN_HEADERS = {
	Authorization: 'Bearer test-admin-key',
	'Content-Type': 'application/json',
};

const TENANT_SLUG = 'test-pt';

function tenantHeaders(contentType = 'application/json') {
	return {
		'Content-Type': contentType,
		'X-Tenant-Slug': TENANT_SLUG,
	};
}

function createTestFile(
	name: string,
	type: string,
	sizeBytes = 100,
): File {
	const buffer = new Uint8Array(sizeBytes);
	return new File([buffer], name, { type });
}

async function setupTenant() {
	await app.request(
		'/admin/tenants',
		{
			body: JSON.stringify({
				name: 'Test PT',
				ownerEmail: 'pt@example.com',
				slug: TENANT_SLUG,
			}),
			headers: ADMIN_HEADERS,
			method: 'POST',
		},
		env,
	);
}

async function createExercise(name: string): Promise<string> {
	const res = await app.request(
		'/v1/exercises',
		{
			body: JSON.stringify({ category: 'strength', name }),
			headers: tenantHeaders(),
			method: 'POST',
		},
		env,
	);
	const body = await res.json();
	return body.data.id;
}

async function createClient(firstName: string): Promise<string> {
	const res = await app.request(
		'/v1/clients',
		{
			body: JSON.stringify({ firstName, lastName: 'Test' }),
			headers: tenantHeaders(),
			method: 'POST',
		},
		env,
	);
	const body = await res.json();
	return body.data.id;
}

describe('Upload Routes', () => {
	beforeEach(async () => {
		for (const table of [
			'progress_photos',
			'exercises',
			'clients',
			'tenant_settings',
			'tenants',
		]) {
			await env.CONTROL_PLANE_DB.prepare(
				`DELETE FROM ${table}`,
			).run();
		}
		await setupTenant();
	});

	describe('POST /v1/exercises/:id/video', () => {
		it('uploads a video file', async () => {
			const exerciseId = await createExercise('Bench Press');
			const file = createTestFile('bench.mp4', 'video/mp4', 1024);

			const formData = new FormData();
			formData.append('file', file);

			const res = await app.request(
				`/v1/exercises/${exerciseId}/video`,
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.error).toBeNull();
			expect(body.data.size).toBe(1024);
			expect(body.data.url).toContain('exercises');
			expect(body.data.key).toContain(exerciseId);
		});

		it('rejects invalid video types', async () => {
			const exerciseId = await createExercise('Squat');
			const file = createTestFile('bad.txt', 'text/plain');

			const formData = new FormData();
			formData.append('file', file);

			const res = await app.request(
				`/v1/exercises/${exerciseId}/video`,
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(400);

			const body = await res.json();
			expect(body.error.message).toContain('Invalid video type');
		});

		it('returns 404 for non-existent exercise', async () => {
			const file = createTestFile('vid.mp4', 'video/mp4');
			const formData = new FormData();
			formData.append('file', file);

			const res = await app.request(
				'/v1/exercises/exe_nonexistent/video',
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(404);
		});
	});

	describe('POST /v1/exercises/:id/thumbnail', () => {
		it('uploads a thumbnail image', async () => {
			const exerciseId = await createExercise('Deadlift');
			const file = createTestFile('thumb.png', 'image/png', 512);

			const formData = new FormData();
			formData.append('file', file);

			const res = await app.request(
				`/v1/exercises/${exerciseId}/thumbnail`,
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.size).toBe(512);
			expect(body.data.url).toContain('thumbnail');
		});
	});

	describe('POST /v1/progress/:clientId/photos/upload', () => {
		it('uploads a progress photo', async () => {
			const clientId = await createClient('PhotoClient');
			const file = createTestFile('front.jpg', 'image/jpeg', 2048);

			const formData = new FormData();
			formData.append('file', file);
			formData.append('angle', 'front');

			const res = await app.request(
				`/v1/progress/${clientId}/photos/upload`,
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.data.photoId).toMatch(/^pho_/);
			expect(body.data.size).toBe(2048);
		});
	});

	describe('POST /v1/settings/logo', () => {
		it('uploads a tenant logo', async () => {
			const file = createTestFile('logo.png', 'image/png', 4096);

			const formData = new FormData();
			formData.append('file', file);

			const res = await app.request(
				'/v1/settings/logo',
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.url).toContain('settings');
			expect(body.data.url).toContain('logo');
		});
	});
});
