import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';

import { RegisterForm } from '#components/auth/register-form';

export const Route = createFileRoute('/register')({
	beforeLoad: ({ context }) => {
		if (context.session)
			throw redirect({
				to: '/dashboard',
			});
	},
	component: RegisterPage,
});

function RegisterPage(): JSX.Element {
	return (
		<div className='mx-auto max-w-sm py-12'>
			<h1 className='text-text-primary text-2xl font-bold'>Create account</h1>

			<p className='text-text-secondary mt-1 text-sm'>
				Get started with your new account.
			</p>

			<div className='mt-6'>
				<RegisterForm />
			</div>

			<p className='text-text-muted mt-6 text-center text-sm'>
				Already have an account?{' '}
				<Link
					className='focus-ring text-accent rounded-sm hover:underline'
					to='/login'>
					Log in
				</Link>
			</p>
		</div>
	);
}
