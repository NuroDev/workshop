import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '~/router';

const ADMIN_HEADERS = {
	Authorization: 'Bearer test-admin-key',
	'Content-Type': 'application/json',
};

const TENANT_SLUG = 'test-pt';

describe('Client Import Routes', () => {
	beforeEach(async () => {
		for (const table of ['clients', 'tenants']) {
			await env.CONTROL_PLANE_DB.prepare(`DELETE FROM ${table}`).run();
		}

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
	});

	describe('POST /v1/clients/import', () => {
		it('imports clients from CSV', async () => {
			const csv = [
				'firstName,lastName,email,phone',
				'John,Smith,john@example.com,07123456789',
				'Sarah,Johnson,sarah@example.com,07987654321',
				'Mike,Williams,mike@example.com,',
			].join('\n');

			const formData = new FormData();
			formData.append('file', new File([csv], 'clients.csv', { type: 'text/csv' }));

			const res = await app.request(
				'/v1/clients/import',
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
			expect(body.data.total).toBe(3);
			expect(body.data.created).toBe(3);
			expect(body.data.errors).toBe(0);
			expect(body.data.skipped).toBe(0);
		});

		it('supports alternative header names', async () => {
			const csv = [
				'First Name,Last Name,Email',
				'Alice,Brown,alice@example.com',
			].join('\n');

			const formData = new FormData();
			formData.append('file', new File([csv], 'clients.csv', { type: 'text/csv' }));

			const res = await app.request(
				'/v1/clients/import',
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.created).toBe(1);
		});

		it('skips rows missing required fields', async () => {
			const csv = [
				'firstName,lastName,email',
				'John,,john@example.com',
				',Smith,noname@example.com',
				'Valid,Client,valid@example.com',
			].join('\n');

			const formData = new FormData();
			formData.append('file', new File([csv], 'clients.csv', { type: 'text/csv' }));

			const res = await app.request(
				'/v1/clients/import',
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.total).toBe(3);
			expect(body.data.created).toBe(1);
			expect(body.data.skipped).toBe(2);
		});

		it('verifies imported clients appear in list', async () => {
			const csv = [
				'firstName,lastName,email',
				'Import,Test,import@example.com',
			].join('\n');

			const formData = new FormData();
			formData.append('file', new File([csv], 'clients.csv', { type: 'text/csv' }));

			await app.request(
				'/v1/clients/import',
				{
					body: formData,
					headers: { 'X-Tenant-Slug': TENANT_SLUG },
					method: 'POST',
				},
				env,
			);

			// List clients to verify
			const listRes = await app.request(
				'/v1/clients',
				{
					headers: {
						'Content-Type': 'application/json',
						'X-Tenant-Slug': TENANT_SLUG,
					},
				},
				env,
			);
			const list = await listRes.json();
			expect(list.data).toHaveLength(1);
			expect(list.data[0].firstName).toBe('Import');
			expect(list.data[0].email).toBe('import@example.com');
		});
	});
});
