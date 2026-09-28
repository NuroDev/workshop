import {
	ActivityType,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from 'discord-api-types/v10';
import { z } from 'zod';
import { StatusEnum, UnixTimestampSchema } from '~/schemas/utils';

export const CustomStatusEmojiSchema = z.object({
	animated: z.boolean(),
	id: z.string(),
	name: z.string(),
});

const BaseActivitySchema = z.object({
	created_at: UnixTimestampSchema,
	session_id: z.string().optional(),
});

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
		timestamps: z.object({
			end: UnixTimestampSchema.optional(),
			start: UnixTimestampSchema.optional(),
		}),
		type: z.union([
			z.literal(ActivityType.Competing),
			z.literal(ActivityType.Playing),
			z.literal(ActivityType.Streaming),
			z.literal(ActivityType.Watching),
		]),
	}),
};

const DispatchGuildCreateSchema = z.object({
	// Note: There is a LOT more data available here but we don't need most of it right now.
	d: z.object({
		id: z.string(),
	}),
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.GuildCreate),
});

const DispatchGuildUpdateSchema = z.object({
	// Note: There is a LOT more data available here but we don't need most of it right now.
	d: z.object({
		user: z.object({
			avatar: z.string().nullable(),
			global_name: z.string().nullable(),
			id: z.string(),
			username: z.string(),
		}),
	}),
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.GuildMemberUpdate),
});

export const DispatchPresenceUpdateSchema = z.object({
	d: z.object({
		activities: z.array(
			z.discriminatedUnion('type', [
				ActivitySchema.CustomStatus,
				ActivitySchema.Spotify,
				ActivitySchema.Unknown,
			]),
		),
		client_status: z.object({
			desktop: StatusEnum.optional(),
			mobile: StatusEnum.optional(),
			web: StatusEnum.optional(),
		}),
		status: StatusEnum,
		user: z.object({
			id: z.string(),
		}),
	}),
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.PresenceUpdate),
});

const DispatchReadySchema = z.object({
	// Note: There is a LOT more data available here but we don't need most of it right now.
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

const GatewayDispatchPayloadSchema = z.discriminatedUnion('t', [
	DispatchGuildCreateSchema,
	DispatchGuildUpdateSchema,
	DispatchPresenceUpdateSchema,
	DispatchReadySchema,
	DispatchResumedSchema,
]);

/**
 * The dispatch events this listener models, kept in step with
 * `GatewayDispatchPayloadSchema`.
 *
 * The subscribed intents (`Guilds | GuildMembers | GuildPresences`) make Discord
 * send many more dispatch types than the ones `onDispatch` reacts to, so the
 * strict union rejecting an unmodelled `t` is expected rather than an error.
 */
export const ModelledGatewayDispatchEvents = [
	GatewayDispatchEvents.GuildCreate,
	GatewayDispatchEvents.GuildMemberUpdate,
	GatewayDispatchEvents.PresenceUpdate,
	GatewayDispatchEvents.Ready,
	GatewayDispatchEvents.Resumed,
] as const;

export type ModelledGatewayDispatchEvent = (typeof ModelledGatewayDispatchEvents)[number];

/**
 * Whether `type` is a dispatch event this listener models.
 */
export function isModelledGatewayDispatchEvent(
	type: string,
): type is ModelledGatewayDispatchEvent {
	return (ModelledGatewayDispatchEvents as ReadonlyArray<string>).includes(type);
}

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
	d: z.literal(false),
	op: z.literal(GatewayOpcodes.InvalidSession),
	s: z.null(),
	t: z.null(),
});

const GatewayReconnectPayloadSchema = z.object({
	op: z.literal(GatewayOpcodes.Reconnect),
	s: z.number(),
});

const GatewayPayloadSchema = z.discriminatedUnion('op', [
	GatewayDispatchPayloadSchema,
	GatewayHeartbeatPayloadSchema,
	GatewayHeartbeatAcknowledgePayloadSchema,
	GatewayHelloPayloadSchema,
	GatewayInvalidSessionPayloadSchema,
	GatewayReconnectPayloadSchema,
]);

export const RawGatewayPayloadSchema = z
	.string()
	.pipe(z.transform((str: string) => JSON.parse(str)).pipe(GatewayPayloadSchema));

/**
 * The subset of a gateway frame that is shared by every opcode.
 *
 * `RawGatewayPayloadSchema` is a strict union of the frames this listener
 * models, so it rejects the dispatch events Discord sends that `onDispatch`
 * does not handle. This schema reads a frame's opcode, sequence and event name
 * on its own, so a well-formed but unmodelled frame can be told apart from a
 * malformed one.
 */
const GatewayEnvelopeSchema = z.object({
	op: z.number().int(),
	s: z.number().nullable(),
	t: z.string().nullable(),
});

export type GatewayEnvelope = z.infer<typeof GatewayEnvelopeSchema>;

/**
 * Read the shared envelope of a raw gateway frame, or `null` when the frame is
 * not a JSON object with a numeric opcode.
 */
export function readGatewayEnvelope(raw: unknown): GatewayEnvelope | null {
	if (typeof raw !== 'string') return null;

	try {
		const result = GatewayEnvelopeSchema.safeParse(JSON.parse(raw));
		return result.success ? result.data : null;
	} catch {
		return null;
	}
}
