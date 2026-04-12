import type { QueryClient } from '@tanstack/react-query';
import { QueryClientProvider } from '@tanstack/react-query';
import {
	HeadContent,
	Outlet,
	Scripts,
	createRootRouteWithContext,
} from '@tanstack/react-router';
import { type JSX, useEffect, useState } from 'react';
import { getSession } from '~/actions/auth.action';
import { getAccentColor, getThemePreference } from '~/actions/theme.action';
import { NavBar } from '~/components/layout/nav-bar';
import { ToastProvider } from '~/components/ui/toast';
import { useGlobalKeybindings } from '~/hooks/use-global-keybindings';
import { THEME_SCRIPT } from '~/lib/theme';
import { cn } from '~/utils/cn';

import appCss from '~/app.css?url';

interface RootContext {
	accentColor: string;
	queryClient: QueryClient;
	session: Awaited<ReturnType<typeof getSession>> | null;
	theme: string;
}

export const Route = createRootRouteWithContext<RootContext>()({
	beforeLoad: async () => {
		const [session, theme, accentColor] = await Promise.all([
			getSession(),
			getThemePreference(),
			getAccentColor(),
		]);

		return {
			accentColor,
			session,
			theme,
		};
	},
	component: RootComponent,
	head: () => ({
		links: [
			{
				href: appCss,
				rel: 'stylesheet',
			},
		],
		meta: [
			{
				charSet: 'utf-8',
			},
			{
				content: 'width=device-width, initial-scale=1',
				name: 'viewport',
			},
			{
				content:
					'Host your own Bluesky personal data server — no technical knowledge required.',
				name: 'description',
			},
		],
		scripts: [
			{
				children: THEME_SCRIPT,
			},
		],
	}),
});

function RootComponent(): JSX.Element {
	const { accentColor, queryClient, session, theme } = Route.useRouteContext();

	useGlobalKeybindings({ enabled: session !== null });

	const [isDark, setIsDark] = useState<boolean>(() => theme === 'dark');

	useEffect(() => {
		switch (theme) {
			case 'light': {
				setIsDark(false);
				return;
			}
			case 'dark': {
				setIsDark(true);
				return;
			}
			case 'system': {
				const mq = window.matchMedia('(prefers-color-scheme: dark)');
				setIsDark(mq.matches);

				const handler = (e: MediaQueryListEvent) => setIsDark(e.matches);
				mq.addEventListener('change', handler);

				return () => mq.removeEventListener('change', handler);
			}
		}
	}, [theme]);

	return (
		<QueryClientProvider client={queryClient}>
			<html
				className={cn({
					dark: isDark,
					[`theme-${accentColor}`]: accentColor !== 'blue',
				})}
				lang='en'
				suppressHydrationWarning>
				<head>
					<HeadContent />
				</head>
				<body className='bg-surface text-text-primary min-h-screen antialiased'>
					<ToastProvider>
						<NavBar />
						<main className='mx-auto max-w-5xl px-4 py-8'>
							<Outlet />
						</main>
					</ToastProvider>
					<Scripts />
				</body>
			</html>
		</QueryClientProvider>
	);
}
