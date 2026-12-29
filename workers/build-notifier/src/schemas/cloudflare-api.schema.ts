import { z } from 'zod';

const LogLinesSchema = z.array(z.tuple([z.unknown(), z.string()]));

export const LogPageSchema = z.object({
	result: z.discriminatedUnion('truncated', [
		z.object({
			cursor: z.string(),
			lines: LogLinesSchema,
			truncated: z.literal(true),
		}),
		z.object({
			lines: LogLinesSchema,
			truncated: z.literal(false),
		}),
	]),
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
