import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import {
	activateInstance,
	deleteInstance,
	listInstances,
	suspendInstance,
} from '~/actions/admin.action';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import type { pdsInstance } from '~/db/schema';

type PdsInstanceRow = Pick<
	typeof pdsInstance.$inferSelect,
	| 'createdAt'
	| 'did'
	| 'handle'
	| 'id'
	| 'pdsHostname'
	| 'provisioningError'
	| 'status'
	| 'tier'
	| 'userId'
>;

export const Route = createFileRoute('/_protected/admin/instances')({
	component: AdminInstancesPage,
	loader: async () => {
		const data = await listInstances({ data: {} });
		return data;
	},
});

const STATUS_BADGE: Record<string, { className: string; label: string }> = {
	active: { className: 'bg-green-500/10 text-green-500', label: 'Active' },
	deactivated: { className: 'bg-yellow-500/10 text-yellow-500', label: 'Deactivated' },
	error: { className: 'bg-red-500/10 text-red-500', label: 'Error' },
	provisioning: { className: 'bg-blue-500/10 text-blue-500', label: 'Provisioning' },
	suspended: { className: 'bg-red-500/10 text-red-500', label: 'Suspended' },
};

function AdminInstancesPage(): JSX.Element {
	const { instances, total } = Route.useLoaderData() as {
		instances: Array<PdsInstanceRow>;
		total: number;
	};
	const navigate = useNavigate();
	const [search, setSearch] = useState('');
	const [actionLoading, setActionLoading] = useState<string | null>(null);

	async function handleSuspend(id: string) {
		setActionLoading(id);
		try {
			await suspendInstance({ data: id });
			toast('Instance suspended.', { type: 'success' });
			navigate({ to: '/admin/instances' });
		} catch (err) {
			toast(err instanceof Error ? err.message : 'Failed', {
				type: 'error',
			});
		} finally {
			setActionLoading(null);
		}
	}

	async function handleActivate(id: string) {
		setActionLoading(id);
		try {
			await activateInstance({ data: id });
			toast('Instance activated.', { type: 'success' });
			navigate({ to: '/admin/instances' });
		} catch (err) {
			toast(err instanceof Error ? err.message : 'Failed', {
				type: 'error',
			});
		} finally {
			setActionLoading(null);
		}
	}

	async function handleDelete(id: string) {
		if (!confirm('Delete this PDS instance and all its data?')) return;
		setActionLoading(id);
		try {
			await deleteInstance({ data: id });
			toast('Instance deleted.', { type: 'success' });
			navigate({ to: '/admin/instances' });
		} catch (err) {
			toast(err instanceof Error ? err.message : 'Failed', {
				type: 'error',
			});
		} finally {
			setActionLoading(null);
		}
	}

	return (
		<div>
			<div className='flex items-center justify-between'>
				<div>
					<h1 className='text-text-primary text-2xl font-bold'>
						PDS Instances
					</h1>
					<p className='text-text-secondary mt-1 text-sm'>
						{total} total instances
					</p>
				</div>
			</div>

			<div className='mt-6'>
				<InputField
					label='Search'
					onChange={(e) => setSearch((e.target as HTMLInputElement).value)}
					placeholder='Search by hostname, handle, or DID...'
					value={search}
				/>
			</div>

			<div className='mt-6'>
				<table className='w-full'>
					<thead>
						<tr className='border-border border-b text-left'>
							<th className='text-text-muted pb-2 text-xs font-medium'>
								Hostname
							</th>
							<th className='text-text-muted pb-2 text-xs font-medium'>
								Handle
							</th>
							<th className='text-text-muted pb-2 text-xs font-medium'>
								Status
							</th>
							<th className='text-text-muted pb-2 text-xs font-medium'>
								Tier
							</th>
							<th className='text-text-muted pb-2 text-right text-xs font-medium'>
								Actions
							</th>
						</tr>
					</thead>
					<tbody className='divide-border divide-y'>
						{instances
							.filter(
								(i) =>
									!search ||
									i.pdsHostname.includes(search) ||
									i.handle.includes(search) ||
									i.did.includes(search),
							)
							.map((instance) => {
								const badge =
									STATUS_BADGE[instance.status] ?? STATUS_BADGE.error;
								const isLoading = actionLoading === instance.id;

								return (
									<tr key={instance.id}>
										<td className='text-text-primary py-3 font-mono text-sm'>
											{instance.pdsHostname}
										</td>
										<td className='text-text-secondary py-3 text-sm'>
											@{instance.handle}
										</td>
										<td className='py-3'>
											<span
												className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>
												{badge.label}
											</span>
										</td>
										<td className='text-text-secondary py-3 text-sm capitalize'>
											{instance.tier}
										</td>
										<td className='py-3 text-right'>
											<div className='flex justify-end gap-1'>
												{instance.status === 'active' && (
													<Button
														disabled={isLoading}
														onClick={() =>
															handleSuspend(instance.id)
														}
														size='sm'
														variant='ghost'>
														Suspend
													</Button>
												)}
												{instance.status === 'suspended' && (
													<Button
														disabled={isLoading}
														onClick={() =>
															handleActivate(instance.id)
														}
														size='sm'
														variant='ghost'>
														Activate
													</Button>
												)}
												<Button
													disabled={isLoading}
													onClick={() =>
														handleDelete(instance.id)
													}
													size='sm'
													variant='danger'>
													Delete
												</Button>
											</div>
										</td>
									</tr>
								);
							})}
					</tbody>
				</table>
			</div>
		</div>
	);
}
