import { env } from 'cloudflare:workers';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { sendEmail } from '#lib/email';

const template = createElement('div', null, 'Hello there');

afterEach(() => {
	vi.restoreAllMocks();
});

describe('sendEmail', () => {
	it('returns `Ok` when `env.EMAIL.send(...)` resolves', async () => {
		const send = vi
			.spyOn(env.EMAIL, 'send')
			.mockResolvedValue(
				undefined as unknown as Awaited<ReturnType<typeof env.EMAIL.send>>,
			);

		const result = await sendEmail({
			subject: 'Test',
			template,
			to: 'user@example.com',
		});

		expect(result.isOk()).toBe(true);
		expect(send).toHaveBeenCalledTimes(1);

		const args = send.mock.calls[0]?.[0];

		expect(args?.to).toBe('user@example.com');
		expect(args?.subject).toBe('Test');
		expect(args?.from).toContain('noreply@mail.nuro.dev');
		expect(args?.html).toBeTypeOf('string');
		expect(args?.text).toBeTypeOf('string');
	});

	it('returns `Err` when `env.EMAIL.send(...)` throws', async () => {
		vi.spyOn(env.EMAIL, 'send').mockRejectedValue(new Error('SMTP 550'));

		const result = await sendEmail({
			subject: 'Test',
			template,
			to: 'user@example.com',
		});

		expect(result.isErr()).toBe(true);
	});
});
