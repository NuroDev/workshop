import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import worker from '~/index';

describe('API', () => {
	it('should return health check', async () => {
		const request = new Request('http://localhost/api/v1/health');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);

		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			status: string;
			timestamp: string;
		};
		expect(body.status).toBe('ok');
		expect(body.timestamp).toBeDefined();
	});

	it('should return OpenAPI spec', async () => {
		const request = new Request('http://localhost/api/openapi.json');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);

		expect(response.status).toBe(200);
		const body = (await response.json()) as { info: { title: string } };
		expect(body.info.title).toBe('Valor API');
	});

	it('should return empty matches list', async () => {
		const request = new Request('http://localhost/api/v1/matches');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);

		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			cursor: number | null;
			data: Array<unknown>;
		};
		expect(body.data).toEqual([]);
		expect(body.cursor).toBeNull();
	});

	it('should return 404 for non-existent match', async () => {
		const request = new Request('http://localhost/api/v1/matches/999999');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);

		expect(response.status).toBe(404);
		const body = (await response.json()) as { error: string };
		expect(body.error).toBe('Match not found');
	});

	it('should return Scalar API docs at root', async () => {
		const request = new Request('http://localhost/');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);

		expect(response.status).toBe(200);
		const html = await response.text();
		expect(html).toContain('Valor API');
	});
});
