import { Link, createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';
import { getAdminOverview } from '~/actions/admin.action';
import { Button } from '~/components/ui/button';

export const Route = createFileRoute('/_protected/admin/')({
	component: AdminOverviewPage,
	loader: async () => {
		const overview = await getAdminOverview();
		return { overview };
	},
});

function AdminOverviewPage(): JSX.Element {
	const { overview } = Route.useLoaderData();

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Admin Dashboard</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Platform overview and management.
			</p>

			<div className='mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4'>
				<StatCard
					label='Total Users'
					value={overview.users}
				/>
				<StatCard
					label='PDS Instances'
					value={overview.instances.total}
				/>
				<StatCard
					label='Active'
					value={overview.instances.active}
				/>
				<StatCard
					className='text-red-500'
					label='Suspended'
					value={overview.instances.suspended}
				/>
			</div>

			<div className='mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3'>
				<div className='border-border rounded-lg border p-5'>
					<h3 className='text-text-muted text-sm font-medium'>By Status</h3>
					<dl className='mt-3 space-y-2'>
						<StatusRow
							count={overview.instances.active}
							label='Active'
						/>
						<StatusRow
							count={overview.instances.provisioning}
							label='Provisioning'
						/>
						<StatusRow
							count={overview.instances.suspended}
							label='Suspended'
						/>
						<StatusRow
							count={overview.instances.error}
							label='Error'
						/>
					</dl>
				</div>

				<div className='border-border col-span-2 rounded-lg border p-5'>
					<h3 className='text-text-muted text-sm font-medium'>Quick Actions</h3>
					<div className='mt-3 flex gap-3'>
						<Link to='/admin/instances'>
							<Button
								size='sm'
								variant='secondary'>
								View All Instances
							</Button>
						</Link>
					</div>
				</div>
			</div>
		</div>
	);
}

function StatCard({
	className,
	label,
	value,
}: {
	className?: string;
	label: string;
	value: number;
}): JSX.Element {
	return (
		<div className='border-border rounded-lg border p-5'>
			<p className='text-text-muted text-xs font-medium'>{label}</p>
			<p className={`text-text-primary mt-1 text-2xl font-bold ${className ?? ''}`}>
				{value.toLocaleString()}
			</p>
		</div>
	);
}

function StatusRow({ count, label }: { count: number; label: string }): JSX.Element {
	return (
		<div className='flex justify-between text-sm'>
			<span className='text-text-secondary'>{label}</span>
			<span className='text-text-primary font-medium'>{count}</span>
		</div>
	);
}
