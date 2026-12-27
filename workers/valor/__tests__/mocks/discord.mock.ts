import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

const API_URL = 'https://discord.com/api/v10';
const FORUM_ID = '123456789';
const TAGS = ['Pacific', 'kickoff', 'VCT', 'Live', 'Completed'];

export const THREAD_ID = '555';

interface DiscordRequest {
	body: unknown;
	request: string;
	text: string;
}

/**
 * Records every write to Discord, and answers it like a forum whose tags have the ids
 * `tag-0` and up.
 */
export function mockDiscord(
	isDown: (request: string) => boolean = () => false,
): Array<DiscordRequest> {
	const requests: Array<DiscordRequest> = [];

	server.use(
		http.get(`${API_URL}/channels/${FORUM_ID}`, () =>
			isDown(`GET /${FORUM_ID}`)
				? new HttpResponse(null, {
						status: 500,
					})
				: HttpResponse.json({
						available_tags: TAGS.map((name, index) => ({
							id: `tag-${index}`,
							name,
						})),
					}),
		),
		http.all(`${API_URL}/channels/*`, async ({ request }) => {
			const name = `${request.method} ${request.url.replace(`${API_URL}/channels`, '')}`;
			if (request.headers.get('Authorization') !== 'Bot test-token') {
				return new HttpResponse(null, {
					status: 401,
				});
			}
			if (isDown(name)) {
				return new HttpResponse(null, {
					status: 500,
				});
			}

			const text = await request.text();
			requests.push({
				body: JSON.parse(text),
				request: name,
				text,
			});
			return HttpResponse.json({
				id: THREAD_ID,
			});
		}),
	);

	return requests;
}
