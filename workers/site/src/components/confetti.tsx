import type { CSSProperties, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { isBirthday } from '#/utils/birthday.ts';

const COLOR_CLASSES = [
	'bg-amber-400',
	'bg-emerald-400',
	'bg-primary-400',
	'bg-rose-400',
	'bg-sky-400',
	'bg-violet-400',
];
const LAUNCH_HEIGHT_VH = 90;
const LAUNCH_WIDTH_VW = 70;
const LIFETIME_MS = 6_500;
const PIECE_COUNT = 250;

interface Piece {
	className: string;
	id: number;
	style: CSSProperties;
}

/**
 * Fires confetti when a page opens on the site owner's birthday. Render it only in the
 * browser, because it depends on the visitor's date.
 */
export function Confetti(): JSX.Element | null {
	const [pieces, setPieces] = useState(() =>
		isBirthday(new Date()) ? createPieces() : [],
	);

	useEffect(() => {
		const timer = window.setTimeout(() => {
			setPieces([]);
		}, LIFETIME_MS);
		return () => {
			window.clearTimeout(timer);
		};
	}, []);

	if (pieces.length === 0) return null;

	return (
		<div
			aria-hidden
			className='pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden'
			data-confetti>
			{pieces.map(({ className, id, style }) => (
				<span
					className={className}
					key={id}
					style={style}
				/>
			))}
		</div>
	);
}

function createPieces(): Array<Piece> {
	return Array.from(
		{
			length: PIECE_COUNT,
		},
		(_, id) => {
			const isLeft = id % 2 === 0;
			const angle = (randomBetween(20, 75) * Math.PI) / 180;
			const velocity = randomBetween(0.45, 1);
			const x = Math.cos(angle) * velocity * LAUNCH_WIDTH_VW * (isLeft ? 1 : -1);
			const spin = randomBetween(360, 1_080) * (Math.random() < 0.5 ? -1 : 1);

			return {
				className: `animate-confetti absolute bottom-0 h-3 w-1.5 rounded-[1px] ${isLeft ? 'left-0' : 'right-0'} ${COLOR_CLASSES[id % COLOR_CLASSES.length]}`,
				id,
				style: {
					'--confetti-drift': `${x * randomBetween(0.05, 0.3)}vw`,
					'--confetti-spin': `${spin}deg`,
					'--confetti-x': `${x}vw`,
					'--confetti-y': `${Math.sin(angle) * velocity * -LAUNCH_HEIGHT_VH}vh`,
					animationDelay: `${randomBetween(0, 600)}ms`,
					animationDuration: `${randomBetween(3_000, 5_000)}ms`,
				},
			};
		},
	);
}

function randomBetween(min: number, max: number): number {
	return Math.random() * (max - min) + min;
}
