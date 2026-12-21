import { z } from 'zod';

import { ActivitySchema } from '#/schemas/discord.ts';
import { ReadableStatusEnum, StatusSchema } from '#/schemas/utils.ts';

const AssetSchema = z.object({
	height: z.number().int().positive(),
	mimeType: z.string(),
	url: z.url(),
	width: z.number().int().positive(),
});

const CustomStatusSchema = z.object({
	animated: z.boolean(),
	asset: AssetSchema,
	id: z.string(),
	name: z.string(),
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
		message: z.literal(ReadableStatusEnum.dnd),
	}),
	z.object({
		code: z.literal(StatusSchema.enum.idle),
		message: z.literal(ReadableStatusEnum.idle),
	}),
	z.object({
		code: z.literal(StatusSchema.enum.offline),
		message: z.literal(ReadableStatusEnum.offline),
	}),
	z.object({
		code: z.literal(StatusSchema.enum.online),
		message: z.literal(ReadableStatusEnum.online),
	}),
]);

/**
 * The Discord user a presence belongs to.
 */
export const PresenceUserSchema = z.object({
	avatar: AssetSchema.nullable(),
	id: z.string(),
	name: z.string().nullable(),
	username: z.string().nullable(),
});

/**
 * The Discord user a presence belongs to.
 */
export type PresenceUser = z.infer<typeof PresenceUserSchema>;

const VSCodeSchema = z.object({
	file: z.string().nullable(),
	logo: AssetSchema,
	workspace: z.string().nullable(),
});

/**
 * A Discord user's rich presence, in the shape this package sends to its clients.
 */
export const PresenceSchema = z.object({
	activeOn: z.object({
		desktop: z.boolean(),
		mobile: z.boolean(),
		web: z.boolean(),
	}),
	activities: z.array(z.discriminatedUnion('type', [ActivitySchema.Unknown])),
	customStatus: CustomStatusSchema.nullable(),
	spotify: SpotifySchema.nullable(),
	status: PresenceStatusSchema,
	user: PresenceUserSchema,
	vscode: VSCodeSchema.nullable(),
});

/**
 * A Discord user's rich presence, in the shape this package sends to its clients.
 */
export type Presence = z.infer<typeof PresenceSchema>;
