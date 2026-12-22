import { z } from 'zod';

import type { Device } from '#/lib/package.ts';
import { resolveArchFamily } from '#/lib/platform.ts';

// The first build number of DSM 7.0.
const DSM_7_BUILD = 40_000;

// The protocol requires neither number, so an unreadable one counts as absent.
const DsmNumberSchema = z.coerce.number().int().positive().optional().catch(undefined);

/**
 * Parses the parameters of a catalog request into the {@link Device} that sent it.
 */
export const CatalogRequestSchema = z
	.object({
		arch: z.string().trim().min(1),
		build: DsmNumberSchema,
		major: DsmNumberSchema,
	})
	.transform(({ arch, build = 0, major }): Device => ({
		family: resolveArchFamily(arch),
		major: major ?? (build >= DSM_7_BUILD ? 7 : 6),
		platform: arch,
	}));
