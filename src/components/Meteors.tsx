import type { JSX } from 'astro/jsx-runtime';
import { useEffect, useState } from 'preact/hooks';
import { cn } from '~/utils/cn';

interface MeteorsProps {
	number: number;
}

export function Meteors({ number }: MeteorsProps): JSX.Element {
	const meteors = new Array<number | null>(number).fill(null);

	const [offset, setOffset] = useState<{
		min: number;
		max: number;
	}>({
		max: 0,
		min: 0,
	});

	useEffect(() => {
		function handler(): void {
			// Note: Because of the angle of the meteors, we need to offset the min / max
			// start positions to be off-screen.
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

	return (
		<div class='absolute inset-0 h-64 w-full overflow-hidden'>
			{meteors.map((m) => (
				<span
					aria-hidden={true}
					class={cn(
						'rotate-(215deg) animate-meteor-effect shadow-(0_0_0_1px_#ffffff10) absolute h-0.5 w-0.5 rounded-full bg-gray-100 motion-reduce:hidden dark:bg-gray-600',
						'before:-translate-y-(50%) before:content-("") before:absolute before:top-1/2 before:h-0.5 before:w-14 before:transform before:rounded-full before:bg-linear-to-r before:from-gray-300 before:to-transparent dark:before:from-gray-600',
					)}
					key={m}
					style={{
						animationDelay: `${Math.random() * (0.8 - 0.2) + 0.2}s`,
						animationDuration: `${Math.floor(Math.random() * (10 - 2) + 2)}s`,

						left: `${Math.floor(Math.random() * offset.max + offset.min)}px`,
						top: `${Math.floor(Math.random() * (0 - -400) + -400)}px`,
					}}
				/>
			))}
		</div>
	);
}
