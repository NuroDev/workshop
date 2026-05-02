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

import appCss from '~/app.css?url';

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
		links: [{ href: appCss, rel: 'stylesheet' }],
		meta: [
			{ charSet: 'utf-8' },
			{ content: 'width=device-width, initial-scale=1', name: 'viewport' },
			{ content: 'pod — your AI employees', name: 'description' },
		],
	}),
});

function RootComponent(): JSX.Element {
	const { queryClient } = Route.useRouteContext();

	return (
		<QueryClientProvider client={queryClient}>
			<html
				className='dark'
				lang='en'
				suppressHydrationWarning>
				<head>
					<HeadContent />
				</head>
				<body className='h-screen w-screen overflow-hidden bg-neutral-950 text-neutral-100 antialiased'>
					<Outlet />
					<Scripts />
				</body>
			</html>
		</QueryClientProvider>
	);
}
