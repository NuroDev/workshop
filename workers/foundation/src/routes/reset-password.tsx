import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';
import { z } from 'zod';

import { ResetPasswordForm } from '#components/auth/reset-password-form';

const ResetPasswordSearch = z.object({
	token: z.string().optional(),
});

export const Route = createFileRoute('/reset-password')({
	beforeLoad: ({ context }) => {
		if (context.session)
			throw redirect({
				to: '/dashboard',
			});
	},
	component: ResetPasswordPage,
	validateSearch: ResetPasswordSearch,
});

function ResetPasswordPage(): JSX.Element {
	const { token } = Route.useSearch();

	if (!token)
		return (
			<div className='mx-auto max-w-sm py-12 text-center'>
				<h1 className='text-text-primary text-2xl font-bold'>
					Invalid reset link
				</h1>

				<p className='text-text-secondary mt-2 text-sm'>
					This password reset link is invalid or has expired.
				</p>

				<p className='text-text-muted mt-6 text-sm'>
					<Link
						className='focus-ring text-accent rounded-sm hover:underline'
						to='/forgot-password'>
						Request a new reset link
					</Link>
				</p>
			</div>
		);

	return (
		<div className='mx-auto max-w-sm py-12'>
			<h1 className='text-text-primary text-2xl font-bold'>Set a new password</h1>

			<p className='text-text-secondary mt-1 text-sm'>
				Enter your new password below.
			</p>

			<div className='mt-6'>
				<ResetPasswordForm token={token} />
			</div>
		</div>
	);
}
