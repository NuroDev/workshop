import type { Exercise } from '@pt-pro-hub/database/types';
import { createFileRoute } from '@tanstack/react-router';
import { Dumbbell, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { listExercises } from '~/actions/exercises.action';
import { cn } from '~/lib/cn';

export const Route = createFileRoute('/_protected/exercises/')({
	component: ExercisesPage,
	loader: () => listExercises({ data: {} }),
});

const CATEGORY_LABELS: Record<string, string> = {
	band: 'Band',
	barbell: 'Barbell',
	bodyweight: 'Bodyweight',
	cable: 'Cable',
	cardio: 'Cardio',
	dumbbell: 'Dumbbell',
	flexibility: 'Flexibility',
	kettlebell: 'Kettlebell',
	machine: 'Machine',
	olympic: 'Olympic',
	other: 'Other',
	plyometric: 'Plyometric',
	strength: 'Strength',
};

function ExercisesPage() {
	const result = Route.useLoaderData();
	const exercises = (result.data ?? []) as Array<Exercise>;

	const [search, setSearch] = useState('');
	const [categoryFilter, setCategoryFilter] = useState<string>('all');

	const filtered = exercises.filter((e) => {
		const matchesSearch =
			!search || e.name.toLowerCase().includes(search.toLowerCase());
		const matchesCategory = categoryFilter === 'all' || e.category === categoryFilter;
		return matchesSearch && matchesCategory;
	});

	return (
		<div>
			<div className='mb-6 flex items-center justify-between'>
				<div>
					<h1 className='text-2xl font-bold'>Exercise Library</h1>
					<p className='text-text-secondary mt-1'>
						{exercises.length} exercise
						{exercises.length !== 1 ? 's' : ''}
					</p>
				</div>
				<button
					className='bg-accent hover:bg-accent-hover flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors'
					type='button'>
					<Plus size={16} />
					Add Exercise
				</button>
			</div>

			<div className='mb-6 flex gap-3'>
				<div className='relative flex-1'>
					<Search
						className='text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2'
						size={16}
					/>
					<input
						className='border-border bg-surface focus:border-accent w-full rounded-lg border py-2 pr-3 pl-9 text-sm transition-colors outline-none'
						onChange={(e) => setSearch(e.target.value)}
						placeholder='Search exercises...'
						type='text'
						value={search}
					/>
				</div>
				<select
					className='border-border bg-surface rounded-lg border px-3 py-2 text-sm'
					onChange={(e) => setCategoryFilter(e.target.value)}
					value={categoryFilter}>
					<option value='all'>All categories</option>
					{Object.entries(CATEGORY_LABELS).map(([value, label]) => (
						<option
							key={value}
							value={value}>
							{label}
						</option>
					))}
				</select>
			</div>

			<div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
				{filtered.map((exercise) => (
					<div
						className='border-border hover:bg-surface-secondary rounded-xl border p-4 transition-colors'
						key={exercise.id}>
						<div className='flex items-start gap-3'>
							<div className='bg-accent-light text-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-lg'>
								<Dumbbell size={18} />
							</div>
							<div className='min-w-0 flex-1'>
								<h3 className='truncate font-medium'>{exercise.name}</h3>
								<div className='text-text-tertiary mt-1 flex items-center gap-2 text-xs'>
									<span
										className={cn(
											'rounded-full px-2 py-0.5',
											'bg-surface-tertiary',
										)}>
										{CATEGORY_LABELS[exercise.category] ??
											exercise.category}
									</span>
									{exercise.primaryMuscleGroup && (
										<span>
											{exercise.primaryMuscleGroup.replace(
												'_',
												' ',
											)}
										</span>
									)}
									{exercise.difficulty && (
										<span className='capitalize'>
											{exercise.difficulty}
										</span>
									)}
								</div>
							</div>
						</div>
					</div>
				))}
			</div>

			{filtered.length === 0 && (
				<div className='text-text-tertiary py-12 text-center text-sm'>
					{exercises.length === 0
						? 'No exercises yet. Add your first exercise to build your library.'
						: 'No exercises match your search.'}
				</div>
			)}
		</div>
	);
}
