import { z } from 'zod';

/**
 * The Discord Gateway session that a restarted Durable Object resumes.
 */
export const SessionSchema = z.object({
	lastActiveAt: z.number(),
	lastSequence: z.number().nullable(),
	resumeUrl: z.url(),
	sessionId: z.string(),
});

export type Session = z.infer<typeof SessionSchema>;
