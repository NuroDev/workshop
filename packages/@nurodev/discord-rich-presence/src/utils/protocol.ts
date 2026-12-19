export const RichPresenceOpCodes = {
	Dispatch: 0,
	Heartbeat: 3,
	Hello: 1,
	Initialize: 2,
} as const satisfies Record<string, number>;

export const RichPresenceDispatchType = {
	Error: 'ERROR',
	InitState: 'INIT_STATE',
	PresenceUpdate: 'PRESENCE_UPDATE',
} as const satisfies Record<string, string>;
