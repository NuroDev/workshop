import { useNavigate } from '@tanstack/react-router';
import { type JSX, type SubmitEvent, useState } from 'react';
import { Button } from '~/components/ui/button';
import { InputField } from '~/components/ui/input';
import { OtpFieldInput } from '~/components/ui/otp-field';
import { toast } from '~/components/ui/toast';
import { twoFactorActions } from '~/lib/auth/client';

type Mode = 'backup' | 'totp';

/**
 * Sign-in 2FA challenge form, toggling between TOTP and backup-code entry.
 */
export function TwoFactorForm(): JSX.Element {
	const navigate = useNavigate();

	const [code, setCode] = useState<string>('');
	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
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

		navigate({ to: '/dashboard' });
	}

	return (
		<div className='space-y-6'>
			<form
				className='space-y-4'
				onSubmit={handleSubmit}>
				{mode === 'totp' ? (
					<OtpFieldInput
						autoFocus={true}
						label='Authentication code'
						onChange={setCode}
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
