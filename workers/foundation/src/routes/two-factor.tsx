import { createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';
import { TwoFactorForm } from '~/components/auth/two-factor-form';

export const Route = createFileRoute('/two-factor')({
	beforeLoad: ({ context }) => {
		if (context.session)
			throw redirect({
				to: '/dashboard',
			});
	},
	component: TwoFactorPage,
});

function TwoFactorPage(): JSX.Element {
	return (
		<div className='mx-auto max-w-sm py-12'>
			<h1 className='text-text-primary text-2xl font-bold'>
				Two-factor authentication
			</h1>

			<p className='text-text-secondary mt-1 text-sm'>
				Enter the code from your authenticator app to continue.
			</p>

			<div className='mt-6'>
				<TwoFactorForm />
			</div>
		</div>
	);
}
