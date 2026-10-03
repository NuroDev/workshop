import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

import { ForgotPasswordForm } from '#components/auth/forgot-password-form';

export const Route = createFileRoute('/forgot-password')({
	beforeLoad: ({ context }) => {
		if (context.session)
			throw redirect({
				to: '/dashboard',
			});
	},
	component: ForgotPasswordPage,
});

function ForgotPasswordPage(): JSX.Element {
	return (
		<div className='mx-auto max-w-sm py-12'>
			<h1 className='text-text-primary text-2xl font-bold'>Reset your password</h1>

			<p className='text-text-secondary mt-1 text-sm'>
				Enter your email and we&apos;ll send you a link to reset your password.
			</p>

			<div className='mt-6'>
				<ForgotPasswordForm />
			</div>

			<p className='text-text-muted mt-6 text-center text-sm'>
				Remember your password?{' '}
				<Link
					className='focus-ring text-accent rounded-sm hover:underline'
					to='/login'>
					Log in
				</Link>
			</p>
		</div>
	);
}
