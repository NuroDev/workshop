import { Outlet, createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

export const Route = createFileRoute('/_protected')({
	beforeLoad: ({ context }) => {
		if (!context.session)
			throw redirect({
				to: '/login',
			});

		return {
			session: context.session,
		};
	},
	component: ProtectedLayout,
});

function ProtectedLayout(): JSX.Element {
	return <Outlet />;
}
