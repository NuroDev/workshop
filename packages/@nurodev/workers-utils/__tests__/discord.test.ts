import { http, HttpResponse } from 'msw/http';
import { describe, it } from 'vite-plus/test';

import { postEmbed } from '#/discord.ts';
import { server } from '#/tests/mocks/server.mock.ts';

const WEBHOOK_URL = `https://discord.com/api/webhooks/123456789/test-webhook-token`;

const embed = {
	color: 0x57f287,
	title: 'my-worker deployed',
};

describe('postEmbed', () => {
	it('posts the embed as JSON, and waits for Discord to save it', async ({
		expect,
	}) => {
		const requests: Array<{ body: unknown; url: string }> = [];
		server.use(
			http.post(WEBHOOK_URL, async ({ request }) => {
				requests.push({
					body: await request.json(),
					url: request.url,
				});
				return HttpResponse.json({
					id: '1',
				});
			}),
		);

		const posted = await postEmbed(WEBHOOK_URL, embed);

		expect(posted.isOk()).toBe(true);
		expect(requests).toEqual([
			{
				body: {
					embeds: [embed],
				},
				url: `${WEBHOOK_URL}?wait=true`,
			},
		]);
	});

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
		'says $reason without the webhook URL when Discord does not accept the embed',
		async ({ isPermanent, reason, respond }, { expect }) => {
			server.use(http.post(WEBHOOK_URL, respond));

			const posted = await postEmbed(WEBHOOK_URL, embed);

			const error = posted.match({
				err: (postError) => postError,
				ok: () => null,
			});
			expect(error).toMatchObject({
				_tag: 'DiscordPostError',
				isPermanent,
				message: `Discord did not accept "my-worker deployed": ${reason}`,
			});
			expect(JSON.stringify(error)).not.toContain('test-webhook-token');
		},
	);
});
