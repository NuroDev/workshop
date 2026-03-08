/**
 * TODO(@nurodev): Replace this with an import from the `waid` package once it's published.
 */

// oxlint-disable-next-line sort-keys
export const ListenerOpCodes = {
	Dispatch: 0,
	Hello: 1,
	Initialize: 2,
	Heartbeat: 3,
} as const;

export const ListenerDispatchType = {
	Error: 'ERROR',
	InitState: 'INIT_STATE',
	PresenceUpdate: 'PRESENCE_UPDATE',
};

interface DispatchPayload {
	d: unknown | null;
	op: typeof ListenerOpCodes.Dispatch;
	t:
		| typeof ListenerDispatchType.Error
		| typeof ListenerDispatchType.InitState
		| typeof ListenerDispatchType.PresenceUpdate;
}

interface HeartbeatPayload {
	d?: never;
	op: typeof ListenerOpCodes.Heartbeat;
}

interface HelloPayload {
	d: {
		heartbeatInterval: number;
	};
	op: typeof ListenerOpCodes.Hello;
}

interface InitializePayload {
	d: {
		subscribeToUserId: string;
	};
	op: typeof ListenerOpCodes.Initialize;
}

export type ListenerPayload =
	| DispatchPayload
	| HeartbeatPayload
	| HelloPayload
	| InitializePayload;
