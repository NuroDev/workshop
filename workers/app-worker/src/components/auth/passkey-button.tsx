import { useNavigate } from '@tanstack/react-router';
import { KeyRoundIcon, PlusIcon } from 'lucide-react';
import { type JSX, useState } from 'react';
import { Button } from '~/components/ui/button';
import { passkeyActions, signIn } from '~/lib/auth/client';

interface PasskeyButtonProps {
	mode: 'register' | 'signin';
}

export function PasskeyButton({ mode }: PasskeyButtonProps): JSX.Element {
	const navigate = useNavigate();

	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);

	async function handlePasskey(): Promise<void> {
		setError('');
		setLoading(true);

		if (mode === 'signin') {
			const result = await signIn.passkey();
			setLoading(false);

			if (result?.error) {
				setError(
					(result.error.message as string | undefined) ??
						'Passkey login failed',
				);
				return;
			}

			navigate({
				to: '/dashboard',
			});
			return;
		}

		const result = await passkeyActions.addPasskey();
		setLoading(false);

		if (result?.error) {
			setError(
				(result.error.message as string | undefined) ??
					'Failed to register passkey',
			);
		}
	}

	return (
		<div className='w-full sm:w-auto'>
			<Button
				className='flex w-full items-center gap-2'
				disabled={loading}
				onClick={handlePasskey}
				variant='secondary'>
				{mode === 'signin' ? <KeyRoundIcon size={12} /> : <PlusIcon size={12} />}
				<span>
					{mode === 'signin'
						? loading
							? 'Authenticating...'
							: 'Log in with passkey'
						: loading
							? 'Registering...'
							: 'Add passkey'}
				</span>
			</Button>
			{error && <p className='text-danger mt-2 text-sm'>{error}</p>}
		</div>
	);
}
