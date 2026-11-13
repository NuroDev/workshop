import { describe, expect, it } from 'vite-plus/test';

import {
	ListenerDispatchType,
	ListenerOpCodes,
	RawWebsocketPayloadSchema,
} from '#/schemas/websocket.ts';

describe('ListenerOpCodes', () => {
	it('defines the four opcodes', () => {
		expect(ListenerOpCodes).toEqual({
			Dispatch: 0,
			Heartbeat: 3,
			Hello: 1,
			Initialize: 2,
		});
	});
});

describe('RawWebsocketPayloadSchema', () => {
	it('parses a `Hello` frame from raw string', () => {
		const raw = JSON.stringify({
			d: {
				heartbeatInterval: 30_000,
			},
			op: ListenerOpCodes.Hello,
		});

		const parsed = RawWebsocketPayloadSchema.parse(raw);
		expect(parsed.op).toBe(ListenerOpCodes.Hello);
	});

	it('parses an `Initialize` frame', () => {
		const raw = JSON.stringify({
			d: {
				subscribeToUserId: '123',
			},
			op: ListenerOpCodes.Initialize,
		});

		const parsed = RawWebsocketPayloadSchema.parse(raw);
		expect(parsed.op).toBe(ListenerOpCodes.Initialize);
	});

	it('parses a `Heartbeat` frame', () => {
		const raw = JSON.stringify({
			op: ListenerOpCodes.Heartbeat,
		});
		const parsed = RawWebsocketPayloadSchema.parse(raw);
		expect(parsed.op).toBe(ListenerOpCodes.Heartbeat);
	});

	it('parses a `Dispatch` frame with known dispatch types', () => {
		for (const t of Object.values(ListenerDispatchType)) {
			const raw = JSON.stringify({
				d: null,
				op: ListenerOpCodes.Dispatch,
				t,
			});

			const parsed = RawWebsocketPayloadSchema.parse(raw);
			expect(parsed.op).toBe(ListenerOpCodes.Dispatch);
		}
	});

	it('rejects a `Dispatch` frame with an unknown dispatch type', () => {
		const raw = JSON.stringify({
			d: null,
			op: ListenerOpCodes.Dispatch,
			t: 'SOMETHING_ELSE',
		});

		expect(() => RawWebsocketPayloadSchema.parse(raw)).toThrow();
	});

	it('rejects invalid JSON input', () => {
		expect(() => RawWebsocketPayloadSchema.parse('{invalid')).toThrow();
	});

	it('rejects an `Initialize` frame missing `subscribeToUserId`', () => {
		const raw = JSON.stringify({
			d: {},
			op: ListenerOpCodes.Initialize,
		});
		expect(() => RawWebsocketPayloadSchema.parse(raw)).toThrow();
	});
});
