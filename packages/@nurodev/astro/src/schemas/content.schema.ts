import { z } from 'astro/zod';

import { icons } from '#/icons.ts';

const IconSchema = z.enum(Object.keys(icons));

export const EventSchema = z.strictObject({
	$schema: z.string().optional(),
	date: z.coerce.date(),
	hidden: z.boolean().default(false),
	icon: IconSchema,
	title: z.string(),
	url: z.url().optional(),
});

export const PostSchema = z.strictObject({
	archived: z.boolean().default(false),
	description: z.string(),
	draft: z.boolean().default(false),
	icon: IconSchema,
	publishedAt: z.coerce.date(),
	title: z.string(),
});

export const SocialLinkSchema = z.strictObject({
	$schema: z.string().optional(),
	icon: IconSchema,
	name: z.string(),
	url: z.url(),
});
