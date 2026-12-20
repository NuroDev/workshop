import { safeFetch } from '@nurodev/workers-utils/fetch';

import { GetGatewayResponseSchema } from '#/schemas/discord.ts';

const DISCORD_API_GATEWAY_URL = 'https://discord.com/api/gateway';

const DEFAULT_GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';

/**
 * Gets the URL to open a Discord Gateway connection on, from Discord's `GET /gateway`
 * endpoint.
 *
 * It never fails: when the request fails or the response is malformed, it resolves to
 * Discord's default gateway URL.
 *
 * @returns The gateway URL
 */
export async function getGatewayUrl(): Promise<string> {
	const result = await safeFetch(DISCORD_API_GATEWAY_URL, {
		schema: GetGatewayResponseSchema,
	});

	return result.map(({ url }) => url).unwrapOr(DEFAULT_GATEWAY_URL);
}
