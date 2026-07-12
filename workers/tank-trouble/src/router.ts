import { zValidator } from '@hono/zod-validator';
import { Result } from 'better-result';
import { Hono } from 'hono';
import { z } from 'zod';
import { generateRoomCode } from '~/lib/room-code';
import { PlayerNameSchema, RoomCodeSchema } from '~/shared/protocol';

const MAX_CODE_ATTEMPTS = 3;

const RoomCodeParamSchema = z.object({ code: RoomCodeSchema });
const JoinQuerySchema = z.object({ name: PlayerNameSchema });

export const app = new Hono<{ Bindings: Env }>()
	.post('/api/rooms', async (c) => {
		for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
			const code = generateRoomCode();
			const stub = c.env.TANK_ROOM.getByName(code);
			const result = await Result.tryPromise(() => stub.create(code));
			if (result.isErr()) return c.json({ error: 'room unavailable' }, 503);
			if (result.value) return c.json({ code }, 201);
		}

		return c.json({ error: 'room unavailable' }, 503);
	})
	.get(
		'/api/rooms/:code',
		zValidator('param', RoomCodeParamSchema, (result, c) => {
			if (!result.success) return c.json({ error: 'invalid room code' }, 400);
		}),
		async (c) => {
			const { code } = c.req.valid('param');
			const stub = c.env.TANK_ROOM.getByName(code);
			const result = await Result.tryPromise(() => stub.getInfo());
			if (result.isErr()) return c.json({ error: 'room unavailable' }, 503);
			if (!result.value) return c.json({ error: 'room not found' }, 404);
			return c.json(result.value, 200);
		},
	)
	.get(
		'/api/rooms/:code/ws',
		zValidator('param', RoomCodeParamSchema, (result, c) => {
			if (!result.success) return c.json({ error: 'invalid room code' }, 400);
		}),
		zValidator('query', JoinQuerySchema, (result, c) => {
			if (!result.success) return c.json({ error: 'invalid player name' }, 400);
		}),
		async (c) => {
			if (c.req.header('Upgrade') !== 'websocket')
				return c.json({ error: 'expected websocket upgrade' }, 426);

			const { code } = c.req.valid('param');
			const stub = c.env.TANK_ROOM.getByName(code);
			const result = await Result.tryPromise(() => stub.fetch(c.req.raw));
			if (result.isErr()) return c.json({ error: 'room unavailable' }, 503);
			return result.value;
		},
	);
