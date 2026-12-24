import { z } from 'zod';

export const ArtifactSchema = z.object({
	downloadUrl: z.url({
		protocol: /^https$/u,
	}),
	filename: z.string(),
	sha256: z.string().regex(/^[\da-f]{64}$/u),
	size: z.int().positive(),
});

export type Artifact = z.infer<typeof ArtifactSchema>;

export const ReleaseSchema = z.object({
	artifacts: z.array(ArtifactSchema),
	createdAt: z.iso.datetime(),
	// DSM allows only numbers in a package version.
	version: z.string().regex(/^\d+\.\d+\.\d+$/u),
});

export type Release = z.infer<typeof ReleaseSchema>;
