import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
	ListenerDispatchType,
	ListenerOpCodes,
	type ListenerPayload,
} from '~/utils/waid';

type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface HookContext {
	/**
	 * Set the URL of the waid websocket instance to connect to.
	 *
	 * @param url - The URL you want to set it to.
	 */
	setUrl: (url: string) => void;
}

interface UseWaidOptions<T extends object = object> {
	hooks?: {
		/**
		 * Called after the WebSocket connection is successfully established.
		 *
		 * @param setUrl - Function to update the WebSocket URL
		 */
		afterConnect?: (context: HookContext) => void;

		/**
		 * Called after the WebSocket connection has been closed.
		 *
		 * @param setUrl - Function to update the WebSocket URL
		 */
		afterDisconnect?: (context: HookContext) => void;

		/**
		 * Called before the WebSocket connection is initiated.
		 *
		 * @param setUrl - Function to update the WebSocket URL
		 */
		beforeConnect?: (context: HookContext) => void;

		/**
		 * Called before the WebSocket connection is closed.
		 *
		 * @param setUrl - Function to update the WebSocket URL
		 */
		beforeDisconnect?: (context: HookContext) => void;
	};

	/**
	 * Initial presence data to use before receiving updates from the WebSocket.
	 */
	initial?: T | null | undefined;

	/**
	 * The URL of the Waid websocket instance to connect to.
	 *
	 * @default 'wss://waid.nuro.dev/socket'
	 */
	url?: string;
}

/**
 * Connect to a Waid instance & listen for presence data changes.
 *
 * @param userId - The Discord user ID to monitor
 * @param [options] - Any additional options
 * @param [options.url="wss://waid.nuro.dev/socket"] - The URL of the Waid websocket instance to connect to.
 *
 * @example
 * ```tsx
 * function App() {
 *  const { data, status } = useWaid('12345678901234567890');
 *
 *  return (
 *    <div>
 *      <p>Connection Status: {status}</p>
 *      <p>User Status: {data ? data.status : 'No data'}</p>
 *    </div>
 *  );
 * }
 * ```
 */
export function useWaid<T extends object = object>(
	userId: string,
	options?: UseWaidOptions<T>,
): {
	connect: () => void;
	data: T | null;
	disconnect: () => void;
	status: ConnectionStatus;
} {
	const { hooks, url: initialUrl = 'wss://waid.nuro.dev/socket' } = options ?? {};

	const [url, setUrl] = useState<string>(initialUrl);
	const [status, setStatus] = useState<ConnectionStatus>('disconnected');
	const [presence, setPresence] = useState<T | null>(options?.initial ?? null);

	const heartbeatIntervalRef = useRef<number | null>(null);
	const socketRef = useRef<WebSocket | null>(null);

	const connect = useCallback((): void => {
		if (hooks?.beforeConnect) hooks?.beforeConnect({ setUrl });

		setStatus('connecting');

		const socket = new WebSocket(url);
		socketRef.current = socket;

		socket.addEventListener('open', () => {
			setStatus('connected');

			socket.send(
				JSON.stringify({
					d: { subscribeToUserId: userId },
					op: ListenerOpCodes.Initialize,
				} satisfies ListenerPayload),
			);

			if (hooks?.afterConnect) hooks?.afterConnect({ setUrl });
		});

		socket.addEventListener('message', (event) => {
			// oxlint-disable-next-line typescript/no-explicit-any -- Basic JSON validation needed
			const data = JSON.parse(event.data) as any;

			switch (data.op) {
				case ListenerOpCodes.Hello: {
					// Start heartbeat
					if (heartbeatIntervalRef.current) {
						clearInterval(heartbeatIntervalRef.current);
					}

					heartbeatIntervalRef.current = window.setInterval(() => {
						if (socket.readyState === WebSocket.OPEN) {
							socket.send(
								JSON.stringify({
									op: ListenerOpCodes.Heartbeat,
								} satisfies ListenerPayload),
							);
						}
					}, data.d.heartbeatInterval);
					break;
				}
				case ListenerOpCodes.Dispatch: {
					if (
						data.t !== ListenerDispatchType.InitState &&
						data.t !== ListenerDispatchType.PresenceUpdate
					)
						break;
					setPresence(data.d);
				}
			}
		});

		socket.addEventListener('close', () => {
			setStatus('disconnected');

			if (heartbeatIntervalRef.current) {
				clearInterval(heartbeatIntervalRef.current);
				heartbeatIntervalRef.current = null;
			}

			socketRef.current = null;

			if (hooks?.afterDisconnect) hooks?.afterDisconnect({ setUrl });
		});

		socket.addEventListener('error', (error) => {
			console.error('WebSocket error:', error);
			setStatus('error');
		});
		// oxlint-disable-next-line react-hooks/exhaustive-deps -- Individual hook properties used intentionally
	}, [
		hooks?.afterConnect,
		hooks?.afterDisconnect,
		hooks?.beforeConnect,
		setUrl,
		url,
		userId,
	]);

	const disconnect = useCallback((): void => {
		if (hooks?.beforeDisconnect) hooks?.beforeDisconnect({ setUrl });

		if (socketRef.current) socketRef.current.close();

		// Update status and clear presence data immediately
		setStatus('disconnected');
		setPresence(null);

		// Clear heartbeat interval
		if (heartbeatIntervalRef.current) {
			clearInterval(heartbeatIntervalRef.current);
			heartbeatIntervalRef.current = null;
		}
		// oxlint-disable-next-line react-hooks/exhaustive-deps -- Individual hook properties used intentionally
	}, [hooks?.beforeDisconnect, setUrl]);

	useEffect(() => {
		connect();

		return (): void => {
			disconnect();
		};
	}, [connect, disconnect]);

	return {
		connect,
		data: presence,
		disconnect,
		status,
	};
}
