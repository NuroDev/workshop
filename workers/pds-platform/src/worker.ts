import 'reflect-metadata';

import fetchHandler from '@tanstack/react-start/server-entry';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';

import { db } from '~/db';
import { pdsDomain, pdsInstance } from '~/db/schema';
import { scheduledHandler } from '~/scheduled';

export { ApiWorker } from '~/api';

// TODO(@nuro): Replace with actual platform hostname once decided
const PLATFORM_HOSTNAME = 'pds-platform.example.com';

/**
 * Look up the dispatch script name for a given hostname.
 * Queries the pds_domain table joined with pds_instance.
 */
async function resolveHostnameToScript(
	hostname: string,
): Promise<string | null> {
	const result = await db.client
		.select({ dispatchScriptName: pdsInstance.dispatchScriptName })
		.from(pdsDomain)
		.innerJoin(pdsInstance, eq(pdsDomain.pdsInstanceId, pdsInstance.id))
		.where(eq(pdsDomain.domain, hostname))
		.limit(1);

	if (result.length === 0) return null;
	return result[0].dispatchScriptName;
}

export default {
	fetch: async (request) => {
		const url = new URL(request.url);
		const hostname = url.hostname;

		// Dashboard traffic: requests to the main platform domain
		if (hostname === PLATFORM_HOSTNAME || hostname === 'localhost') {
			return fetchHandler.fetch(request);
		}

		// PDS traffic: subdomains or custom domains -> dispatch to user worker
		const scriptName = await resolveHostnameToScript(hostname);
		if (!scriptName) {
			return new Response(
				JSON.stringify({ error: 'PDS not found' }),
				{
					headers: { 'Content-Type': 'application/json' },
					status: 404,
				},
			);
		}

		const userWorker = env.PDS_DISPATCH.get(scriptName);
		return userWorker.fetch(request);
	},
	scheduled: scheduledHandler.scheduled,
} satisfies ExportedHandler<Env>;
