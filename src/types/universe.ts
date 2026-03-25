export interface Meteor {
	animationDelay: number;
	animationDuration: number;
	id: string;
	left: number;
	top: number;
}

export interface MeteorWave {
	meteors: Array<Meteor>;
	timestamp: number;
}

export const UniverseOpCode = {
	Heartbeat: 1,
	Hello: 0,
	MeteorWave: 2,
} as const;

export interface HelloPayload {
	d: {
		heartbeatInterval: number;
		wave: MeteorWave | null;
	};
	op: typeof UniverseOpCode.Hello;
}

export interface HeartbeatPayload {
	op: typeof UniverseOpCode.Heartbeat;
}

export interface MeteorWavePayload {
	d: MeteorWave;
	op: typeof UniverseOpCode.MeteorWave;
}

export type UniversePayload = HeartbeatPayload | HelloPayload | MeteorWavePayload;
