import { z } from 'zod';

export const ListenerOpCodes = {
	Dispatch: 0,
	Heartbeat: 3,
	Hello: 1,
	Initialize: 2,
} as const;

export const ListenerDispatchType = {
	Error: 'ERROR',
	InitState: 'INIT_STATE',
	PresenceUpdate: 'PRESENCE_UPDATE',
};

const DispatchPayloadSchema = z.object({
	d: z.unknown().nullable(),
	op: z.literal(ListenerOpCodes.Dispatch),
	t: z.enum([
		ListenerDispatchType.Error,
		ListenerDispatchType.InitState,
		ListenerDispatchType.PresenceUpdate,
	]),
});

const HeartbeatPayloadSchema = z.object({
	d: z.never().optional(),
	op: z.literal(ListenerOpCodes.Heartbeat),
});

const HelloPayloadSchema = z.object({
	d: z.object({
		heartbeatInterval: z.number().int().positive(),
	}),
	op: z.literal(ListenerOpCodes.Hello),
});

const InitializePayloadSchema = z.object({
	d: z.object({
		subscribeToUserId: z.string(),
	}),
	op: z.literal(ListenerOpCodes.Initialize),
});

const ListenerPayloadSchema = z.discriminatedUnion('op', [
	DispatchPayloadSchema,
	HeartbeatPayloadSchema,
	HelloPayloadSchema,
	InitializePayloadSchema,
]);

export type ListenerPayload = z.infer<typeof ListenerPayloadSchema>;

export const RawWebsocketPayloadSchema = z
	.string()
	.pipe(
		z
			.transform((str: string): unknown => JSON.parse(str))
			.pipe(ListenerPayloadSchema),
	);
