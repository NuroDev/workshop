import type { Client } from '@pt-pro-hub/database/types';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, Mail, Phone } from 'lucide-react';
import { getClient } from '~/actions/clients.action';

export const Route = createFileRoute('/_protected/clients/$clientId')({
	loader: ({ params }) => getClient({ data: params.clientId }),
	component: ClientDetailPage,
});

function ClientDetailPage() {
	const result = Route.useLoaderData();
	const client = result.data as Client | null;

	if (!client) {
		return (
			<div className='text-text-tertiary py-12 text-center'>Client not found.</div>
		);
	}

	return (
		<div>
			<Link
				className='text-text-secondary hover:text-text-primary mb-6 inline-flex items-center gap-1 text-sm'
				to='/clients'>
				<ArrowLeft size={14} />
				Back to clients
			</Link>

			<div className='border-border mb-8 rounded-xl border p-6'>
				<div className='flex items-start justify-between'>
					<div>
						<h1 className='text-2xl font-bold'>
							{client.firstName} {client.lastName}
						</h1>
						<div className='text-text-secondary mt-2 flex items-center gap-4 text-sm'>
							{client.email && (
								<span className='flex items-center gap-1'>
									<Mail size={14} />
									{client.email}
								</span>
							)}
							{client.phone && (
								<span className='flex items-center gap-1'>
									<Phone size={14} />
									{client.phone}
								</span>
							)}
						</div>
						{client.notes && (
							<p className='text-text-secondary mt-3 text-sm'>
								{client.notes}
							</p>
						)}
					</div>
					<span className='inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'>
						{client.status}
					</span>
				</div>
			</div>

			<div className='grid grid-cols-2 gap-4 lg:grid-cols-4'>
				{['Workouts', 'Sessions', 'Progress', 'Nutrition'].map((tab) => (
					<div
						className='border-border hover:bg-surface-secondary cursor-pointer rounded-xl border p-5 text-center transition-colors'
						key={tab}>
						<p className='text-text-secondary text-sm'>{tab}</p>
						<p className='mt-1 text-xl font-bold'>—</p>
					</div>
				))}
			</div>
		</div>
	);
}
