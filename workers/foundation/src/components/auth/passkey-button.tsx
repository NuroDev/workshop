import { useNavigate } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { getAuthenticatorName } from '~/actions/auth.action';
import KeyIcon from '~/assets/icons/key.svg?react';
import PlusIcon from '~/assets/icons/plus.svg?react';
import { Button } from '~/components/ui/button';
import { passkeyActions, signIn } from '~/lib/auth/client';

interface PasskeyButtonProps {
	mode: 'register' | 'signin';
	size?: 'lg' | 'md' | 'sm';
}

/**
 * Button that signs in with a passkey or registers a new one, depending on mode.
 */
export function PasskeyButton({ mode, size = 'md' }: PasskeyButtonProps): JSX.Element {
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
					typeof result.error.message === 'string'
						? result.error.message
						: 'Passkey login failed',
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
				typeof result.error.message === 'string'
					? result.error.message
					: 'Failed to register passkey',
			);
			return;
		}

		const passkey = result?.data;
		if (passkey?.aaguid && !passkey.name) {
			const name = await getAuthenticatorName({ data: passkey.aaguid });
			if (!name) return;

			await passkeyActions.updatePasskey({
				id: passkey.id,
				name,
			});
		}
	}

	return (
		<div className='w-full sm:w-auto'>
			<Button
				className='flex w-full items-center gap-1'
				disabled={loading}
				onClick={handlePasskey}
				size={size}
				variant='secondary'>
				{mode === 'signin' ? (
					<KeyIcon className='h-3 w-3' />
				) : (
					<PlusIcon className='h-3 w-3' />
				)}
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
			{error && <p className='text-danger mt-2 text-center text-sm'>{error}</p>}
		</div>
	);
}
