import { safeJsonParse } from '@nurodev/workers-utils/json';
import * as z from 'zod';

import { StatusSchema, UnixMillisecondsSchema } from '#/schemas/utils.schema.ts';
import {
	ActivityType,
	GatewayDispatchEvents,
	GatewayOpcodes,
} from '#/utils/discord-enums.ts';

export const CustomStatusEmojiSchema = z.object({
	animated: z.boolean().optional(),
	id: z.string().nullish(),
	name: z.string(),
});

const BaseActivitySchema = z.object({
	created_at: UnixMillisecondsSchema,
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
			end: UnixMillisecondsSchema,
			start: UnixMillisecondsSchema,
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
				end: UnixMillisecondsSchema.optional(),
				start: UnixMillisecondsSchema.optional(),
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

const KnownActivitySchema = z.union([
	ActivitySchema.Spotify,
	ActivitySchema.CustomStatus,
	ActivitySchema.Unknown,
]);

// Workers RPC types a value with `unknown` fields as `never`, so the output type names only
// the user ID.
const UnparsedGuildEntrySchema = z
	.looseObject({
		user: z.looseObject({
			id: z.string(),
		}),
	})
	.transform((entry): { user: { id: string } } => entry);

const UnparsedGuildEntriesSchema = z
	.array(z.unknown())
	.transform((entries) =>
		entries.flatMap((entry) => {
			const parsed = UnparsedGuildEntrySchema.safeParse(entry);
			return parsed.success ? [parsed.data] : [];
		}),
	)
	.default([]);

const GuildCreateDataSchema = z.object({
	id: z.string(),
	members: UnparsedGuildEntriesSchema,
	presences: UnparsedGuildEntriesSchema,
});

export type GuildCreateData = z.infer<typeof GuildCreateDataSchema>;

const DispatchGuildCreateSchema = z.object({
	d: GuildCreateDataSchema,
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.GuildCreate),
});

export const GuildMemberUpdateDataSchema = z.object({
	user: z.object({
		avatar: z.string().nullable(),
		global_name: z.string().nullable(),
		id: z.string(),
		username: z.string(),
	}),
});

export type GuildMemberUpdateData = z.infer<typeof GuildMemberUpdateDataSchema>;

const DispatchGuildMemberUpdateSchema = z.object({
	d: GuildMemberUpdateDataSchema,
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.GuildMemberUpdate),
});

export const PresenceUpdateDataSchema = z.object({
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

export type PresenceUpdateData = z.infer<typeof PresenceUpdateDataSchema>;

export const DispatchPresenceUpdateSchema = z.object({
	d: PresenceUpdateDataSchema,
	op: z.literal(GatewayOpcodes.Dispatch),
	s: z.number(),
	t: z.literal(GatewayDispatchEvents.PresenceUpdate),
});

const DispatchReadySchema = z.object({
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

export const GatewayDispatchSchema = z.discriminatedUnion('t', [
	DispatchGuildCreateSchema,
	DispatchGuildMemberUpdateSchema,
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

export const GetGatewayResponseSchema = z.object({
	url: z.url(),
});

const GatewayEnvelopeSchema = z.object({
	op: z.number().int(),
	s: z.number().nullish(),
	t: z.string().nullish(),
});

export type GatewayEnvelope = z.infer<typeof GatewayEnvelopeSchema>;

/**
 * Read the shared envelope of a raw gateway frame, or `null` when the frame is not a JSON
 * object with a numeric opcode.
 */
export function readGatewayEnvelope(raw: unknown): GatewayEnvelope | null {
	if (typeof raw !== 'string') return null;

	return safeJsonParse(raw, GatewayEnvelopeSchema).unwrapOr(null);
}
