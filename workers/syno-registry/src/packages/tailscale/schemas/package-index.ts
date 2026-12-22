import { z } from 'zod';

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
