import type { APIEmbed } from 'discord-api-types/v10';
import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

const WEBHOOK_URL = `https://discord.com/api/webhooks/123456789/test-webhook-token`;

interface DiscordMock {
	accepted: Array<APIEmbed>;
	attempts: number;
}

/**
 * Accepts every embed, except the ones that `fail` returns a response for. Like Discord,
 * it hides a failure from a request that does not `wait` for the result.
 */
export function mockDiscord(
	fail: (embed: APIEmbed, attempt: number) => Response | undefined = () => undefined,
): DiscordMock {
	const mock: DiscordMock = {
		accepted: [],
		attempts: 0,
	};

	server.use(
		http.post<
			never,
			{
				embeds: [APIEmbed];
			}
		>(WEBHOOK_URL, async ({ request }) => {
			const {
				embeds: [embed],
			} = await request.json();
			mock.attempts += 1;

			const failure = fail(embed, mock.attempts);
			if (!failure) {
				mock.accepted.push(embed);
			}

			const isWaiting = new URL(request.url).searchParams.get('wait') === 'true';
			if (!isWaiting) {
				return new HttpResponse(null, {
					status: 204,
				});
			}

			return (
				failure ??
				HttpResponse.json({
					id: '1',
				})
			);
		}),
	);

	return mock;
}
