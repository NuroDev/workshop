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
				Your own Bluesky PDS
			</h1>

			<p className='text-text-secondary mt-4 max-w-lg text-lg'>
				Take control of your Bluesky identity and data. Get your own
				personal data server deployed in minutes — no technical
				knowledge required.
			</p>

			<div className='mt-8 flex gap-4'>
				<Link to='/register'>
					<Button size='lg'>Get started free</Button>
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
					description='Your posts, follows, and profile live on your own server. Move to another provider at any time.'
					title='Data sovereignty'
				/>
				<FeatureCard
					description='Each PDS runs on Cloudflare Workers with its own isolated storage. Your data is fully separated.'
					title='Complete isolation'
				/>
				<FeatureCard
					description='Walk through a guided setup — pick a handle, set a password, and your PDS is live.'
					title='One-click setup'
				/>
				<FeatureCard
					description='1 GB of blob storage free. After that, pay only for what you use.'
					title='Free to start'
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
