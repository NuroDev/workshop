import { z } from 'astro/zod';

export const EventSchema = z.strictObject({
	$schema: z.string().optional(),
	date: z.coerce.date(),
	hidden: z.boolean().default(false),
	icon: z.string(),
	title: z.string(),
	url: z.url().optional(),
});

export const PostSchema = z.strictObject({
	archived: z.boolean().default(false),
	description: z.string(),
	draft: z.boolean().default(false),
	icon: z.string(),
	publishedAt: z.coerce.date(),
	title: z.string(),
});

export const SocialLinkSchema = z.strictObject({
	$schema: z.string().optional(),
	icon: z.string(),
	name: z.string(),
	url: z.url(),
});
