import { assert, afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import { createClient } from '#/client.ts';
import type { RichPresenceClientStatus } from '#/client.ts';
import { RichPresenceDispatchType, RichPresenceOpCodes } from '#/utils/protocol.ts';

/**
 * Stand-in for the global `WebSocket`, because the client opens its connection with `new
 * WebSocket()`.
 */
class ServerSocket extends EventTarget {
	static latest: ServerSocket | undefined;

	readonly sent: Array<unknown> = [];
	readonly url: string;

	constructor(url: string | URL) {
		super();

		this.url = String(url);
		ServerSocket.latest = this;
	}

	send(data: string): void {
		this.sent.push(JSON.parse(data));
	}

	close(): void {
		this.dispatchEvent(new CloseEvent('close', { code: 1_000 }));
	}

	open(): void {
		this.dispatchEvent(new Event('open'));
	}

	receive(data: unknown): void {
		this.dispatchEvent(
			new MessageEvent('message', {
				data: typeof data === 'string' ? data : JSON.stringify(data),
			}),
		);
	}
}

function getSocket(): ServerSocket {
	const socket = ServerSocket.latest;
	assert(socket, 'The client opened a socket');

	return socket;
}

const presence = {
	status: {
		code: 'online',
		message: 'Online',
	},
};

beforeEach(() => {
	ServerSocket.latest = undefined;
	vi.stubGlobal('WebSocket', ServerSocket);
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('createClient', () => {
	it('connects to the URL, then subscribes to the user', ({ expect }) => {
		const client = createClient({
			onPresence: vi.fn<() => void>(),
			url: new URL('wss://rich-presence.test/presence'),
			userId: '42',
		});
		const socket = getSocket();

		expect(socket.url).toBe('wss://rich-presence.test/presence');
		expect(client.status).toBe('connecting');

		socket.open();

		expect(client.status).toBe('connected');
		expect(socket.sent).toEqual([
			{
				d: {
					subscribeToUserId: '42',
				},
				op: RichPresenceOpCodes.Initialize,
			},
		]);
	});

	it('passes the initial state and each update to `onPresence`', ({ expect }) => {
		const onPresence = vi.fn<(value: unknown) => void>();
		createClient({
			onPresence,
			url: 'wss://rich-presence.test/presence',
			userId: '42',
		});
		const socket = getSocket();

		socket.receive({
			d: null,
			op: RichPresenceOpCodes.Dispatch,
			t: RichPresenceDispatchType.InitState,
		});
		socket.receive({
			d: presence,
			op: RichPresenceOpCodes.Dispatch,
			t: RichPresenceDispatchType.PresenceUpdate,
		});

		expect(onPresence.mock.calls).toEqual([[null], [presence]]);
	});

	it('ignores error dispatches and frames it cannot read', ({ expect }) => {
		const onPresence = vi.fn<(value: unknown) => void>();
		createClient({
			onPresence,
			url: 'wss://rich-presence.test/presence',
			userId: '42',
		});
		const socket = getSocket();

		socket.receive({
			d: 'failed',
			op: RichPresenceOpCodes.Dispatch,
			t: RichPresenceDispatchType.Error,
		});
		socket.receive('{invalid');
		socket.receive('null');
		socket.dispatchEvent(
			new MessageEvent('message', {
				data: new ArrayBuffer(1),
			}),
		);

		expect(onPresence).not.toHaveBeenCalled();
	});

	it('sends a heartbeat on the interval from `Hello`', ({ expect }) => {
		createClient({
			onPresence: vi.fn<() => void>(),
			url: 'wss://rich-presence.test/presence',
			userId: '42',
		});
		const socket = getSocket();

		socket.receive({
			d: {
				heartbeatInterval: 30_000,
			},
			op: RichPresenceOpCodes.Hello,
		});
		vi.advanceTimersByTime(60_000);

		expect(socket.sent).toEqual([
			{ op: RichPresenceOpCodes.Heartbeat },
			{ op: RichPresenceOpCodes.Heartbeat },
		]);
	});

	it('stops the heartbeat and reports each status once when it closes', ({
		expect,
	}) => {
		const onStatusChange = vi.fn<(status: RichPresenceClientStatus) => void>();
		const client = createClient({
			onPresence: vi.fn<() => void>(),
			onStatusChange,
			url: 'wss://rich-presence.test/presence',
			userId: '42',
		});
		const socket = getSocket();
		socket.open();
		socket.receive({
			d: {
				heartbeatInterval: 30_000,
			},
			op: RichPresenceOpCodes.Hello,
		});

		client.close();
		client.close();
		vi.advanceTimersByTime(60_000);

		expect(client.status).toBe('disconnected');
		expect(onStatusChange.mock.calls).toEqual([['connected'], ['disconnected']]);
		expect(socket.sent).toHaveLength(1);
	});
});
