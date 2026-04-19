import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defaultHook } from '~/utils/hono';

function makeCtx(): Parameters<typeof defaultHook>[1] {
	return {
		json: (body: unknown, status?: number) =>
			new Response(JSON.stringify(body), {
				headers: { 'Content-Type': 'application/json' },
				status: status ?? 200,
			}),
	} as unknown as Parameters<typeof defaultHook>[1];
}

describe('defaultHook', () => {
	it('returns a 400 JSON error envelope when validation fails', async () => {
		const schema = z.object({ id: z.number() });
		const result = schema.safeParse({ id: 'not-a-number' });

		const response = defaultHook(
			{ ...result, target: 'json' } as Parameters<typeof defaultHook>[0],
			makeCtx(),
		) as Response | undefined;

		expect(response).toBeInstanceOf(Response);
		expect(response?.status).toBe(400);

		const json = await response!.json<{
			data: null;
			error: {
				message: string;
			};
		}>();
		expect(json.data).toBeNull();
		expect(typeof json.error.message).toBe('string');
		expect(json.error.message.length).toBeGreaterThan(0);
	});

	it('returns undefined when validation succeeds (passthrough)', () => {
		const schema = z.object({ id: z.number() });
		const result = schema.safeParse({ id: 1 });

		const out = defaultHook(
			{ ...result, target: 'json' } as Parameters<typeof defaultHook>[0],
			makeCtx(),
		);
		expect(out).toBeUndefined();
	});
});
