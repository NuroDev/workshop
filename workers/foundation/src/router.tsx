import { QueryClient } from '@tanstack/react-query';
import { Link, createRouter as createTanStackRouter } from '@tanstack/react-router';
import type { JSX } from 'react';

import { routeTree } from '#routeTree.gen';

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

/**
 * Creates the TanStack Router instance with a fresh QueryClient and default context.
 *
 * @returns The configured TanStack Router instance.
 */
export function getRouter(): ReturnType<typeof createTanStackRouter> {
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
		defaultNotFoundComponent: DefaultNotFound,
		defaultPreload: 'intent',
		routeTree,
		scrollRestoration: true,
	});
}
