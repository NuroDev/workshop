import type { JSX } from 'astro/jsx-runtime';
import { cn } from 'cnfast';
import { useEffect, useMemo, useState } from 'preact/hooks';

import { BIRTHDAY } from '#/constants.ts';
import { isBirthday } from '#/utils/birthday.ts';

const CONFETTI_COLORS = [
	'bg-amber-400',
	'bg-emerald-400',
	'bg-primary-400',
	'bg-rose-400',
	'bg-sky-400',
	'bg-violet-400',
] as const satisfies Array<string>;
const CONFETTI_LIFETIME_MS = 6_500;
const LAUNCH_ANGLE_MAX_DEG = 75;
const LAUNCH_ANGLE_MIN_DEG = 20;
const LAUNCH_VELOCITY_MAX = 1;
const LAUNCH_VELOCITY_MIN = 0.45;
const LAUNCH_X_MAX_VW = 70;
const LAUNCH_Y_MAX_VH = 90;
const PIECE_COUNT = 250;

interface ConfettiPiece {
	animationDelay: number; // s, [0, 0.6) — burst window
	animationDuration: number; // s, [3, 5) — total flight time
	color: string; // one of CONFETTI_COLORS
	drift: number; // vw, signed; extra horizontal travel during the fall
	id: string; // `confetti-${String(i)}`
	launchX: number; // vw, signed; horizontal displacement at apex (inward)
	launchY: number; // vh, negative; vertical displacement at apex (upward)
	origin: 'left' | 'right'; // which bottom corner fires this piece
	spin: number; // deg, signed; total tumble over the flight
}

// Sign conventions: x positive = rightward, y negative = upward.
// Left cannon fires up-and-right (direction +1), right cannon fires up-and-left (direction -1).
// Apex is derived from launch angle and velocity so flat shots go far and steep shots go high.
function generateConfettiPieces(): Array<ConfettiPiece> {
	return Array.from({ length: PIECE_COUNT }, (_, i) => {
		const origin: 'left' | 'right' = i < PIECE_COUNT / 2 ? 'left' : 'right';
		const direction = origin === 'left' ? 1 : -1;
		const angleRad =
			((Math.random() * (LAUNCH_ANGLE_MAX_DEG - LAUNCH_ANGLE_MIN_DEG) +
				LAUNCH_ANGLE_MIN_DEG) *
				Math.PI) /
			180;
		const velocity =
			Math.random() * (LAUNCH_VELOCITY_MAX - LAUNCH_VELOCITY_MIN) +
			LAUNCH_VELOCITY_MIN;
		const launchX = Math.cos(angleRad) * velocity * LAUNCH_X_MAX_VW * direction;
		const launchY = -(Math.sin(angleRad) * velocity * LAUNCH_Y_MAX_VH);
		const drift = launchX * (Math.random() * 0.25 + 0.05);
		const spin = (Math.random() * 720 + 360) * (Math.random() < 0.5 ? -1 : 1);
		return {
			animationDelay: Math.random() * 0.6,
			animationDuration: Math.random() * 2 + 3,
			color: CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? 'bg-primary-400',
			drift,
			id: `confetti-${String(i)}`,
			launchX,
			launchY,
			origin,
			spin,
		};
	});
}

/**
 * Client-only confetti effect that renders on the site owner's birthday and unmounts after `CONFETTI_LIFETIME_MS`.
 */
export function Confetti(): JSX.Element | null {
	const celebrate = useMemo<boolean>(() => isBirthday(new Date(), BIRTHDAY), []);
	const pieces = useMemo<Array<ConfettiPiece>>(
		() => (celebrate ? generateConfettiPieces() : []),
		[celebrate],
	);

	const [finished, setFinished] = useState<boolean>(false);

	useEffect(() => {
		if (!celebrate) return;

		const timer = window.setTimeout(() => {
			setFinished(true);
		}, CONFETTI_LIFETIME_MS);

		return (): void => {
			window.clearTimeout(timer);
		};
	}, [celebrate]);

	if (!celebrate || finished) return null;

	return (
		<div
			aria-hidden={true}
			class='pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden'>
			{pieces.map((piece) => (
				<span
					class={cn(
						'animate-confetti-effect absolute bottom-0 h-3 w-1.5 rounded-[1px]',
						piece.origin === 'left' ? 'left-0' : 'right-0',
						piece.color,
					)}
					key={piece.id}
					style={{
						'--confetti-drift': `${String(piece.drift)}vw`,
						'--confetti-spin': `${String(piece.spin)}deg`,
						'--confetti-x': `${String(piece.launchX)}vw`,
						'--confetti-y': `${String(piece.launchY)}vh`,
						animationDelay: `${String(piece.animationDelay)}s`,
						animationDuration: `${String(piece.animationDuration)}s`,
					}}
				/>
			))}
		</div>
	);
}
