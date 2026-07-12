import { HEARTBEAT_INTERVAL_MS } from '~/game/constants';
import type { ClientMessage, PlayerInput, ServerMessage } from '~/shared/protocol';

export interface NetHandlers {
	onClose: () => void;
	onMessage: (message: ServerMessage) => void;
	onOpen: () => void;
}

export interface NetConnection {
	close: () => void;
	sendInput: (input: PlayerInput) => void;
}

function send(socket: WebSocket, message: ClientMessage): void {
	if (socket.readyState !== WebSocket.OPEN) return;
	socket.send(JSON.stringify(message));
}

/**
 * Opens a game-room WebSocket and wires up heartbeat pings.
 *
 * @param code - The room code to join.
 * @param name - The player's display name.
 * @param handlers - Lifecycle/message callbacks.
 *
 * @returns Controls for sending input and closing the connection.
 */
export function connect(
	code: string,
	name: string,
	handlers: NetHandlers,
): NetConnection {
	const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
	const socket = new WebSocket(
		`${protocol}://${window.location.host}/api/rooms/${code}/ws?name=${encodeURIComponent(name)}`,
	);

	const heartbeat = window.setInterval(() => {
		send(socket, { type: 'ping' });
	}, HEARTBEAT_INTERVAL_MS);

	socket.addEventListener('open', () => handlers.onOpen());

	socket.addEventListener('message', (event) => {
		if (typeof event.data !== 'string') return;
		const message = JSON.parse(event.data) as ServerMessage;
		handlers.onMessage(message);
	});

	socket.addEventListener('close', () => {
		window.clearInterval(heartbeat);
		handlers.onClose();
	});

	return {
		close: () => socket.close(),
		sendInput: (input) => send(socket, { input, type: 'input' }),
	};
}
