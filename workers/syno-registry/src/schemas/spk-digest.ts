import { z } from 'zod';

/**
 * The checksum and size in bytes that DSM verifies a downloaded `.spk` against.
 */
export const SpkDigestSchema = z.object({
	md5: z.string().regex(/^[\da-f]{32}$/u),
	size: z.int().nonnegative(),
});

export type SpkDigest = z.infer<typeof SpkDigestSchema>;
