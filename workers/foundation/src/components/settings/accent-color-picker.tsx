import { useRouteContext } from '@tanstack/react-router';
import type { JSX } from 'react';
import { useState } from 'react';
import { type AccentColor, setAccentColor } from '~/actions/theme.action';
import CheckIcon from '~/assets/icons/check.svg?react';
import { cn } from '~/utils/cn';

const ACCENT_COLORS = [
	{ label: 'Blue', value: 'blue' },
	{ label: 'Green', value: 'green' },
	{ label: 'Orange', value: 'orange' },
	{ label: 'Pink', value: 'pink' },
	{ label: 'Purple', value: 'purple' },
	{ label: 'Red', value: 'red' },
	{ label: 'Teal', value: 'teal' },
] satisfies Array<{ label: string; value: AccentColor }>;

/**
 * Tailwind classes for each accent color swatch.
 * These use Tailwind's built-in palette colors directly
 * so the swatches always show the actual color regardless
 * of which theme class is active.
 */
const SWATCH_CLASSES: Record<AccentColor, string> = {
	blue: 'bg-blue-600 dark:bg-blue-500',
	green: 'bg-green-600 dark:bg-green-500',
	orange: 'bg-orange-600 dark:bg-orange-500',
	pink: 'bg-pink-600 dark:bg-pink-500',
	purple: 'bg-purple-600 dark:bg-purple-500',
	red: 'bg-red-600 dark:bg-red-500',
	teal: 'bg-teal-600 dark:bg-teal-500',
};

/**
 * Swatch grid for selecting and persisting the UI accent color.
 */
export function AccentColorPicker(): JSX.Element {
	const { accentColor: initialColor } = useRouteContext({
		from: '__root__',
	});

	const [selected, setSelected] = useState<AccentColor>(initialColor as AccentColor);

	function applyAccentClass(color: AccentColor): void {
		const root = document.documentElement;
		root.classList.forEach((cls) => {
			if (cls.startsWith('theme-')) {
				root.classList.remove(cls);
			}
		});

		if (color !== 'blue') {
			root.classList.add(`theme-${color}`);
		}
	}

	async function handleChange(color: AccentColor): Promise<void> {
		setSelected(color);
		applyAccentClass(color);
		await setAccentColor({ data: color });
	}

	return (
		<div className='flex h-full flex-wrap items-center gap-3'>
			{ACCENT_COLORS.map((option) => (
				<button
					aria-label={option.label}
					className={cn(
						'focus-ring relative h-8 w-8 flex-1 cursor-pointer rounded-md transition-transform lg:rounded-full',
						SWATCH_CLASSES[option.value],
						{
							'ring-accent ring-offset-surface scale-110 ring-2 ring-offset-2':
								selected === option.value,
						},
					)}
					key={option.value}
					onClick={() => handleChange(option.value)}
					title={option.label}
					type='button'>
					{selected === option.value && (
						<CheckIcon className='absolute inset-0 m-auto h-4 w-4 text-white' />
					)}
				</button>
			))}
		</div>
	);
}
