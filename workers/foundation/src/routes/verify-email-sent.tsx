import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

export const Route = createFileRoute('/verify-email-sent')({
	beforeLoad: ({ context }) => {
		if (context.session)
			throw redirect({
				to: '/dashboard',
			});
	},
	component: VerifyEmailSentPage,
});

function VerifyEmailSentPage(): JSX.Element {
	return (
		<div className='mx-auto max-w-sm py-12'>
			<h1 className='text-text-primary text-2xl font-bold'>Check your email</h1>

			<p className='text-text-secondary mt-1 text-sm'>
				We sent you a verification link. Click it to finish setting up your
				account. The link expires in 1 hour.
			</p>

			<p className='text-text-muted mt-6 text-center text-sm'>
				Already verified?{' '}
				<Link
					className='focus-ring text-accent rounded-sm hover:underline'
					to='/login'>
					Log in
				</Link>
			</p>
		</div>
	);
}
