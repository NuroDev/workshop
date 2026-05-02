import { Fingerprint } from '@phosphor-icons/react';
import { useState } from 'react';
import { authClient, signIn, signUp, useSession } from '~/client/lib/auth';

export function SignInGate({ children }: { children: React.ReactNode }) {
	const session = useSession();

	if (session.isPending) return <Centered>Checking session…</Centered>;
	if (session.data) return <>{children}</>;

	return <SignInScreen />;
}

function SignInScreen() {
	const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [name, setName] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	async function submitEmail(event: React.FormEvent) {
		event.preventDefault();
		setBusy(true);
		setError(null);
		try {
			const result =
				mode === 'sign-in'
					? await signIn.email({ email, password })
					: await signUp.email({ email, name: name || email, password });
			if (result.error) {
				setError(result.error.message ?? 'Authentication failed');
			} else {
				window.location.reload();
			}
		} finally {
			setBusy(false);
		}
	}

	async function signInWithPasskey() {
		setBusy(true);
		setError(null);
		try {
			const result = await authClient.signIn.passkey();
			if (result?.error) {
				setError(result.error.message ?? 'Passkey sign-in failed');
			} else {
				window.location.reload();
			}
		} finally {
			setBusy(false);
		}
	}

	return (
		<main className='flex min-h-screen items-center justify-center bg-neutral-950 p-6'>
			<div className='w-full max-w-sm rounded-xl border border-neutral-800 bg-neutral-900/60 p-6 shadow-2xl backdrop-blur'>
				<header className='mb-5'>
					<h1 className='text-lg font-semibold text-neutral-100'>pod</h1>
					<p className='mt-1 text-sm text-neutral-400'>
						{mode === 'sign-in'
							? 'Welcome back. Sign in to your pod.'
							: 'Create the operator account for this pod.'}
					</p>
				</header>

				<form
					onSubmit={submitEmail}
					className='flex flex-col gap-3'>
					{mode === 'sign-up' && (
						<Field
							label='Name'
							value={name}
							onChange={setName}
							placeholder='Operator'
						/>
					)}
					<Field
						label='Email'
						type='email'
						value={email}
						onChange={setEmail}
						required
						autoComplete='email'
					/>
					<Field
						label='Password'
						type='password'
						value={password}
						onChange={setPassword}
						required
						autoComplete={
							mode === 'sign-in' ? 'current-password' : 'new-password'
						}
					/>

					{error && (
						<p className='rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300'>
							{error}
						</p>
					)}

					<button
						type='submit'
						disabled={busy}
						className='mt-1 rounded-md bg-neutral-100 px-3 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200 disabled:opacity-50'>
						{busy ? '…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
					</button>
				</form>

				<button
					type='button'
					disabled={busy}
					onClick={signInWithPasskey}
					className='mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-neutral-700 px-3 py-2 text-sm text-neutral-300 hover:bg-neutral-800 disabled:opacity-50'>
					<Fingerprint className='h-4 w-4' />
					Sign in with passkey
				</button>

				<button
					type='button'
					onClick={() => {
						setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
						setError(null);
					}}
					className='mt-4 w-full text-center text-xs text-neutral-500 hover:text-neutral-300'>
					{mode === 'sign-in'
						? 'No account yet? Create the operator account →'
						: '← Back to sign in'}
				</button>
			</div>
		</main>
	);
}

function Field({
	autoComplete,
	label,
	onChange,
	placeholder,
	required,
	type = 'text',
	value,
}: {
	autoComplete?: string;
	label: string;
	onChange: (value: string) => void;
	placeholder?: string;
	required?: boolean;
	type?: string;
	value: string;
}) {
	return (
		<label className='flex flex-col gap-1 text-xs text-neutral-400'>
			<span>{label}</span>
			<input
				type={type}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder}
				required={required}
				autoComplete={autoComplete}
				className='rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none'
			/>
		</label>
	);
}

function Centered({ children }: { children: React.ReactNode }) {
	return (
		<div className='flex h-screen items-center justify-center text-sm text-neutral-500'>
			{children}
		</div>
	);
}
