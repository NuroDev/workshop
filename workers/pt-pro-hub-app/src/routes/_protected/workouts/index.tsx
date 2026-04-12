import type { Workout } from '@pt-pro-hub/database/types';
import { createFileRoute } from '@tanstack/react-router';
import { Clock, Plus } from 'lucide-react';
import { useState } from 'react';
import { listWorkouts } from '~/actions/workouts.action';
import { cn } from '~/lib/cn';

export const Route = createFileRoute('/_protected/workouts/')({
	component: WorkoutsPage,
	loader: () => listWorkouts({ data: {} }),
});

function WorkoutsPage() {
	const result = Route.useLoaderData();
	const workouts = (result.data ?? []) as Array<Workout>;

	const [filter, setFilter] = useState<'all' | 'templates' | 'assigned'>('all');

	const filtered = workouts.filter((w) => {
		if (filter === 'templates') return w.isTemplate;
		if (filter === 'assigned') return !w.isTemplate;
		return true;
	});

	return (
		<div>
			<div className='mb-6 flex items-center justify-between'>
				<div>
					<h1 className='text-2xl font-bold'>Workouts</h1>
					<p className='text-text-secondary mt-1'>
						{workouts.length} workout
						{workouts.length !== 1 ? 's' : ''}
					</p>
				</div>
				<button
					className='bg-accent hover:bg-accent-hover flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors'
					type='button'>
					<Plus size={16} />
					Create Workout
				</button>
			</div>

			<div className='mb-6 flex gap-2'>
				{(
					[
						['all', 'All'],
						['templates', 'Templates'],
						['assigned', 'Assigned'],
					] as const
				).map(([value, label]) => (
					<button
						className={cn(
							'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
							filter === value
								? 'bg-accent text-white'
								: 'bg-surface-secondary text-text-secondary hover:text-text-primary',
						)}
						key={value}
						onClick={() => setFilter(value)}
						type='button'>
						{label}
					</button>
				))}
			</div>

			<div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
				{filtered.map((workout) => (
					<div
						className='border-border hover:bg-surface-secondary rounded-xl border p-5 transition-colors'
						key={workout.id}>
						<div className='mb-3 flex items-start justify-between'>
							<h3 className='font-semibold'>{workout.name}</h3>
							{workout.isTemplate && (
								<span className='rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-400'>
									Template
								</span>
							)}
						</div>
						{workout.description && (
							<p className='text-text-secondary mb-3 line-clamp-2 text-sm'>
								{workout.description}
							</p>
						)}
						<div className='text-text-tertiary flex items-center gap-3 text-xs'>
							{workout.type && (
								<span className='capitalize'>{workout.type}</span>
							)}
							{workout.estimatedDuration && (
								<span className='flex items-center gap-1'>
									<Clock size={12} />
									{workout.estimatedDuration}min
								</span>
							)}
							{workout.difficulty && (
								<span className='capitalize'>{workout.difficulty}</span>
							)}
						</div>
					</div>
				))}
			</div>

			{filtered.length === 0 && (
				<div className='text-text-tertiary py-12 text-center text-sm'>
					{workouts.length === 0
						? 'No workouts yet. Create your first workout to get started.'
						: 'No workouts match your filter.'}
				</div>
			)}
		</div>
	);
}
