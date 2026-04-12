import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';

export const Route = createFileRoute('/login')({
	component: LoginPage,
});

function LoginPage() {
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');

	return (
		<div className='flex min-h-screen items-center justify-center px-4'>
			<div className='border-border w-full max-w-md rounded-xl border p-8'>
				<div className='mb-8 text-center'>
					<h1 className='text-2xl font-bold'>Sign in to PT Pro Hub</h1>
					<p className='text-text-secondary mt-2'>
						Manage your clients, sessions, and business
					</p>
				</div>

				<form
					className='space-y-4'
					onSubmit={(e) => {
						e.preventDefault();
						// TODO: Integrate with Better Auth
					}}>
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
						className='bg-accent hover:bg-accent-hover w-full rounded-lg px-4 py-2.5 font-semibold text-white transition-colors'
						type='submit'>
						Sign In
					</button>
				</form>

				<p className='text-text-secondary mt-6 text-center text-sm'>
					Don&apos;t have an account?{' '}
					<Link
						className='text-accent font-medium'
						to='/'>
						Get started
					</Link>
				</p>
			</div>
		</div>
	);
}
