import type { DoraPresenceData } from '@discord/listener';
import { exports } from 'cloudflare:workers';

export const DORA_INSTANCE_NAME = 'default';

/**
 * Fetches a user's Discord presence from the Dora Durable Object.
 *
 * @param userId - The Discord user ID to look up presence for.
 *
 * @returns The user's presence data, or `null` if the lookup fails.
 */
export async function fetchPresenceData(
	userId: string,
): Promise<DoraPresenceData | null> {
	try {
		const stub = exports.Dora.getByName(DORA_INSTANCE_NAME);
		return await stub.getPresence(userId);
	} catch {
		return null;
	}
}
