import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { signIn } from '~/lib/auth/client';

export const Route = createFileRoute('/login')({
	component: LoginPage,
});

function LoginPage() {
	const navigate = useNavigate();
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);

		const result = await signIn.email({
			email,
			password,
		});

		if (result.error) {
			setError(result.error.message ?? 'Sign in failed');
			setLoading(false);
			return;
		}

		navigate({ to: '/dashboard' });
	}

	return (
		<div className='flex min-h-screen items-center justify-center px-4'>
			<div className='border-border w-full max-w-md rounded-xl border p-8'>
				<div className='mb-8 text-center'>
					<h1 className='text-2xl font-bold'>Sign in to PT Pro Hub</h1>
					<p className='text-text-secondary mt-2'>
						Manage your clients, sessions, and business
					</p>
				</div>

				{error && (
					<div className='mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-400'>
						{error}
					</div>
				)}

				<form
					className='space-y-4'
					onSubmit={handleSubmit}>
					<div>
						<label
							className='text-text-secondary mb-1 block text-sm font-medium'
							htmlFor='email'>
							Email
						</label>
						<input
							autoComplete='email'
							className='border-border bg-surface focus:border-accent w-full rounded-lg border px-3 py-2 transition-colors outline-none'
							id='email'
							onChange={(e) => setEmail(e.target.value)}
							placeholder='you@example.com'
							required
							type='email'
							value={email}
						/>
					</div>

					<div>
						<label
							className='text-text-secondary mb-1 block text-sm font-medium'
							htmlFor='password'>
							Password
						</label>
						<input
							autoComplete='current-password'
							className='border-border bg-surface focus:border-accent w-full rounded-lg border px-3 py-2 transition-colors outline-none'
							id='password'
							onChange={(e) => setPassword(e.target.value)}
							placeholder='••••••••'
							required
							type='password'
							value={password}
						/>
					</div>

					<button
						className='bg-accent hover:bg-accent-hover w-full rounded-lg px-4 py-2.5 font-semibold text-white transition-colors disabled:opacity-50'
						disabled={loading}
						type='submit'>
						{loading ? 'Signing in...' : 'Sign In'}
					</button>
				</form>

				<p className='text-text-secondary mt-6 text-center text-sm'>
					Don&apos;t have an account?{' '}
					<Link
						className='text-accent font-medium'
						to='/register'>
						Create account
					</Link>
				</p>
			</div>
		</div>
	);
}
