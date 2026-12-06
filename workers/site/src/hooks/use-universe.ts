import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

import type { Meteor, MeteorWave, UniversePayload } from '#/types/universe.ts';
import { UniverseOpCode } from '#/types/universe.ts';

type ConnectionStatus = 'connected' | 'connecting' | 'disconnected' | 'error';

const MAX_RETRIES = 3;
const RETRY_DELAY = 5_000;

/**
 * Hook that connects to the Universe WebSocket, tracking meteor waves and
 * connection status with retries.
 *
 * @returns The current list of active `meteors` and the connection `status`.
 */
export function useUniverse(): {
	meteors: Array<Meteor>;
	status: ConnectionStatus;
} {
	const heartbeatRef = useRef<number | null>(null);
	const removalTimersRef = useRef<Array<number>>([]);
	const retriesRef = useRef<number>(0);
	const socketRef = useRef<WebSocket | null>(null);

	const [meteors, setMeteors] = useState<Array<Meteor>>([]);
	const [status, setStatus] = useState<ConnectionStatus>('disconnected');

	const scheduleMeteorRemoval = useCallback((meteor: Meteor): void => {
		const timeout = (meteor.animationDelay + meteor.animationDuration) * 1000;
		const timer = window.setTimeout(() => {
			setMeteors((prev) => prev.filter((m) => m.id !== meteor.id));
		}, timeout);
		removalTimersRef.current.push(timer);
	}, []);

	const handleWave = useCallback(
		(wave: MeteorWave): void => {
			setMeteors((prev) => [...prev, ...wave.meteors]);

			for (const meteor of wave.meteors) {
				scheduleMeteorRemoval(meteor);
			}
		},
		[scheduleMeteorRemoval],
	);

	const connect = useCallback(
		function connect(): void {
			if (typeof window === 'undefined') return;

			const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
			const url = `${protocol}//${window.location.host}/universe`;

			setStatus('connecting');

			const socket = new WebSocket(url);
			socketRef.current = socket;

			socket.addEventListener('open', (): void => {
				setStatus('connected');
				retriesRef.current = 0;
			});

			socket.addEventListener('message', (event): void => {
				const data = JSON.parse(event.data as string) as UniversePayload;

				switch (data.op) {
					case UniverseOpCode.Hello: {
						if (heartbeatRef.current) {
							clearInterval(heartbeatRef.current);
						}

						heartbeatRef.current = window.setInterval(() => {
							if (socket.readyState === WebSocket.OPEN) {
								socket.send(
									JSON.stringify({
										op: UniverseOpCode.Heartbeat,
									}),
								);
							}
						}, data.d.heartbeatInterval);

						if (data.d.wave) {
							handleWave(data.d.wave);
						}
						break;
					}
					case UniverseOpCode.MeteorWave: {
						handleWave(data.d);
						break;
					}
					default: {
						break;
					}
				}
			});

			socket.addEventListener('close', (): void => {
				setStatus('disconnected');

				if (heartbeatRef.current) {
					clearInterval(heartbeatRef.current);
					heartbeatRef.current = null;
				}

				socketRef.current = null;

				if (retriesRef.current < MAX_RETRIES) {
					retriesRef.current += 1;
					window.setTimeout(connect, RETRY_DELAY);
				}
			});

			socket.addEventListener('error', (): void => {
				setStatus('error');
			});
		},
		[handleWave],
	);

	useEffect(() => {
		connect();

		const timers = removalTimersRef.current;

		return (): void => {
			if (socketRef.current) socketRef.current.close();

			if (heartbeatRef.current) clearInterval(heartbeatRef.current);

			for (const timer of timers) {
				clearTimeout(timer);
			}
		};
	}, [connect]);

	return {
		meteors,
		status,
	};
}
