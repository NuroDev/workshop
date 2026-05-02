import { useEffect, useState } from 'react';

interface Pulse {
	from: string;
	id: string;
	kind: 'delegate' | 'approval_request';
	to: string | null;
}

const PULSE_TTL_MS = 5_000;

/**
 * Subscribes to `/api/events` (SSE) and exposes the set of currently-active
 * inter-agent pulses. Each pulse self-expires after `PULSE_TTL_MS` so the
 * canvas animation doesn't accumulate stale edges.
 */
export function useEdgePulses(): Set<string> {
	const [active, setActive] = useState<Set<string>>(() => new Set());

	useEffect(() => {
		const source = new EventSource('/api/events');

		source.addEventListener('pulse', (raw) => {
			const event = raw as MessageEvent<string>;
			let pulse: Pulse;
			try {
				pulse = JSON.parse(event.data) as Pulse;
			} catch {
				return;
			}
			if (!pulse.to) return;
			const key = `${pulse.from}__${pulse.to}`;

			setActive((prev) => {
				const next = new Set(prev);
				next.add(key);
				return next;
			});

			setTimeout(() => {
				setActive((prev) => {
					if (!prev.has(key)) return prev;
					const next = new Set(prev);
					next.delete(key);
					return next;
				});
			}, PULSE_TTL_MS);
		});

		return () => {
			source.close();
		};
	}, []);

	return active;
}
