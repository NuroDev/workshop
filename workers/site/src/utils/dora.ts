import type { DoraPresenceData } from '@discord/listener';
import { env } from 'cloudflare:workers';

export const DORA_INSTANCE_NAME = 'default';

export async function fetchPresenceData(
	userId: string,
): Promise<DoraPresenceData | null> {
	try {
		const stub = env.DORA.getByName(DORA_INSTANCE_NAME);
		return await stub.getPresence(userId);
	} catch {
		return null;
	}
}
