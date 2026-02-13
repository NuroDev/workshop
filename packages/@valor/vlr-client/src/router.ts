import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';

const matchesRouter = new Hono()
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
		'/:id/:slug',
		zValidator(
			'param',
			z.object({
				id: z.string(),
				slug: z.string(),
			}),
		),
	);

const router = new Hono().route('/', matchesRouter);

export type Router = typeof router;
