import { z } from 'zod';

export const RoomCodeSchema = z.string().regex(/^[A-HJ-NP-Z2-9]{5}$/);
export const PlayerNameSchema = z.string().trim().min(1).max(16);
export const PhaseSchema = z.enum(['countdown', 'lobby', 'playing', 'round-end']);

export const PlayerInputSchema = z.object({
	fire: z.boolean(),
	forward: z.boolean(),
	left: z.boolean(),
	reverse: z.boolean(),
	right: z.boolean(),
});

export const ClientMessageSchema = z.discriminatedUnion('type', [
	z.object({ input: PlayerInputSchema, type: z.literal('input') }),
	z.object({ type: z.literal('ping') }),
]);

export const MazeSchema = z.object({
	cols: z.number().int().positive(),
	// hWalls[r][c]: wall segment above cell (c, r); rows+1 x cols, 0 | 1
	hWalls: z.array(z.array(z.union([z.literal(0), z.literal(1)]))),
	rows: z.number().int().positive(),
	seed: z.number().int(),
	// vWalls[r][c]: wall segment left of cell (c, r); rows x cols+1, 0 | 1
	vWalls: z.array(z.array(z.union([z.literal(0), z.literal(1)]))),
});

export const TankSnapshotSchema = z.object({
	alive: z.boolean(),
	heading: z.number(), // radians
	id: z.string(),
	x: z.number(),
	y: z.number(),
});

export const BulletSnapshotSchema = z.object({
	id: z.string(),
	x: z.number(),
	y: z.number(),
});

export const PlayerSchema = z.object({
	color: z.string(), // hex, assigned from PLAYER_COLORS by join order
	id: z.string(),
	name: z.string(),
	score: z.number().int(),
});

export const RoomStateSchema = z.object({
	bullets: z.array(BulletSnapshotSchema),
	code: RoomCodeSchema,
	maze: MazeSchema.nullable(), // null while in lobby
	phase: PhaseSchema,
	players: z.array(PlayerSchema),
	round: z.number().int(),
	tanks: z.array(TankSnapshotSchema),
});

export const ServerMessageSchema = z.discriminatedUnion('type', [
	z.object({ playerId: z.string(), room: RoomStateSchema, type: z.literal('welcome') }),
	z.object({ player: PlayerSchema, type: z.literal('player-joined') }),
	z.object({ playerId: z.string(), type: z.literal('player-left') }),
	z.object({
		maze: MazeSchema,
		round: z.number().int(),
		tanks: z.array(TankSnapshotSchema),
		type: z.literal('round-start'),
	}),
	z.object({
		bullets: z.array(BulletSnapshotSchema),
		tanks: z.array(TankSnapshotSchema),
		tick: z.number().int(),
		type: z.literal('state'),
	}),
	z.object({
		scores: z.array(PlayerSchema),
		type: z.literal('round-end'),
		winnerId: z.string().nullable(),
	}),
	z.object({ type: z.literal('pong') }),
	z.object({ code: z.string(), message: z.string(), type: z.literal('error') }),
]);

export const RoomInfoSchema = z.object({
	phase: PhaseSchema,
	playerCount: z.number().int(),
	round: z.number().int(),
});

export const CreateRoomResponseSchema = z.object({ code: RoomCodeSchema });

export type BulletSnapshot = z.infer<typeof BulletSnapshotSchema>;
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type CreateRoomResponse = z.infer<typeof CreateRoomResponseSchema>;
export type Maze = z.infer<typeof MazeSchema>;
export type Phase = z.infer<typeof PhaseSchema>;
export type Player = z.infer<typeof PlayerSchema>;
export type PlayerInput = z.infer<typeof PlayerInputSchema>;
export type RoomInfo = z.infer<typeof RoomInfoSchema>;
export type RoomState = z.infer<typeof RoomStateSchema>;
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
export type TankSnapshot = z.infer<typeof TankSnapshotSchema>;
