import { z } from 'zod';

/**
 * Tailscale's release index, read only for its Synology packages: DSM version (`dsm7`) to
 * arch to `.spk` filename. Each level is a `Map`, so an untrusted arch such as
 * `constructor` finds nothing.
 */
export const PackageIndexSchema = z.object({
	SPKs: z
		.record(
			z.string(),
			z
				.record(z.string(), z.string())
				.transform((filenames) => new Map(Object.entries(filenames))),
		)
		.transform((versions) => new Map(Object.entries(versions))),
});
