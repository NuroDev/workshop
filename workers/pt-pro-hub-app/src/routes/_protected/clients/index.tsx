import { createFileRoute, Link } from '@tanstack/react-router';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { cn } from '~/lib/cn';

export const Route = createFileRoute('/_protected/clients/')({
	component: ClientsListPage,
});

// TODO: Replace with real API call via server function
const MOCK_CLIENTS = [
	{
		email: 'john@example.com',
		firstName: 'John',
		id: 'cli_1',
		lastName: 'Smith',
		status: 'active' as const,
	},
	{
		email: 'sarah@example.com',
		firstName: 'Sarah',
		id: 'cli_2',
		lastName: 'Johnson',
		status: 'active' as const,
	},
	{
		email: 'mike@example.com',
		firstName: 'Mike',
		id: 'cli_3',
		lastName: 'Williams',
		status: 'inactive' as const,
	},
];

function ClientsListPage() {
	const [search, setSearch] = useState('');
	const [statusFilter, setStatusFilter] = useState<string>('all');

	const filtered = MOCK_CLIENTS.filter((c) => {
		const matchesSearch =
			!search ||
			`${c.firstName} ${c.lastName}`.toLowerCase().includes(search.toLowerCase());
		const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
		return matchesSearch && matchesStatus;
	});

	return (
		<div>
			<div className='mb-6 flex items-center justify-between'>
				<div>
					<h1 className='text-2xl font-bold'>Clients</h1>
					<p className='text-text-secondary mt-1'>Manage your client roster</p>
				</div>
				<button
					className='bg-accent hover:bg-accent-hover flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors'
					type='button'>
					<Plus size={16} />
					Add Client
				</button>
			</div>

			{/* Filters */}
			<div className='mb-6 flex gap-3'>
				<div className='relative flex-1'>
					<Search
						className='text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2'
						size={16}
					/>
					<input
						className='border-border bg-surface focus:border-accent w-full rounded-lg border py-2 pr-3 pl-9 text-sm transition-colors outline-none'
						onChange={(e) => setSearch(e.target.value)}
						placeholder='Search clients...'
						type='text'
						value={search}
					/>
				</div>
				<select
					className='border-border bg-surface rounded-lg border px-3 py-2 text-sm'
					onChange={(e) => setStatusFilter(e.target.value)}
					value={statusFilter}>
					<option value='all'>All statuses</option>
					<option value='active'>Active</option>
					<option value='inactive'>Inactive</option>
					<option value='archived'>Archived</option>
				</select>
			</div>

			{/* Client list */}
			<div className='border-border overflow-hidden rounded-xl border'>
				<table className='w-full'>
					<thead>
						<tr className='border-border bg-surface-secondary border-b'>
							<th className='px-4 py-3 text-left text-xs font-semibold tracking-wider uppercase'>
								Name
							</th>
							<th className='px-4 py-3 text-left text-xs font-semibold tracking-wider uppercase'>
								Email
							</th>
							<th className='px-4 py-3 text-left text-xs font-semibold tracking-wider uppercase'>
								Status
							</th>
							<th className='px-4 py-3 text-right text-xs font-semibold tracking-wider uppercase'>
								Actions
							</th>
						</tr>
					</thead>
					<tbody className='divide-border divide-y'>
						{filtered.map((client) => (
							<tr
								className='hover:bg-surface-secondary transition-colors'
								key={client.id}>
								<td className='px-4 py-3 font-medium'>
									{client.firstName} {client.lastName}
								</td>
								<td className='text-text-secondary px-4 py-3 text-sm'>
									{client.email}
								</td>
								<td className='px-4 py-3'>
									<span
										className={cn(
											'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
											client.status === 'active'
												? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
												: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
										)}>
										{client.status}
									</span>
								</td>
								<td className='px-4 py-3 text-right'>
									<Link
										className='text-accent text-sm font-medium'
										to='/clients/$clientId'
										params={{
											clientId: client.id,
										}}>
										View
									</Link>
								</td>
							</tr>
						))}
					</tbody>
				</table>

				{filtered.length === 0 && (
					<div className='text-text-tertiary py-12 text-center text-sm'>
						No clients found
					</div>
				)}
			</div>
		</div>
	);
}
