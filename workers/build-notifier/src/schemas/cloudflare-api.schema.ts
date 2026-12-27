import { z } from 'zod';

export const LogPageSchema = z.object({
	result: z.object({
		cursor: z.string(),
		lines: z.array(z.tuple([z.unknown(), z.string()])),
		truncated: z.boolean(),
	}),
});

export const PreviewSchema = z.object({
	result: z.object({
		urls: z.array(z.url()),
	}),
});

export const WorkerSchema = z.object({
	result: z.object({
		references: z.object({
			domains: z.array(
				z.object({
					hostname: z.string(),
				}),
			),
		}),
		subdomain: z.object({
			enabled: z.boolean(),
			url: z.string(),
		}),
	}),
});
