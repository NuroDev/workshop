import { z } from 'zod';

export const StagedReleaseSchema = z.object({
	actor: z.string(),
	actorType: z.string().optional(),
	createdAt: z.string(),
	id: z.string(),
	packageName: z.string(),
	shasum: z.string().optional(),
	status: z.string(),
	tag: z.string(),
	version: z.string(),
});

export type StagedRelease = z.infer<typeof StagedReleaseSchema>;

export const StagedPageSchema = z.object({
	items: z.array(StagedReleaseSchema),
	total: z.int(),
});
