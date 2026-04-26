import { createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';

export const Route = createFileRoute('/_protected/dashboard')({
	component: DashboardPage,
});

function DashboardPage(): JSX.Element {
	const { session } = Route.useRouteContext();

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Dashboard</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Welcome back, {session.user.name}.
			</p>

			<div className='mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2'>
				<div className='border-border rounded-lg border p-5'>
					<h3 className='text-text-muted text-sm font-medium'>Account</h3>
					<dl className='mt-3 space-y-2'>
						<div>
							<dt className='text-text-muted text-xs'>Name</dt>
							<dd className='text-text-primary text-sm'>
								{session.user.name}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>Email</dt>
							<dd className='text-text-primary text-sm'>
								{session.user.email}
							</dd>
						</div>
					</dl>
				</div>

				<div className='border-border rounded-lg border p-5'>
					<h3 className='text-text-muted text-sm font-medium'>Session</h3>
					<dl className='mt-3 space-y-2'>
						<div>
							<dt className='text-text-muted text-xs'>Session ID</dt>
							<dd className='text-text-primary truncate font-mono text-xs'>
								{session.session.id}
							</dd>
						</div>
						<div>
							<dt className='text-text-muted text-xs'>Expires at</dt>
							<dd className='text-text-primary text-sm'>
								{new Date(session.session.expiresAt).toLocaleDateString()}
							</dd>
						</div>
					</dl>
				</div>
			</div>
		</div>
	);
}
