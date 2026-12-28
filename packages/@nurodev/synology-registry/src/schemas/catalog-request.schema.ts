import * as z from 'zod';

import type { Device } from '#/lib/package.ts';
import { resolveArchFamily } from '#/lib/platform.ts';

const DSM_7_FIRST_BUILD = 40_000;

const DsmNumberSchema = z.coerce.number().int().positive().optional().catch(undefined);

export const CatalogRequestSchema = z
	.object({
		arch: z.string().trim().min(1),
		build: DsmNumberSchema,
		major: DsmNumberSchema,
	})
	.transform(({ arch, build = 0, major }): Device => ({
		family: resolveArchFamily(arch),
		major: major ?? (build >= DSM_7_FIRST_BUILD ? 7 : 6),
		platform: arch,
	}));
