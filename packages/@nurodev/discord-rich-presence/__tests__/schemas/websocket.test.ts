import { describe, it } from 'vite-plus/test';
import { ZodError } from 'zod';

import {
	RichPresenceDispatchType,
	RichPresenceOpCodes,
	RawWebsocketPayloadSchema,
} from '#/schemas/websocket.ts';

describe('RichPresenceOpCodes', () => {
	it('defines the four opcodes', ({ expect }) => {
		expect(RichPresenceOpCodes).toEqual({
			Dispatch: 0,
			Heartbeat: 3,
			Hello: 1,
			Initialize: 2,
		});
	});
});

describe('RawWebsocketPayloadSchema', () => {
	it('parses a `Hello` frame from raw string', ({ expect }) => {
		const raw = JSON.stringify({
			d: {
				heartbeatInterval: 30_000,
			},
			op: RichPresenceOpCodes.Hello,
		});

		const parsed = RawWebsocketPayloadSchema.parse(raw);
		expect(parsed.op).toBe(RichPresenceOpCodes.Hello);
	});

	it('parses an `Initialize` frame', ({ expect }) => {
		const raw = JSON.stringify({
			d: {
				subscribeToUserId: '123',
			},
			op: RichPresenceOpCodes.Initialize,
		});

		const parsed = RawWebsocketPayloadSchema.parse(raw);
		expect(parsed.op).toBe(RichPresenceOpCodes.Initialize);
	});

	it('parses a `Heartbeat` frame', ({ expect }) => {
		const raw = JSON.stringify({
			op: RichPresenceOpCodes.Heartbeat,
		});
		const parsed = RawWebsocketPayloadSchema.parse(raw);
		expect(parsed.op).toBe(RichPresenceOpCodes.Heartbeat);
	});

	it('parses a `Dispatch` frame with known dispatch types', ({ expect }) => {
		for (const t of Object.values(RichPresenceDispatchType)) {
			const raw = JSON.stringify({
				d: null,
				op: RichPresenceOpCodes.Dispatch,
				t,
			});

			const parsed = RawWebsocketPayloadSchema.parse(raw);
			expect(parsed.op).toBe(RichPresenceOpCodes.Dispatch);
		}
	});

	it('rejects a `Dispatch` frame with an unknown dispatch type', ({ expect }) => {
		const raw = JSON.stringify({
			d: null,
			op: RichPresenceOpCodes.Dispatch,
			t: 'SOMETHING_ELSE',
		});

		expect(() => RawWebsocketPayloadSchema.parse(raw)).toThrow(ZodError);
	});

	it('rejects invalid JSON input', ({ expect }) => {
		expect(() => RawWebsocketPayloadSchema.parse('{invalid')).toThrow(ZodError);
	});

	it('rejects an `Initialize` frame missing `subscribeToUserId`', ({ expect }) => {
		const raw = JSON.stringify({
			d: {},
			op: RichPresenceOpCodes.Initialize,
		});
		expect(() => RawWebsocketPayloadSchema.parse(raw)).toThrow(ZodError);
	});
});
