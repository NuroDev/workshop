import { safeJsonParse } from '@nurodev/workers-utils/json';
import {
	ActivityType,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import { z } from 'zod';

import { StatusSchema, UnixTimestampSchema } from '#/schemas/utils.ts';

/**
 * The emoji attached to a Discord custom status. A unicode emoji has only a name.
 */
export const CustomStatusEmojiSchema = z.object({
	animated: z.boolean().optional(),
	id: z.string().nullish(),
	name: z.string(),
});

const BaseActivitySchema = z.object({
	created_at: UnixTimestampSchema,
	session_id: z.string().optional(),
});

/**
 * The activity shapes a Discord presence update carries, keyed by kind.
 */
export const ActivitySchema = {
	CustomStatus: BaseActivitySchema.extend({
		emoji: CustomStatusEmojiSchema.optional(),
		id: z.literal('custom'),
		name: z.literal('Custom Status'),
		type: z.literal(ActivityType.Custom),
	}),
	Spotify: BaseActivitySchema.extend({
		assets: z.object({
			large_image: z.templateLiteral(['spotify:', z.string()]),
			large_text: z.string(),
		}),
		details: z.string(),
		flags: z.number(),
		id: z.literal('spotify:1'),
		name: z.literal('Spotify'),
		party: z.object({
			id: z.templateLiteral(['spotify:', z.string()]),
		}),
		state: z.string(),
		sync_id: z.string(),
		timestamps: z.object({
			end: UnixTimestampSchema,
			start: UnixTimestampSchema,
		}),
		type: z.literal(ActivityType.Listening),
	}),
	Unknown: BaseActivitySchema.extend({
		application_id: z.string().optional(),
		assets: z
			.object({
				large_image: z.string().optional(),
				large_text: z.string().optional(),
				large_url: z.url().optional(),
				small_image: z.string().optional(),
				small_text: z.string().optional(),
				small_url: z.url().optional(),
			})
			.optional(),
		details: z.string().nullish(),
		id: z.string(),
		name: z.string(),
		platform: z.string().optional(),
		state: z.string().nullish(),
		timestamps: z
			.object({
				end: UnixTimestampSchema.optional(),
				start: UnixTimestampSchema.optional(),
			})
			.optional(),
		type: z.union([
			z.literal(ActivityType.Competing),
			z.literal(ActivityType.Listening),
			z.literal(ActivityType.Playing),
			z.literal(ActivityType.Streaming),
			z.literal(ActivityType.Watching),
		]),
	}),
};

// Spotify comes first, so a Listening activity takes the Spotify shape only when it has
// every Spotify field, and is an ordinary activity otherwise.
const KnownActivitySchema = z.union([
	ActivitySchema.Spotify,
	ActivitySchema.CustomStatus,
	ActivitySchema.Unknown,
]);

const DispatchGuildCreateSchema = z.object({
	// Discord sends many more fields here, but most are not needed right now.
	d: z.object({
		id: z.string(),
	}),
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.GuildCreate),
});

/**
 * The data of a `GUILD_MEMBER_UPDATE` dispatch frame from the Discord gateway.
 */
export const GuildMemberUpdateDataSchema = z.object({
	// Discord sends many more fields here, but most are not needed right now.
	user: z.object({
		avatar: z.string().nullable(),
		global_name: z.string().nullable(),
		id: z.string(),
		username: z.string(),
	}),
});

/**
 * The data of a `GUILD_MEMBER_UPDATE` dispatch frame from the Discord gateway.
 */
export type GuildMemberUpdateData = z.infer<typeof GuildMemberUpdateDataSchema>;

const DispatchGuildUpdateSchema = z.object({
	d: GuildMemberUpdateDataSchema,
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.GuildMemberUpdate),
});

/**
 * The data of a `PRESENCE_UPDATE` dispatch frame from the Discord gateway.
 */
export const PresenceUpdateDataSchema = z.object({
	// An activity of no known shape is skipped on its own, so it cannot discard the rest
	// of the update.
	activities: z.array(z.unknown()).transform((activities) =>
		activities.flatMap((activity) => {
			const parsed = KnownActivitySchema.safeParse(activity);
			return parsed.success ? [parsed.data] : [];
		}),
	),
	client_status: z.object({
		desktop: StatusSchema.optional(),
		mobile: StatusSchema.optional(),
		web: StatusSchema.optional(),
	}),
	status: StatusSchema,
	user: z.object({
		id: z.string(),
	}),
});

/**
 * The data of a `PRESENCE_UPDATE` dispatch frame from the Discord gateway.
 */
export type PresenceUpdateData = z.infer<typeof PresenceUpdateDataSchema>;

/**
 * A `PRESENCE_UPDATE` dispatch frame from the Discord gateway.
 */
export const DispatchPresenceUpdateSchema = z.object({
	d: PresenceUpdateDataSchema,
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.PresenceUpdate),
});

const DispatchReadySchema = z.object({
	// Discord sends many more fields here, but most are not needed right now.
	d: z.object({
		_trace: z.array(z.string()),
		resume_gateway_url: z.url(),
		session_id: z.string(),
	}),
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.Ready),
});

const DispatchResumedSchema = z.object({
	d: z.object({
		_trace: z.array(z.string()),
	}),
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.Resumed),
});

/**
 * A dispatch frame for the gateway's consumer: every modelled dispatch other than `READY`
 * and `RESUMED`, which the gateway handles itself.
 */
export const GatewayDispatchSchema = z.discriminatedUnion('t', [
	DispatchGuildCreateSchema,
	DispatchGuildUpdateSchema,
	DispatchPresenceUpdateSchema,
]);

/**
 * A dispatch frame for the gateway's consumer: every modelled dispatch other than `READY`
 * and `RESUMED`, which the gateway handles itself.
 */
export type GatewayDispatch = z.infer<typeof GatewayDispatchSchema>;

const GatewayDispatchPayloadSchema = z.discriminatedUnion('t', [
	...GatewayDispatchSchema.options,
	DispatchReadySchema,
	DispatchResumedSchema,
]);

const GatewayHeartbeatPayloadSchema = z.object({
	d: z.number().nullable(),
	op: z.literal(GatewayOpcodes.Heartbeat),
	s: z.null(),
	t: z.null(),
});

const GatewayHeartbeatAcknowledgePayloadSchema = z.object({
	d: z.null(),
	op: z.literal(GatewayOpcodes.HeartbeatAck),
	s: z.null(),
	t: z.null(),
});

const GatewayHelloPayloadSchema = z.object({
	d: z.object({
		_trace: z.array(z.unknown()),
		heartbeat_interval: z.number().int().positive(),
	}),
	op: z.literal(GatewayOpcodes.Hello),
	s: z.null(),
	t: z.null(),
});

const GatewayInvalidSessionPayloadSchema = z.object({
	d: z.boolean(),
	op: z.literal(GatewayOpcodes.InvalidSession),
	s: z.null(),
	t: z.null(),
});

const GatewayReconnectPayloadSchema = z.object({
	op: z.literal(GatewayOpcodes.Reconnect),
	s: z.number().nullish(),
});

const GatewayPayloadSchema = z.discriminatedUnion('op', [
	GatewayDispatchPayloadSchema,
	GatewayHeartbeatPayloadSchema,
	GatewayHeartbeatAcknowledgePayloadSchema,
	GatewayHelloPayloadSchema,
	GatewayInvalidSessionPayloadSchema,
	GatewayReconnectPayloadSchema,
]);

/**
 * A raw gateway frame, as the JSON text the WebSocket receives, parsed into one of the
 * payloads this package models.
 */
export const RawGatewayPayloadSchema = z.string().pipe(
	z
		.transform((text: string, context) => {
			const parsed = safeJsonParse(text);
			if (parsed.isOk()) return parsed.value;

			context.issues.push({
				code: 'custom',
				input: text,
				message: parsed.error.message,
			});
			return z.NEVER;
		})
		.pipe(GatewayPayloadSchema),
);

/**
 * The response body of Discord's `GET /gateway` endpoint.
 */
export const GetGatewayResponseSchema = z.object({
	url: z.url(),
});

/**
 * The subset of a gateway frame that is shared by every opcode.
 *
 * `RawGatewayPayloadSchema` is a strict union of the frames this package models, so it
 * rejects the dispatch events Discord sends that are not handled. This schema reads a
 * frame's opcode, sequence and event name on its own, so a well-formed but unmodelled
 * frame can be told apart from a malformed one.
 */
const GatewayEnvelopeSchema = z.object({
	op: z.number().int(),
	s: z.number().nullish(),
	t: z.string().nullish(),
});

/**
 * The opcode, sequence and event name shared by every gateway frame.
 */
export type GatewayEnvelope = z.infer<typeof GatewayEnvelopeSchema>;

/**
 * Read the shared envelope of a raw gateway frame, or `null` when the frame is not a JSON
 * object with a numeric opcode.
 *
 * @param raw The data of a WebSocket message
 * @returns The frame's envelope, or `null`
 */
export function readGatewayEnvelope(raw: unknown): GatewayEnvelope | null {
	if (typeof raw !== 'string') return null;

	return safeJsonParse(raw, GatewayEnvelopeSchema).unwrapOr(null);
}
