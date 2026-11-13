import { z } from 'zod';

import { ActivitySchema, CustomStatusEmojiSchema } from '#/schemas/discord.ts';
import { ReadableStatusEnum, StatusEnum } from '#/schemas/utils.ts';

const AssetSchema = z.object({
	height: z.number().int().positive(),
	mimeType: z.string(),
	url: z.url(),
	width: z.number().int().positive(),
});

const DoraCustomStatusSchema = CustomStatusEmojiSchema.extend({
	asset: AssetSchema,
});

const DoraSpotifySchema = z.object({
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

const DoraStatusSchema = z.discriminatedUnion('code', [
	z.object({
		code: z.literal(StatusEnum.enum.dnd),
		message: z.literal(ReadableStatusEnum.dnd),
	}),
	z.object({
		code: z.literal(StatusEnum.enum.idle),
		message: z.literal(ReadableStatusEnum.idle),
	}),
	z.object({
		code: z.literal(StatusEnum.enum.offline),
		message: z.literal(ReadableStatusEnum.offline),
	}),
	z.object({
		code: z.literal(StatusEnum.enum.online),
		message: z.literal(ReadableStatusEnum.online),
	}),
]);

export const DoraUserSchema = z.object({
	avatar: AssetSchema.nullable(),
	id: z.string(),
	name: z.string().nullable(),
	username: z.string().nullable(),
});

export type DoraUser = z.infer<typeof DoraUserSchema>;

const DoraVSCodeSchema = z.object({
	file: z.string().nullable(),
	logo: AssetSchema,
	workspace: z.string().nullable(),
});

export const DoraPresenceDataSchema = z.object({
	activeOn: z.object({
		desktop: z.boolean(),
		mobile: z.boolean(),
		web: z.boolean(),
	}),
	activities: z.array(z.discriminatedUnion('type', [ActivitySchema.Unknown])),
	customStatus: DoraCustomStatusSchema.nullable(),
	spotify: DoraSpotifySchema.nullable(),
	status: DoraStatusSchema,
	user: DoraUserSchema,
	vscode: DoraVSCodeSchema.nullable(),
});

export type DoraPresenceData = z.infer<typeof DoraPresenceDataSchema>;
