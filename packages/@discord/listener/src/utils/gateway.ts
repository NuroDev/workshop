import { safeFetch } from '@result/fetch';
import { z } from 'zod';

import { DEFAULT_GATEWAY_ENDPOINT, DISCORD_API_GATEWAY_URL } from '#/utils/constants.ts';

const GatewayResponse = z.object({
	url: z.string(),
});

/**
 * Retrieves the Discord gateway URL from the official Discord API endpoint.
 *
 * @description Attempts to fetch the gateway URL by making a request to `https://discord.com/api/gateway`.
 * If the request fails or the response is invalid, a default gateway endpoint is returned.
 *
 * @returns {Promise<string>} The Discord gateway URL as a string.
 */
export async function getGatewayUrl(): Promise<string> {
	const result = await safeFetch(DISCORD_API_GATEWAY_URL, {
		schema: GatewayResponse,
		timeout: 5_000,
	});
	if (result.isOk()) return result.value.url;

	console.warn('Failed to fetch gateway URL, using default endpoint.', result.error);
	return DEFAULT_GATEWAY_ENDPOINT;
}
