import { useRouter } from '@tanstack/react-router';
import { type ChangeEvent, type JSX, useEffect, useRef, useState } from 'react';
import { Button } from '~/components/ui/button';
import { Dialog, DialogClose } from '~/components/ui/dialog';
import { HoldButton } from '~/components/ui/hold-button';
import { InputField } from '~/components/ui/input';
import { toast } from '~/components/ui/toast';
import { authClient, deleteUser } from '~/lib/auth/client';

const CONFIRM_PHRASE = 'DELETE';

/**
 * How long the spinner shows before the delete request is actually sent.
 * Critical: this delay runs *before* the network call so a page refresh or
 * dialog dismiss during the spinner tears down the pending setTimeout and
 * the request is never made — the user's panic-escape hatch.
 */
const DELETE_GRACE_MS = 3_500;

interface DeleteAccountDialogProps {
	onOpenChange: (open: boolean) => void;
	open: boolean;
}

/**
 * Confirmation dialog that permanently deletes the account after the user
 * types the confirm phrase and holds the delete button through a grace period.
 */
export function DeleteAccountDialog({
	onOpenChange,
	open,
}: DeleteAccountDialogProps): JSX.Element {
	const router = useRouter();

	const [confirmText, setConfirmText] = useState<string>('');
	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
	const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	function clearGraceTimer(): void {
		if (graceTimerRef.current !== null) {
			clearTimeout(graceTimerRef.current);
			graceTimerRef.current = null;
		}
	}

	useEffect(
		() => () => {
			if (graceTimerRef.current !== null) {
				clearTimeout(graceTimerRef.current);
			}
		},
		[],
	);

	function handleOpenChange(nextOpen: boolean): void {
		if (!nextOpen) {
			clearGraceTimer();
			setConfirmText('');
			setError('');
			setLoading(false);
		}

		onOpenChange(nextOpen);
	}

	async function handleDelete(): Promise<void> {
		if (loading) return;

		setError('');
		setLoading(true);

		// Wait out the grace period before actually sending the request.
		// If the user refreshes or closes the dialog during this window,
		// the cleanup effects clear the timer and no request is ever made.
		await new Promise<void>((resolve) => {
			graceTimerRef.current = setTimeout(() => {
				graceTimerRef.current = null;
				resolve();
			}, DELETE_GRACE_MS);
		});

		const result = await deleteUser();

		if (result.error) {
			setLoading(false);
			setError(result.error.message ?? 'Failed to delete account');
			return;
		}

		// Better Auth's passkey plugin refetches its cached list on /sign-out
		// but not on /delete-user, so the next user to sign in on this page
		// would briefly see the deleted user's passkeys.
		// Notify the signal atom so the stale client cache is invalidated.
		authClient.$store.notify('$listPasskeys');

		toast('Your account has been deleted.', {
			title: 'Account deleted',
			type: 'success',
		});
		handleOpenChange(false);
		await router.navigate({ to: '/login' });
		router.invalidate();
	}

	const canConfirm = confirmText === CONFIRM_PHRASE && !loading;

	return (
		<Dialog
			description='This will permanently delete your account, all your data, and sign you out. This action cannot be undone.'
			onOpenChange={handleOpenChange}
			open={open}
			title='Delete account'>
			<div className='space-y-4'>
				<InputField
					autoComplete='off'
					autoFocus
					label={`Type ${CONFIRM_PHRASE} to confirm`}
					onChange={(event: ChangeEvent<HTMLInputElement>) =>
						setConfirmText(event.target.value)
					}
					placeholder={CONFIRM_PHRASE}
					value={confirmText}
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
					<HoldButton
						ariaLabel='Hold to delete account'
						disabled={!canConfirm}
						onConfirm={handleDelete}
						variant='danger'>
						Hold to delete
					</HoldButton>
				</div>
			</div>
		</Dialog>
	);
}
