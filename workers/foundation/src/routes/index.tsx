import { Link, createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';
import { Button } from '~/components/ui/button';

export const Route = createFileRoute('/')({
	component: HomePage,
});

function HomePage(): JSX.Element {
	return (
		<div className='flex flex-col items-center py-16 text-center'>
			<h1 className='text-text-primary text-4xl font-bold tracking-tight'>
				TanStack Start + Cloudflare
			</h1>

			<p className='text-text-secondary mt-4 max-w-lg text-lg'>
				A full-stack example project using TanStack Start, Cloudflare Workers, D1,
				R2, Better Auth, Drizzle ORM, and Base UI.
			</p>

			<div className='mt-8 flex gap-4'>
				<Link to='/register'>
					<Button size='lg'>Get started</Button>
				</Link>
				<Link to='/login'>
					<Button
						size='lg'
						variant='secondary'>
						Log in
					</Button>
				</Link>
			</div>

			<div className='mt-16 grid w-full max-w-2xl grid-cols-1 gap-6 text-left sm:grid-cols-2'>
				<FeatureCard
					description='File-based routing with full type safety, server functions, and SSR.'
					title='TanStack Start'
				/>
				<FeatureCard
					description='Edge-first with D1 database, R2 storage, and Workers runtime.'
					title='Cloudflare Workers'
				/>
				<FeatureCard
					description='Email, password, and passkey authentication out of the box.'
					title='Better Auth'
				/>
				<FeatureCard
					description='Type-safe database access with automatic migrations.'
					title='Drizzle ORM'
				/>
			</div>
		</div>
	);
}

interface FeatureCardProps {
	description: string;
	title: string;
}

function FeatureCard({ description, title }: FeatureCardProps): JSX.Element {
	return (
		<div className='border-border rounded-lg border p-5'>
			<h3 className='text-text-primary font-semibold'>{title}</h3>
			<p className='text-text-secondary mt-1 text-sm'>{description}</p>
		</div>
	);
}
