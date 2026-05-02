import { QueryClient } from '@tanstack/react-query';
import { Link, createRouter as createTanStackRouter } from '@tanstack/react-router';
import type { JSX } from 'react';
import { routeTree } from '~/routeTree.gen';

function DefaultNotFound(): JSX.Element {
	return (
		<div className='flex flex-col items-center py-16 text-center text-neutral-200'>
			<h1 className='text-4xl font-bold'>404</h1>
			<p className='mt-2 text-lg text-neutral-400'>Page not found</p>
			<Link
				className='mt-4 rounded-md text-neutral-100 hover:underline'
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
			queryClient,
			session: null,
		},
		defaultNotFoundComponent: DefaultNotFound,
		defaultPreload: 'intent',
		routeTree,
		scrollRestoration: true,
	});
}
