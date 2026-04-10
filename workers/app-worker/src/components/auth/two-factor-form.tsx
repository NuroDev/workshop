import { useNavigate } from '@tanstack/react-router';
import { type JSX, type SubmitEvent, useState } from 'react';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import { twoFactorActions } from '~/lib/auth/client';

type Mode = 'backup' | 'totp';

export function TwoFactorForm(): JSX.Element {
	const navigate = useNavigate();

	const [code, setCode] = useState('');
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(false);
	const [mode, setMode] = useState<Mode>('totp');

	async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setError('');
		setLoading(true);

		const result =
			mode === 'totp'
				? await twoFactorActions.verifyTotp({
						code,
						trustDevice: true,
					})
				: await twoFactorActions.verifyBackupCode({
						code,
					});

		setLoading(false);

		if (result.error) {
			const message = result.error.message ?? 'Verification failed';
			setError(message);
			toast(message, { type: 'error' });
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
				{mode === 'totp' ? (
					<InputField
						autoComplete='one-time-code'
						autoFocus={true}
						inputMode='numeric'
						label='Authentication code'
						maxLength={6}
						name='code'
						onChange={(e) => setCode(e.target.value)}
						placeholder='000000'
						required={true}
						value={code}
					/>
				) : (
					<InputField
						autoFocus={true}
						label='Backup code'
						name='code'
						onChange={(e) => setCode(e.target.value)}
						placeholder='Enter a backup code'
						required={true}
						value={code}
					/>
				)}

				{error && <p className='text-danger text-sm'>{error}</p>}

				<Button
					className='w-full'
					disabled={loading}
					type='submit'>
					{loading ? 'Verifying...' : 'Verify'}
				</Button>
			</form>

			<button
				className='text-accent text-sm hover:underline'
				onClick={() => {
					setMode(mode === 'totp' ? 'backup' : 'totp');
					setCode('');
					setError('');
				}}
				type='button'>
				{mode === 'totp' ? 'Use a backup code instead' : 'Use authenticator app'}
			</button>
		</div>
	);
}
