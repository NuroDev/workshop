import { ArrowLeft, Fingerprint, Trash, X } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { authClient, signOut, useSession } from '~/lib/auth/client';

interface PasskeyRow {
	createdAt: Date | string | null;
	deviceType: string;
	id: string;
	name: string | null;
}

export const Route = createFileRoute('/settings')({
	beforeLoad: ({ context }) => {
		if (!context.session) throw redirect({ to: '/login' });
	},
	component: SettingsPage,
});

function SettingsPage(): JSX.Element {
	const session = useSession();
	const router = useRouter();
	const queryClient = useQueryClient();

	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [passkeyName, setPasskeyName] = useState('');

	const passkeysQuery = useQuery({
		queryFn: async (): Promise<Array<PasskeyRow>> => {
			const result = await authClient.passkey.listUserPasskeys();
			if (result?.error) throw new Error(result.error.message ?? 'failed');
			return (result?.data as Array<PasskeyRow>) ?? [];
		},
		queryKey: ['passkeys'],
	});

	async function addPasskey() {
		setBusy(true);
		setError(null);
		try {
			const result = await authClient.passkey.addPasskey({
				name: passkeyName || `Passkey ${new Date().toLocaleDateString()}`,
			});
			if (result?.error) {
				setError(result.error.message ?? 'Failed to register passkey');
			} else {
				setPasskeyName('');
				await queryClient.invalidateQueries({ queryKey: ['passkeys'] });
			}
		} finally {
			setBusy(false);
		}
	}

	async function deletePasskey(id: string) {
		setBusy(true);
		setError(null);
		try {
			const result = await authClient.passkey.deletePasskey({ id });
			if (result?.error) {
				setError(result.error.message ?? 'Failed to delete passkey');
			} else {
				await queryClient.invalidateQueries({ queryKey: ['passkeys'] });
			}
		} finally {
			setBusy(false);
		}
	}

	async function handleSignOut() {
		setBusy(true);
		try {
			await signOut();
			await router.invalidate();
			await router.navigate({ to: '/login' });
		} finally {
			setBusy(false);
		}
	}

	if (!session.data) return <Centered>Loading…</Centered>;

	return (
		<main className='mx-auto h-full max-w-2xl overflow-y-auto px-6 py-8'>
			<Link
				to='/'
				className='inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-300'>
				<ArrowLeft className='h-3 w-3' /> back to canvas
			</Link>

			<h1 className='mt-4 text-2xl font-semibold'>Settings</h1>

			<Section title='Account'>
				<dl className='grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm'>
					<dt className='text-neutral-500'>Name</dt>
					<dd>{session.data.user.name || '—'}</dd>
					<dt className='text-neutral-500'>Email</dt>
					<dd>{session.data.user.email}</dd>
					<dt className='text-neutral-500'>User ID</dt>
					<dd className='font-mono text-xs text-neutral-400'>
						{session.data.user.id}
					</dd>
				</dl>
			</Section>

			<Section title='Passkeys'>
				<p className='mb-3 text-xs text-neutral-500'>
					Once you've registered a passkey, you can sign in with it from the
					login screen instead of typing a password.
				</p>

				<div className='flex flex-col gap-2'>
					{passkeysQuery.isLoading && (
						<p className='text-xs text-neutral-500'>Loading passkeys…</p>
					)}
					{passkeysQuery.data?.length === 0 && (
						<p className='text-xs text-neutral-500'>
							No passkeys registered yet.
						</p>
					)}
					{passkeysQuery.data?.map((pk) => (
						<div
							key={pk.id}
							className='flex items-center justify-between rounded-md border border-neutral-800 bg-neutral-900/60 px-3 py-2 text-sm'>
							<div className='flex items-center gap-2.5'>
								<Fingerprint className='h-4 w-4 text-neutral-400' />
								<div>
									<p>{pk.name || 'Unnamed passkey'}</p>
									<p className='text-[11px] text-neutral-500'>
										{pk.deviceType} ·{' '}
										{pk.createdAt
											? new Date(pk.createdAt).toLocaleDateString()
											: 'unknown date'}
									</p>
								</div>
							</div>
							<button
								type='button'
								disabled={busy}
								onClick={() => deletePasskey(pk.id)}
								aria-label='Delete passkey'
								className='rounded p-1 text-neutral-500 hover:bg-neutral-800 hover:text-rose-300 disabled:opacity-50'>
								<Trash className='h-4 w-4' />
							</button>
						</div>
					))}
				</div>

				<div className='mt-4 flex gap-2'>
					<input
						type='text'
						value={passkeyName}
						onChange={(e) => setPasskeyName(e.target.value)}
						placeholder='Name (optional, e.g. "MacBook Touch ID")'
						className='flex-1 rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none'
					/>
					<button
						type='button'
						disabled={busy}
						onClick={addPasskey}
						className='inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-3 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200 disabled:opacity-50'>
						<Fingerprint className='h-4 w-4' /> Register passkey
					</button>
				</div>

				{error && (
					<p className='mt-3 flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300'>
						<X className='mt-0.5 h-3 w-3 shrink-0' />
						{error}
					</p>
				)}
			</Section>

			<Section title='Session'>
				<button
					type='button'
					disabled={busy}
					onClick={handleSignOut}
					className='rounded-md border border-neutral-700 px-3 py-2 text-sm text-neutral-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50'>
					Sign out
				</button>
			</Section>
		</main>
	);
}

function Section({ children, title }: { children: React.ReactNode; title: string }) {
	return (
		<section className='mt-8'>
			<h2 className='mb-3 text-xs font-medium tracking-wide text-neutral-500 uppercase'>
				{title}
			</h2>
			{children}
		</section>
	);
}

function Centered({ children }: { children: React.ReactNode }) {
	return (
		<div className='flex h-full items-center justify-center text-sm text-neutral-500'>
			{children}
		</div>
	);
}
