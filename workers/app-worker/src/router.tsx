import { QueryClient } from '@tanstack/react-query';
import { Link, createRouter as createTanStackRouter } from '@tanstack/react-router';
import type { JSX } from 'react';
import { OfflinePage } from '~/components/offline-page';
import { useOnlineStatus } from '~/hooks/use-online-status';
import { routeTree } from '~/routeTree.gen';

function DefaultNotFound(): JSX.Element {
	return (
		<div className='flex flex-col items-center py-16 text-center'>
			<h1 className='text-text-primary text-4xl font-bold'>404</h1>
			<p className='text-text-secondary mt-2 text-lg'>Page not found</p>
			<Link
				className='focus-ring text-accent mt-4 rounded-md hover:underline'
				to='/'>
				Go home
			</Link>
		</div>
	);
}

function DefaultError({ error }: { error: Error }): JSX.Element {
	const isOnline = useOnlineStatus();

	if (!isOnline) return <OfflinePage />;

	return (
		<div className='flex flex-col items-center py-16 text-center'>
			<h1 className='text-text-primary text-4xl font-bold'>Something went wrong</h1>
			<p className='text-text-secondary mt-2 max-w-md text-lg'>{error.message}</p>
			<Link
				className='focus-ring text-accent mt-4 rounded-md hover:underline'
				to='/'>
				Go home
			</Link>
		</div>
	);
}

export function getRouter() {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: {
				staleTime: 60 * 1000,
			},
		},
	});

	return createTanStackRouter({
		context: {
			accentColor: 'blue',
			queryClient,
			session: null,
			theme: 'system',
		},
		defaultErrorComponent: DefaultError,
		defaultNotFoundComponent: DefaultNotFound,
		defaultPreload: 'intent',
		routeTree,
		scrollRestoration: true,
	});
}
