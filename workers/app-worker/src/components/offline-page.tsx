import type { JSX } from 'react';
import { Button } from '~/components/ui/button';

export function OfflinePage(): JSX.Element {
	return (
		<div className='flex flex-col items-center space-y-4 py-16 text-center'>
			<h1 className='text-text-primary text-4xl font-bold'>You&apos;re offline</h1>

			<p className='text-text-secondary mt-2 max-w-md text-lg'>
				It looks like you&apos;ve lost your connection. Check your network and try
				again.
			</p>

			<Button
				onClick={() => window.location.reload()}
				type='button'>
				Try again
			</Button>
		</div>
	);
}
