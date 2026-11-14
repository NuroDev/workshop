import { safeFetch } from '@result/fetch';
import { Result } from 'better-result';
import { z } from 'zod';

export const SPK_BASE_URL = 'https://pkgs.tailscale.com/stable/';

const PACKAGES_URL = `${SPK_BASE_URL}?mode=json`;

const USER_AGENT = 'syno-registry (Cloudflare Worker)';

/**
 * Tailscale's release index. Only `SPKs` is modelled: a map of DSM major
 * version (`dsm6`, `dsm7`) to architecture to SPK filename. Every other key
 * describes a platform this registry does not serve.
 */
const TailscalePackagesSchema = z.object({
	SPKs: z.record(z.string(), z.record(z.string(), z.string())),
});

export type SynologyPackageIndex = z.infer<typeof TailscalePackagesSchema>['SPKs'];

/**
 * Reads the Synology section of Tailscale's release index.
 *
 * Returns a {@link Result} so the caller can answer Package Center with a 502
 * rather than an empty catalog: an empty catalog reads as "Tailscale was
 * removed" and would silently hide an installed package's updates.
 */
export async function fetchSynologyPackages(): Promise<
	Result<SynologyPackageIndex, Error>
> {
	const result = await safeFetch(PACKAGES_URL, {
		headers: {
			Accept: 'application/json',
			'User-Agent': USER_AGENT,
		},
		schema: TailscalePackagesSchema,
		timeout: 10_000,
	});
	if (result.isErr())
		return Result.err(
			new Error(`Tailscale package index fetch failed: ${result.error.message}`, {
				cause: result.error,
			}),
		);

	return Result.ok(result.value.SPKs);
}
