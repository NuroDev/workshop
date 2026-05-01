import { DEFAULT_GATEWAY_ENDPOINT, DISCORD_API_GATEWAY_URL } from '~/utils/constants';

/**
 * Retrieves the Discord gateway URL from the official Discord API endpoint.
 *
 * @description Attempts to fetch the gateway URL by making a request to `https://discord.com/api/gateway`.
 * If the request fails or the response is invalid, a default gateway endpoint is returned.
 *
 * @returns {Promise<string>} The Discord gateway URL as a string.
 */
export async function getGatewayUrl(): Promise<string> {
	try {
		const response = await fetch(DISCORD_API_GATEWAY_URL);
		if (!response.ok) throw new Error('Failed to fetch gateway URL');

		const json = await response.json<object>();
		if (!('url' in json) || typeof json.url !== 'string')
			throw new Error('Invalid gateway URL response');

		return json.url;
	} catch (error) {
		console.warn('Failed to fetch gateway URL, using default endpoint.', error);
		return DEFAULT_GATEWAY_ENDPOINT;
	}
}
