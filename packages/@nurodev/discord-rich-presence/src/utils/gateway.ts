import { z } from 'zod';

import { DEFAULT_GATEWAY_ENDPOINT, DISCORD_API_GATEWAY_URL } from '#/utils/constants.ts';
import { fetchBody } from '#/utils/fetch.ts';
import { log } from '#/utils/log.ts';

const GatewayResponseSchema = z.object({
	url: z.string(),
});

/**
 * Retrieves the Discord gateway URL from the official Discord API endpoint.
 *
 * Fetches `https://discord.com/api/gateway`. If the request fails or the response is
 * invalid, the default gateway endpoint is returned.
 *
 * @returns The Discord gateway URL
 */
export async function getGatewayUrl(): Promise<string> {
	const body = await fetchBody(DISCORD_API_GATEWAY_URL, async (response) =>
		response.json(),
	);
	const gateway = GatewayResponseSchema.safeParse(body.unwrapOr(undefined));
	if (gateway.success) return gateway.data.url;

	log.warn(
		'Failed to fetch gateway URL, using default endpoint.',
		body.isErr() ? body.error : gateway.error,
	);
	return DEFAULT_GATEWAY_ENDPOINT;
}
