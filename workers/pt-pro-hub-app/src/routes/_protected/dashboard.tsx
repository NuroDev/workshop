import { createFileRoute } from '@tanstack/react-router';
import { Activity, Calendar, TrendingUp, Users } from 'lucide-react';

export const Route = createFileRoute('/_protected/dashboard')({
	component: DashboardPage,
});

const STATS = [
	{
		change: '+3 this week',
		icon: Users,
		label: 'Active Clients',
		value: '24',
	},
	{
		change: '5 today',
		icon: Calendar,
		label: 'Upcoming Sessions',
		value: '12',
	},
	{
		change: '94% compliance',
		icon: Activity,
		label: 'Workouts Completed',
		value: '48',
	},
	{
		change: '+12% this month',
		icon: TrendingUp,
		label: 'Revenue',
		value: '£2,340',
	},
] as const;

function DashboardPage() {
	return (
		<div>
			<div className='mb-8'>
				<h1 className='text-2xl font-bold'>Dashboard</h1>
				<p className='text-text-secondary mt-1'>
					Welcome back. Here&apos;s your overview.
				</p>
			</div>

			{/* Stats grid */}
			<div className='mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'>
				{STATS.map((stat) => (
					<div
						className='border-border rounded-xl border p-5'
						key={stat.label}>
						<div className='flex items-center justify-between'>
							<span className='text-text-secondary text-sm font-medium'>
								{stat.label}
							</span>
							<stat.icon
								className='text-text-tertiary'
								size={18}
							/>
						</div>
						<p className='mt-2 text-2xl font-bold'>{stat.value}</p>
						<p className='text-text-tertiary mt-1 text-xs'>{stat.change}</p>
					</div>
				))}
			</div>

			{/* Quick actions */}
			<div className='border-border rounded-xl border p-6'>
				<h2 className='mb-4 text-lg font-semibold'>Quick Actions</h2>
				<div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
					{['Add Client', 'Book Session', 'Create Workout', 'Log Progress'].map(
						(action) => (
							<button
								className='bg-surface-secondary hover:bg-surface-tertiary rounded-lg px-4 py-3 text-sm font-medium transition-colors'
								key={action}
								type='button'>
								{action}
							</button>
						),
					)}
				</div>
			</div>
		</div>
	);
}
