import { type JSX, type SubmitEvent, useState } from 'react';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import { authClient } from '~/lib/auth/client';

/**
 * Form that requests a password-reset email for the entered address.
 */
export function ForgotPasswordForm(): JSX.Element {
	const [email, setEmail] = useState<string>('');
	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
	const [sent, setSent] = useState<boolean>(false);

	async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setError('');
		setLoading(true);

		const result = await authClient.requestPasswordReset({
			email,
			redirectTo: '/reset-password',
		});

		setLoading(false);

		if (result.error) {
			const message = result.error.message ?? 'Failed to send reset email';
			setError(message);
			toast(message, { type: 'error' });
			return;
		}

		setSent(true);
	}

	if (sent)
		return (
			<div className='space-y-2 text-center'>
				<p className='text-text-primary text-sm'>
					If an account with that email exists, we sent a password reset link.
				</p>
				<p className='text-text-muted text-sm'>
					Check your inbox and follow the link to reset your password.
				</p>
			</div>
		);

	return (
		<form
			className='space-y-4'
			onSubmit={handleSubmit}>
			<InputField
				autoComplete='email'
				label='Email'
				name='email'
				onChange={(e) => setEmail(e.target.value)}
				placeholder='you@example.com'
				required
				type='email'
				value={email}
			/>

			{error && <p className='text-danger text-sm'>{error}</p>}

			<Button
				className='w-full'
				disabled={loading}
				type='submit'>
				{loading ? 'Sending...' : 'Send reset link'}
			</Button>
		</form>
	);
}
