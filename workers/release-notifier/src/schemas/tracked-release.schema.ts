import { z } from 'zod';

import { StagedReleaseSchema } from '#/schemas/staged-release.schema.ts';

const TrackedReleaseSchema = z.object({
	phase: z.enum(['awaiting-outcome', 'staged']),
	release: StagedReleaseSchema,
});

export type TrackedRelease = z.infer<typeof TrackedReleaseSchema>;

export const TrackedReleasesSchema = z.array(TrackedReleaseSchema);
