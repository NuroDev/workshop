import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { hc } from 'hono/client';
import { z } from 'zod';

const mockVlr = new Hono()
	.get('/')
	.get(
		'/events',
		zValidator(
			'query',
			z.object({
				page: z.string().optional(),
			}),
		),
	)
	.get('/event/:id');

export const vlr = hc<typeof mockVlr>('https://www.vlr.gg');
