import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { db } from '~/db';
import { pdsInstance } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';
import { getUsageSummary } from '~/lib/billing';

/**
 * Get the current user's PDS usage summary (storage, tier, limits).
 */
export const getUsage = createServerFn({ method: 'GET' }).handler(async () => {
	const headers = getRequestHeaders();
	const auth = getAuth();
	const session = await auth.api.getSession({ headers });
	if (!session) return null;

	const instance = await db.client.query.pdsInstance.findFirst({
		where: eq(pdsInstance.userId, session.user.id),
	});
	if (!instance) return null;

	return getUsageSummary(instance.id);
});
