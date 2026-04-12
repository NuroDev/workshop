import { Link, createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';
import { getUserPds } from '~/actions/pds.action';
import { PdsDashboard } from '~/components/pds/pds-dashboard';
import { Button } from '~/components/ui/button';

export const Route = createFileRoute('/_protected/dashboard')({
	component: DashboardPage,
	loader: async () => {
		const pds = await getUserPds();
		return { pds };
	},
});

function DashboardPage(): JSX.Element {
	const { session } = Route.useRouteContext();
	const { pds } = Route.useLoaderData();

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Dashboard</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Welcome back, {session.user.name}.
			</p>

			<div className='mt-8'>
				{pds ? (
					<PdsDashboard pds={pds} />
				) : (
					<div className='border-border rounded-lg border p-8 text-center'>
						<h2 className='text-text-primary text-lg font-semibold'>
							No PDS yet
						</h2>
						<p className='text-text-secondary mx-auto mt-2 max-w-md text-sm'>
							Create your own personal data server to take control of your
							Bluesky identity and data.
						</p>
						<div className='mt-4 flex justify-center gap-3'>
							<Link to='/pds/new'>
								<Button>Create New PDS</Button>
							</Link>
							<Link to='/pds/migrate'>
								<Button variant='secondary'>
									Migrate Existing Account
								</Button>
							</Link>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
