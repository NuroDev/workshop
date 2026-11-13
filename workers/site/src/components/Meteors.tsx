import type { JSX } from 'astro/jsx-runtime';
import { cn } from 'cnfast';
import { useEffect, useMemo, useState } from 'preact/hooks';

import { useUniverse } from '#/hooks/use-universe.ts';
import type { Meteor } from '#/types/universe.ts';

const FALLBACK_COUNT = 15;

function generateFallbackMeteors(): Array<Meteor> {
	return Array.from(
		{
			length: FALLBACK_COUNT,
		},
		(_, i) => ({
			animationDelay: Math.random() * 0.6 + 0.2,
			animationDuration: Math.floor(Math.random() * 5 + 1),
			id: `fallback-${String(i)}`,
			left: Math.random(),
			top: Math.floor(Math.random() * 400) * -1,
		}),
	);
}

/**
 * Animated meteor-shower background driven by the Universe WebSocket, with a client-side fallback
 */
export function Meteors(): JSX.Element {
	const { meteors: universeMeteors, status } = useUniverse();

	const useFallback =
		status === 'error' || (status === 'disconnected' && universeMeteors.length === 0);

	const fallbackMeteors = useMemo(
		() => (useFallback ? generateFallbackMeteors() : []),
		[useFallback],
	);

	const meteors = useFallback ? fallbackMeteors : universeMeteors;

	const [offset, setOffset] = useState<{
		max: number;
		min: number;
	}>({
		max: 0,
		min: 0,
	});

	useEffect(() => {
		function handler(): void {
			setOffset({
				max: window.innerWidth - window.innerWidth / 8,
				min: -(window.innerWidth / 8),
			});
		}

		handler();

		window.addEventListener('resize', handler);

		return (): void => {
			window.removeEventListener('resize', handler);
		};
	}, []);

	const range = offset.max - offset.min;

	return (
		<div class='absolute inset-0 h-64 w-full overflow-hidden'>
			{meteors.map((meteor) => (
				<span
					aria-hidden={true}
					class={cn(
						'rotate-(215deg) animate-meteor-effect shadow-(0_0_0_1px_#ffffff10) absolute h-0.5 w-0.5 rounded-full bg-gray-100 motion-reduce:hidden dark:bg-gray-600',
						'before:-translate-y-(50%) before:content-("") before:absolute before:top-1/2 before:h-px before:w-10 before:transform before:rounded-full before:bg-linear-to-r before:from-gray-300 before:to-transparent dark:before:from-gray-600',
					)}
					key={meteor.id}
					style={{
						animationDelay: `${String(meteor.animationDelay)}s`,
						animationDuration: `${String(meteor.animationDuration)}s`,
						left: `${String(Math.floor(meteor.left * range + offset.min))}px`,
						top: `${String(meteor.top)}px`,
					}}
				/>
			))}
		</div>
	);
}
