import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

const MESSAGES_URL = 'https://discord.com/api/v10/channels/:channelId/messages';

interface DiscordRequest {
	authorization: string | null;
	body: { nonce: string };
	channelId: unknown;
}

interface DiscordMock {
	acceptedRoleIds: Array<string>;
	requests: Array<DiscordRequest>;
}

/**
 * Accepts every message, except that it answers `status` while `shouldFail` says so.
 */
export function mockDiscord(
	shouldFail: (attempt: { count: number; roleId: string }) => boolean = () => false,
	status = 500,
): DiscordMock {
	const mock: DiscordMock = {
		acceptedRoleIds: [],
		requests: [],
	};

	server.use(
		http.post<{ channelId: string }, { nonce: string }>(
			MESSAGES_URL,
			async ({ params, request }) => {
				const body = await request.json();
				mock.requests.push({
					authorization: request.headers.get('Authorization'),
					body,
					channelId: params.channelId,
				});

				const roleId = body.nonce;
				const count = mock.requests.filter(
					(sent) => sent.body.nonce === roleId,
				).length;
				if (
					shouldFail({
						count,
						roleId,
					})
				) {
					return new HttpResponse(null, {
						status,
					});
				}

				mock.acceptedRoleIds.push(roleId);
				return HttpResponse.json({
					id: '1',
				});
			},
		),
	);

	return mock;
}
