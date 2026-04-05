import { useRouteContext } from '@tanstack/react-router';
import { type JSX, type ReactNode, useState } from 'react';
import { type Theme, setThemePreference } from '~/actions/theme.action';
import MonitorIcon from '~/assets/icons/monitor.svg?react';
import MoonIcon from '~/assets/icons/moon.svg?react';
import SunIcon from '~/assets/icons/sun.svg?react';
import { cn } from '~/utils/cn';

const THEME_OPTIONS = [
	{
		description: 'Follow your system preference',
		icon: <MonitorIcon className='h-4.5 w-4.5' />,
		label: 'System',
		value: 'system',
	},
	{
		description: 'Always use light mode',
		icon: <SunIcon className='h-4.5 w-4.5' />,
		label: 'Light',
		value: 'light',
	},
	{
		description: 'Always use dark mode',
		icon: <MoonIcon className='h-4.5 w-4.5' />,
		label: 'Dark',
		value: 'dark',
	},
] satisfies Array<{
	description: string;
	icon: ReactNode;
	label: string;
	value: Theme;
}>;

export function ThemeSwitcher(): JSX.Element {
	const { theme: initialTheme } = useRouteContext({ from: '__root__' });
	const [theme, setTheme] = useState<Theme>(initialTheme as Theme);

	async function handleThemeChange(newTheme: Theme): Promise<void> {
		setTheme(newTheme);

		const isDark =
			newTheme === 'dark' ||
			(newTheme === 'system' &&
				window.matchMedia('(prefers-color-scheme: dark)').matches);
		document.documentElement.classList.toggle('dark', isDark);

		await setThemePreference({
			data: newTheme,
		});
	}

	return (
		<div className='flex flex-1 flex-col gap-2 sm:flex-row'>
			{THEME_OPTIONS.map((option) => (
				<button
					className={cn(
						'focus-ring flex flex-1 cursor-pointer flex-col justify-center rounded-lg border px-4 py-3 text-left',
						theme === option.value
							? 'border-accent bg-accent/10 text-accent hover:bg-accent/20'
							: 'border-border bg-surface text-text-primary hover:bg-surface-secondary',
					)}
					key={option.value}
					onClick={() => handleThemeChange(option.value)}
					type='button'>
					<div className='flex items-center gap-2 text-sm font-medium'>
						{option.icon}
						{option.label}
					</div>
					<div className='text-text-muted mt-1 text-[11px]'>
						{option.description}
					</div>
				</button>
			))}
		</div>
	);
}
