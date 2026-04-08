import type { QueryClient } from '@tanstack/react-query';
import { QueryClientProvider } from '@tanstack/react-query';
import {
	HeadContent,
	Outlet,
	Scripts,
	createRootRouteWithContext,
} from '@tanstack/react-router';
import type { JSX } from 'react';
import { getSession } from '~/actions/auth.action';
import { getAccentColor, getThemePreference } from '~/actions/theme.action';
import { NavBar } from '~/components/layout/nav-bar';
import { ToastProvider } from '~/components/ui/toast';
import { useGlobalKeybindings } from '~/hooks/use-global-keybindings';
import { THEME_SCRIPT } from '~/lib/theme';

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
				content: 'TanStack Start + Cloudflare Workers example project',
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
	const { queryClient, session } = Route.useRouteContext();

	useGlobalKeybindings({ enabled: session !== null });

	return (
		<QueryClientProvider client={queryClient}>
			<html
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
