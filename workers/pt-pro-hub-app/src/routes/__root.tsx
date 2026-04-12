import type { QueryClient } from '@tanstack/react-query';
import {
	HeadContent,
	Outlet,
	Scripts,
	ScrollRestoration,
	createRootRouteWithContext,
} from '@tanstack/react-router';
import { getSession } from '~/actions/auth.action';

import appCss from '~/app.css?url';

const THEME_SCRIPT = `
(function() {
	var d = document.documentElement;
	if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
		d.classList.add('dark');
	}
})();
`;

interface RootContext {
	queryClient: QueryClient;
	session: Awaited<ReturnType<typeof getSession>> | null;
}

export const Route = createRootRouteWithContext<RootContext>()({
	beforeLoad: async () => {
		const session = await getSession();
		return { session };
	},
	component: RootComponent,
	head: () => ({
		links: [
			{
				href: '/manifest.json',
				rel: 'manifest',
			},
			{
				href: appCss,
				rel: 'stylesheet',
			},
			{
				href: 'https://fonts.googleapis.com',
				rel: 'preconnect',
			},
			{
				crossOrigin: 'anonymous',
				href: 'https://fonts.gstatic.com',
				rel: 'preconnect',
			},
			{
				href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
				rel: 'stylesheet',
			},
		],
		meta: [
			{ charSet: 'utf-8' },
			{
				content: 'width=device-width, initial-scale=1',
				name: 'viewport',
			},
			{
				content: 'PT Pro Hub — Smart Client Booking & Management',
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

function RootComponent() {
	return (
		<html
			className='font-sans antialiased'
			lang='en'
			suppressHydrationWarning>
			<head>
				<HeadContent />
			</head>
			<body className='bg-surface text-text-primary min-h-screen'>
				<Outlet />
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}
