import type { CSSProperties, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { WAVE_INTERVAL_MS, getWave } from '#/utils/meteors.ts';
import type { Meteor } from '#/utils/meteors.ts';

/**
 * Draws the meteor shower behind the top of the page. Render it only in the browser,
 * because it depends on the current time.
 */
export function Meteors(): JSX.Element {
	const [now, setNow] = useState(() => Date.now());
	const { elapsedMs, meteors } = getWave(now);

	useEffect(() => {
		const timer = window.setTimeout(() => {
			setNow(Date.now());
		}, WAVE_INTERVAL_MS - elapsedMs);
		return () => {
			window.clearTimeout(timer);
		};
	}, [elapsedMs, now]);

	return (
		<div
			aria-hidden
			className='pointer-events-none absolute inset-x-0 top-0 -z-10 h-64 overflow-hidden motion-reduce:hidden'
			data-meteors>
			{meteors.map((meteor) => (
				<span
					className='animate-meteor absolute h-0.5 w-0.5 rounded-full bg-gray-100 before:absolute before:top-1/2 before:h-px before:w-10 before:-translate-y-1/2 before:bg-linear-to-r before:from-gray-300 before:to-transparent dark:bg-gray-600 dark:before:from-gray-600'
					key={meteor.leftRatio}
					style={getMeteorStyle(meteor, elapsedMs)}
				/>
			))}
		</div>
	);
}

function getMeteorStyle(
	{ delayMs, durationMs, leftRatio, topPx }: Meteor,
	elapsedMs: number,
): CSSProperties {
	return {
		animationDelay: `${delayMs - elapsedMs}ms`,
		animationDuration: `${durationMs}ms`,
		left: `${leftRatio * 100}%`,
		top: `${topPx}px`,
	};
}
