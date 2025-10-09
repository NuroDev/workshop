import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { hc } from 'hono/client';
import { z } from 'zod';

const mockVlr = new Hono()
	.get('/', (c) => c.html(''))
	.get(
		'/events',
		zValidator(
			'query',
			z.object({
				page: z.string().optional(),
			}),
		),
		(c) => c.html(''),
	)
	.get('/event/:id', (c) => c.html(''));

export const vlr = hc<typeof mockVlr>('https://www.vlr.gg');
