import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { signUp } from '~/lib/auth/client';

export const Route = createFileRoute('/register')({
	component: RegisterPage,
});

function RegisterPage() {
	const navigate = useNavigate();
	const [name, setName] = useState('');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);

		const result = await signUp.email({
			email,
			name,
			password,
		});

		if (result.error) {
			setError(result.error.message ?? 'Registration failed');
			setLoading(false);
			return;
		}

		navigate({ to: '/dashboard' });
	}

	return (
		<div className='flex min-h-screen items-center justify-center px-4'>
			<div className='border-border w-full max-w-md rounded-xl border p-8'>
				<div className='mb-8 text-center'>
					<h1 className='text-2xl font-bold'>Create your account</h1>
					<p className='text-text-secondary mt-2'>
						Start managing your PT business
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
							htmlFor='name'>
							Full Name
						</label>
						<input
							autoComplete='name'
							className='border-border bg-surface focus:border-accent w-full rounded-lg border px-3 py-2 transition-colors outline-none'
							id='name'
							onChange={(e) => setName(e.target.value)}
							placeholder='Coach Mike'
							required
							type='text'
							value={name}
						/>
					</div>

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
							autoComplete='new-password'
							className='border-border bg-surface focus:border-accent w-full rounded-lg border px-3 py-2 transition-colors outline-none'
							id='password'
							minLength={8}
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
						{loading ? 'Creating account...' : 'Create Account'}
					</button>
				</form>

				<p className='text-text-secondary mt-6 text-center text-sm'>
					Already have an account?{' '}
					<Link
						className='text-accent font-medium'
						to='/login'>
						Sign in
					</Link>
				</p>
			</div>
		</div>
	);
}
