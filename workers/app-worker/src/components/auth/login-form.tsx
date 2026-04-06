import { Link, useNavigate } from '@tanstack/react-router';
import { type JSX, type SubmitEvent, useState } from 'react';
import { PasskeyButton } from '~/components/auth/passkey-button';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { signIn } from '~/lib/auth/client';

export function LoginForm(): JSX.Element {
	const navigate = useNavigate();

	const [email, setEmail] = useState<string>('');
	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
	const [password, setPassword] = useState<string>('');

	async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setError('');
		setLoading(true);

		const result = await signIn.email({
			email,
			password,
		});

		setLoading(false);

		if (result.error) {
			setError(result.error.message ?? 'Login failed');
			return;
		}

		if (result.data?.twoFactorRedirect) {
			navigate({ to: '/two-factor' });
			return;
		}

		navigate({
			to: '/dashboard',
		});
	}

	return (
		<div className='space-y-6'>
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
				<div>
					<InputField
						autoComplete='current-password'
						label='Password'
						name='password'
						onChange={(e) => setPassword(e.target.value)}
						placeholder='Your password'
						required
						type='password'
						value={password}
					/>
					<div className='mt-1 text-right'>
						<Link
							className='focus-ring text-accent rounded-sm text-sm hover:underline'
							to='/forgot-password'>
							Forgot password?
						</Link>
					</div>
				</div>

				{error && <p className='text-danger text-sm'>{error}</p>}

				<Button
					className='w-full'
					disabled={loading}
					type='submit'>
					{loading ? 'Logging in...' : 'Log in'}
				</Button>
			</form>

			<div className='relative'>
				<div className='absolute inset-0 flex items-center'>
					<div className='border-border w-full border-t' />
				</div>
				<div className='relative flex justify-center text-xs uppercase'>
					<span className='bg-surface text-text-muted px-2'>
						Or continue with
					</span>
				</div>
			</div>

			<PasskeyButton mode='signin' />
		</div>
	);
}
