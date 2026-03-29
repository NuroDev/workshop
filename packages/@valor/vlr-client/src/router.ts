import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';

const router = new Hono()
	.get(
		'/events',
		zValidator(
			'query',
			z
				.object({
					page: z.string().optional(),
					region: z.string().optional(),
					tier: z.string().optional(),
				})
				.optional(),
		),
	)
	.get(
		'/event/:id/:slug',
		zValidator(
			'param',
			z.object({
				id: z.string(),
				slug: z.string(),
			}),
		),
	)
	.get(
		'/matches',
		zValidator(
			'query',
			z
				.object({
					page: z.string().optional(),
				})
				.optional(),
		),
	)
	.get(
		'/matches/results',
		zValidator(
			'query',
			z.object({
				page: z.string().optional(),
			}),
		),
	)
	.get(
		'/:id',
		zValidator(
			'param',
			z.object({
				id: z.string(),
			}),
		),
	)
	.get(
		'/:id/:slug',
		zValidator(
			'param',
			z.object({
				id: z.string(),
				slug: z.string(),
			}),
		),
	);

export type Router = typeof router;
