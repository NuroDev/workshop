import 'reflect-metadata';

import fetchHandler from '@tanstack/react-start/server-entry';
import { eq } from 'drizzle-orm';

import { db } from '~/db';
import { pdsDomain, pdsInstance } from '~/db/schema';
import { getPdsWorkerFetcher } from '~/lib/dispatch';
import { scheduledHandler } from '~/scheduled';

export { ApiWorker } from '~/api';

// TODO(@nuro): Replace with actual platform hostname once decided
const PLATFORM_HOSTNAME = 'pds-platform.example.com';

interface HostnameLookupResult {
	dispatchScriptName: string;
	envVars: Record<string, string>;
}

/**
 * Look up the dispatch script name and env vars for a given hostname.
 * Queries the pds_domain table joined with pds_instance.
 */
async function resolveHostname(
	hostname: string,
): Promise<HostnameLookupResult | null> {
	const result = await db.client
		.select({
			dataLocation: pdsInstance.dataLocation,
			did: pdsInstance.did,
			dispatchScriptName: pdsInstance.dispatchScriptName,
			handle: pdsInstance.handle,
			pdsHostname: pdsInstance.pdsHostname,
			signingKeyPublic: pdsInstance.signingKeyPublic,
		})
		.from(pdsDomain)
		.innerJoin(pdsInstance, eq(pdsDomain.pdsInstanceId, pdsInstance.id))
		.where(eq(pdsDomain.domain, hostname))
		.limit(1);

	if (result.length === 0) return null;

	const row = result[0];
	return {
		dispatchScriptName: row.dispatchScriptName,
		envVars: {
			DATA_LOCATION: row.dataLocation,
			DID: row.did,
			HANDLE: row.handle,
			INITIAL_ACTIVE: 'true',
			PDS_HOSTNAME: row.pdsHostname,
			SIGNING_KEY_PUBLIC: row.signingKeyPublic,
		},
	};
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
		const resolved = await resolveHostname(hostname);
		if (!resolved) {
			return new Response(JSON.stringify({ error: 'PDS not found' }), {
				headers: { 'Content-Type': 'application/json' },
				status: 404,
			});
		}

		const fetcher = await getPdsWorkerFetcher(
			resolved.dispatchScriptName,
			resolved.envVars,
		);
		return fetcher.fetch(request);
	},
	scheduled: scheduledHandler.scheduled,
} satisfies ExportedHandler<Env>;
