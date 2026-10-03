import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

import { LoginForm } from '#components/auth/login-form';

export const Route = createFileRoute('/login')({
	beforeLoad: ({ context }) => {
		if (context.session)
			throw redirect({
				to: '/dashboard',
			});
	},
	component: LoginPage,
});

function LoginPage(): JSX.Element {
	return (
		<div className='mx-auto max-w-sm py-12'>
			<h1 className='text-text-primary text-2xl font-bold'>Log in</h1>

			<p className='text-text-secondary mt-1 text-sm'>
				Welcome back. Log in to your account.
			</p>

			<div className='mt-6'>
				<LoginForm />
			</div>

			<p className='text-text-muted mt-6 text-center text-sm'>
				Don&apos;t have an account?{' '}
				<Link
					className='focus-ring text-accent rounded-sm hover:underline'
					to='/register'>
					Register
				</Link>
			</p>
		</div>
	);
}
