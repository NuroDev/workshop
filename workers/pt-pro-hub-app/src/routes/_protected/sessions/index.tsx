import type { TrainingSession } from '@pt-pro-hub/database/types';
import { createFileRoute } from '@tanstack/react-router';
import { Calendar, Clock, Plus } from 'lucide-react';
import { useState } from 'react';
import { listSessions } from '~/actions/sessions.action';
import { cn } from '~/lib/cn';

export const Route = createFileRoute('/_protected/sessions/')({
	component: SessionsPage,
	loader: () => listSessions({ data: {} }),
});

const STATUS_COLORS: Record<string, string> = {
	cancelled: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
	completed:
		'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400',
	confirmed: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400',
	in_progress: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400',
	no_show: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400',
	scheduled: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-400',
};

function formatDate(date: Date | string | number): string {
	const d = new Date(date);
	return d.toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		weekday: 'short',
	});
}

function formatTime(date: Date | string | number): string {
	const d = new Date(date);
	return d.toLocaleTimeString('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
	});
}

function SessionsPage() {
	const result = Route.useLoaderData();
	const sessions = (result.data ?? []) as Array<TrainingSession>;

	const [statusFilter, setStatusFilter] = useState<string>('all');

	const filtered = sessions.filter(
		(s) => statusFilter === 'all' || s.status === statusFilter,
	);

	return (
		<div>
			<div className='mb-6 flex items-center justify-between'>
				<div>
					<h1 className='text-2xl font-bold'>Sessions</h1>
					<p className='text-text-secondary mt-1'>
						{sessions.length} session
						{sessions.length !== 1 ? 's' : ''}
					</p>
				</div>
				<button
					className='bg-accent hover:bg-accent-hover flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors'
					type='button'>
					<Plus size={16} />
					Book Session
				</button>
			</div>

			<div className='mb-6'>
				<select
					className='border-border bg-surface rounded-lg border px-3 py-2 text-sm'
					onChange={(e) => setStatusFilter(e.target.value)}
					value={statusFilter}>
					<option value='all'>All statuses</option>
					<option value='scheduled'>Scheduled</option>
					<option value='confirmed'>Confirmed</option>
					<option value='in_progress'>In Progress</option>
					<option value='completed'>Completed</option>
					<option value='cancelled'>Cancelled</option>
					<option value='no_show'>No Show</option>
				</select>
			</div>

			<div className='space-y-3'>
				{filtered.map((session) => (
					<div
						className='border-border hover:bg-surface-secondary flex items-center justify-between rounded-xl border p-4 transition-colors'
						key={session.id}>
						<div className='flex items-center gap-4'>
							<div className='bg-accent-light text-accent flex h-10 w-10 items-center justify-center rounded-lg'>
								<Calendar size={18} />
							</div>
							<div>
								<h3 className='font-medium'>{session.title}</h3>
								<div className='text-text-tertiary mt-1 flex items-center gap-3 text-xs'>
									<span>{formatDate(session.scheduledAt)}</span>
									<span>{formatTime(session.scheduledAt)}</span>
									<span className='flex items-center gap-1'>
										<Clock size={12} />
										{session.duration}min
									</span>
									{session.location && <span>{session.location}</span>}
								</div>
							</div>
						</div>
						<span
							className={cn(
								'rounded-full px-2.5 py-0.5 text-xs font-medium',
								STATUS_COLORS[session.status] ?? '',
							)}>
							{session.status.replace('_', ' ')}
						</span>
					</div>
				))}
			</div>

			{filtered.length === 0 && (
				<div className='text-text-tertiary py-12 text-center text-sm'>
					{sessions.length === 0
						? 'No sessions yet. Book your first session to get started.'
						: 'No sessions match your filter.'}
				</div>
			)}
		</div>
	);
}
