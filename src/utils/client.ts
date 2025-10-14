import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { hc } from 'hono/client';
import { z } from 'zod';

import { EventTierIdMap } from '~/parsers/events/tier';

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
					.default('all'),
				tier: z.enum(['all', ...Object.values(EventTierIdMap)]).default('all'),
			}),
		),
	)
	.get(
		'/event/:id',
		zValidator(
			'param',
			z.object({
				id: z.number(),
			}),
		),
	)
	.get(
		'/news',
		zValidator(
			'query',
			z.object({
				page: z.coerce.number().optional(),
			}),
		),
	)
	.get(
		'/:id/:slug',
		zValidator(
			'param',
			z.object({
				id: z.number(),
				slug: z.string(),
			}),
		),
	);

export const vlr = hc<typeof mockVlr>('https://www.vlr.gg');
