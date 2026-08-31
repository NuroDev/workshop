import { type JSX, type SubmitEvent, useState } from 'react';
import { Button } from '~/components/ui/button';
import { Dialog, DialogClose } from '~/components/ui/dialog';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import { twoFactorActions } from '~/lib/auth/client';

interface TwoFactorDisableDialogProps {
	onOpenChange: (open: boolean) => void;
	onSuccess: () => void;
	open: boolean;
}

/**
 * Dialog that disables two-factor authentication after password confirmation.
 */
export function TwoFactorDisableDialog({
	onOpenChange,
	onSuccess,
	open,
}: TwoFactorDisableDialogProps): JSX.Element {
	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
	const [password, setPassword] = useState<string>('');

	function handleOpenChange(nextOpen: boolean): void {
		if (!nextOpen) {
			setError('');
			setLoading(false);
			setPassword('');
		}

		onOpenChange(nextOpen);
	}

	async function handleDisable(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setError('');
		setLoading(true);

		const result = await twoFactorActions.disable({ password });

		setLoading(false);

		if (result.error) {
			setError(result.error.message ?? 'Failed to disable 2FA');
			return;
		}

		toast('Two-factor authentication has been disabled.', {
			title: '2FA disabled',
			type: 'success',
		});
		onSuccess();
		handleOpenChange(false);
	}

	return (
		<Dialog
			description='This will remove two-factor authentication from your account. You can re-enable it at any time.'
			onOpenChange={handleOpenChange}
			open={open}
			title='Disable two-factor authentication'>
			<form
				className='space-y-4'
				onSubmit={handleDisable}>
				<InputField
					autoComplete='current-password'
					autoFocus
					label='Confirm your password'
					onChange={(e) => setPassword(e.target.value)}
					required
					type='password'
					value={password}
				/>
				{error && <p className='text-danger text-sm'>{error}</p>}
				<div className='flex justify-end gap-2'>
					<DialogClose
						render={
							<Button
								type='button'
								variant='secondary'>
								Cancel
							</Button>
						}
					/>
					<Button
						disabled={loading}
						type='submit'
						variant='danger'>
						{loading ? 'Disabling...' : 'Disable 2FA'}
					</Button>
				</div>
			</form>
		</Dialog>
	);
}
