import { z } from 'zod';

import { InteractionType } from '#/lib/discord-enums.ts';

export const IGNORE_ID_PREFIX = 'ignore:';

const RoleEmbedSchema = z.object({
	fields: z.array(
		z.object({
			inline: z.boolean(),
			name: z.string(),
			value: z.string(),
		}),
	),
	title: z.string(),
	url: z.url(),
});

export type RoleEmbed = z.infer<typeof RoleEmbedSchema>;

const PingSchema = z.object({
	type: z.literal(InteractionType.Ping),
});

const IgnoreClickSchema = z.object({
	data: z.object({
		custom_id: z.string().startsWith(IGNORE_ID_PREFIX),
	}),
	message: z.object({
		embeds: z.tuple([RoleEmbedSchema]),
	}),
	type: z.literal(InteractionType.MessageComponent),
});

export const InteractionSchema = z.discriminatedUnion('type', [
	PingSchema,
	IgnoreClickSchema,
]);
