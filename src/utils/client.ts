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
				region: z
					.enum([
						'all',
						'26', // Americas
						'27', // EMEA
						'28', // Pacific
						'24', // China
					])
					.optional(),
				tier: z
					.enum([
						'all',
						'60', // VCT
						'61', // VCL
						'62', // T3
						'63', // Game Changers
						'64', // Collegiate
						'67', // Offseason
					])
					.default('all'),
			}),
		),
	)
	.get('/event/:id');

export const vlr = hc<typeof mockVlr>('https://www.vlr.gg');
