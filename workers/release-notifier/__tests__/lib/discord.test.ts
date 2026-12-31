import { HttpResponse } from 'msw/http';
import { describe, it } from 'vite-plus/test';

import { postEmbed } from '#/lib/discord.ts';
import { mockDiscord } from '#/tests/mocks/discord.mock.ts';

const WEBHOOK_URL = `https://discord.com/api/webhooks/123456789/test-webhook-token`;

describe('the error for a post that Discord does not accept', () => {
	it.for([
		{
			isPermanent: true,
			reason: 'HTTP 403',
			respond: () =>
				new HttpResponse(null, {
					status: 403,
				}),
		},
		{
			isPermanent: false,
			reason: 'HTTP 429',
			respond: () =>
				new HttpResponse(null, {
					status: 429,
				}),
		},
		{
			isPermanent: false,
			reason: 'NetworkError',
			respond: () => HttpResponse.error(),
		},
	])(
		'says $reason without the webhook URL',
		async ({ isPermanent, reason, respond }, { expect }) => {
			mockDiscord(respond);

			const posted = await postEmbed(WEBHOOK_URL, {
				title: 'my-package 1.0.0 staged',
			});
			const error = posted.match({
				err: (postError) => postError,
				ok: () => null,
			});
			expect(error).toMatchObject({
				isPermanent,
				message: `Discord did not accept "my-package 1.0.0 staged": ${reason}`,
			});
			expect(JSON.stringify(error)).not.toContain('test-webhook-token');
		},
	);
});
