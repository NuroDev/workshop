import { z } from 'zod';

import { ActivitySchema, CustomStatusEmojiSchema } from '#/schemas/discord.ts';
import { READABLE_STATUSES, StatusSchema } from '#/schemas/utils.ts';

const AssetSchema = z.object({
	height: z.number().int().positive(),
	mimeType: z.string(),
	url: z.url(),
	width: z.number().int().positive(),
});

const CustomStatusSchema = CustomStatusEmojiSchema.extend({
	asset: AssetSchema,
});

const SpotifySchema = z.object({
	album: z.string(),
	artist: z.string(),
	artwork: AssetSchema,
	song: z.string(),
	timestamps: z.object({
		end: z.iso.datetime(),
		start: z.iso.datetime(),
	}),
	trackId: z.string(),
});

const PresenceStatusSchema = z.discriminatedUnion('code', [
	z.object({
		code: z.literal(StatusSchema.enum.dnd),
		message: z.literal(READABLE_STATUSES.dnd),
	}),
	z.object({
		code: z.literal(StatusSchema.enum.idle),
		message: z.literal(READABLE_STATUSES.idle),
	}),
	z.object({
		code: z.literal(StatusSchema.enum.offline),
		message: z.literal(READABLE_STATUSES.offline),
	}),
	z.object({
		code: z.literal(StatusSchema.enum.online),
		message: z.literal(READABLE_STATUSES.online),
	}),
]);

export const RichPresenceUserSchema = z.object({
	avatar: AssetSchema.nullable(),
	id: z.string(),
	name: z.string().nullable(),
	username: z.string().nullable(),
});

export type RichPresenceUser = z.infer<typeof RichPresenceUserSchema>;

const VSCodeSchema = z.object({
	file: z.string().nullable(),
	logo: AssetSchema,
	workspace: z.string().nullable(),
});

export const RichPresenceDataSchema = z.object({
	activeOn: z.object({
		desktop: z.boolean(),
		mobile: z.boolean(),
		web: z.boolean(),
	}),
	activities: z.array(z.discriminatedUnion('type', [ActivitySchema.Unknown])),
	customStatus: CustomStatusSchema.nullable(),
	spotify: SpotifySchema.nullable(),
	status: PresenceStatusSchema,
	user: RichPresenceUserSchema,
	vscode: VSCodeSchema.nullable(),
});

export type RichPresenceData = z.infer<typeof RichPresenceDataSchema>;
