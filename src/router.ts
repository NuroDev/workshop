import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';

const router = new Hono()
	.get(
		'/events',
		zValidator(
			'query',
			z.object({
				page: z.string().optional(),
			}),
		),
	)
	.get(
		'/matches',
		zValidator(
			'query',
			z.object({
				page: z.string().optional(),
			}),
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
		'/news',
		zValidator(
			'query',
			z.object({
				page: z.string().optional(),
			}),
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
