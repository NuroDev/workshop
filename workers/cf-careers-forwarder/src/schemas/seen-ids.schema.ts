import { z } from 'zod';

export const SeenIdsSchema = z.array(z.string());

export type SeenIds = z.infer<typeof SeenIdsSchema>;
