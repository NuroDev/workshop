import { z } from 'zod';

import { JsonStringSchema } from '#/schemas/utils.ts';
import { RichPresenceDispatchType, RichPresenceOpCodes } from '#/utils/protocol.ts';

export { RichPresenceDispatchType, RichPresenceOpCodes } from '#/utils/protocol.ts';

const DispatchPayloadSchema = z.object({
	d: z.unknown().nullable(),
	op: z.literal(RichPresenceOpCodes.Dispatch),
	t: z.enum([
		RichPresenceDispatchType.Error,
		RichPresenceDispatchType.InitState,
		RichPresenceDispatchType.PresenceUpdate,
	]),
});

const HeartbeatPayloadSchema = z.object({
	d: z.never().optional(),
	op: z.literal(RichPresenceOpCodes.Heartbeat),
});

const HelloPayloadSchema = z.object({
	d: z.object({
		heartbeatInterval: z.number().int().positive(),
	}),
	op: z.literal(RichPresenceOpCodes.Hello),
});

const InitializePayloadSchema = z.object({
	d: z.object({
		subscribeToUserId: z.string(),
	}),
	op: z.literal(RichPresenceOpCodes.Initialize),
});

const RichPresencePayloadSchema = z.discriminatedUnion('op', [
	DispatchPayloadSchema,
	HeartbeatPayloadSchema,
	HelloPayloadSchema,
	InitializePayloadSchema,
]);

export type RichPresencePayload = z.infer<typeof RichPresencePayloadSchema>;

export const RawWebsocketPayloadSchema = JsonStringSchema.pipe(RichPresencePayloadSchema);

/**
 * State the Durable Object attaches to each client WebSocket, so it survives hibernation.
 */
export const SocketAttachmentSchema = z.object({
	connectedAt: z.number(),
	connectionId: z.string(),
	subscribedUserId: z.string().optional(),
});

export type SocketAttachment = z.infer<typeof SocketAttachmentSchema>;
