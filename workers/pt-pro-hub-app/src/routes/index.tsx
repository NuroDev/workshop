import { createFileRoute, Link } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
	component: HomePage,
});

function HomePage() {
	return (
		<div className='flex min-h-screen flex-col items-center justify-center gap-8 px-4'>
			<div className='text-center'>
				<h1 className='text-4xl font-bold tracking-tight'>PT Pro Hub</h1>
				<p className='text-text-secondary mt-3 text-lg'>
					Smart Client Booking & Management for Personal Trainers
				</p>
			</div>

			<div className='flex gap-4'>
				<Link
					className='bg-accent hover:bg-accent-hover rounded-lg px-6 py-3 font-semibold text-white transition-colors'
					to='/login'>
					Sign In
				</Link>
				<Link
					className='border-border hover:bg-surface-secondary rounded-lg border px-6 py-3 font-semibold transition-colors'
					to='/dashboard'>
					Dashboard
				</Link>
			</div>
		</div>
	);
}
