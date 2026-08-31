import QRCode from 'qrcode';
import { type JSX, type SubmitEvent, useState } from 'react';
import { Button } from '~/components/ui/button';
import { Dialog, DialogClose } from '~/components/ui/dialog';
import { InputField } from '~/components/ui/input';
import { OtpFieldInput } from '~/components/ui/otp-field';
import { toast } from '~/components/ui/toast';
import { twoFactorActions } from '~/lib/auth/client';

import { BackupCodesDisplay } from './two-factor-backup-codes-dialog';

type Step = 'backup' | 'password' | 'qr' | 'verify';

interface TwoFactorEnableDialogProps {
	onOpenChange: (open: boolean) => void;
	onSuccess: () => void;
	open: boolean;
}

/**
 * Multi-step dialog that enables 2FA: confirm password, scan QR, verify a
 * TOTP code, then save the generated backup codes.
 */
export function TwoFactorEnableDialog({
	onOpenChange,
	onSuccess,
	open,
}: TwoFactorEnableDialogProps): JSX.Element {
	const [backupCodes, setBackupCodes] = useState<Array<string>>([]);
	const [code, setCode] = useState<string>('');
	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
	const [password, setPassword] = useState<string>('');
	const [qrDataUrl, setQrDataUrl] = useState<string>('');
	const [step, setStep] = useState<Step>('password');
	const [totpUri, setTotpUri] = useState<string>('');

	function handleOpenChange(nextOpen: boolean): void {
		if (!nextOpen) {
			setBackupCodes([]);
			setCode('');
			setError('');
			setLoading(false);
			setPassword('');
			setQrDataUrl('');
			setStep('password');
			setTotpUri('');
		}

		onOpenChange(nextOpen);
	}

	async function handleEnable(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setError('');
		setLoading(true);

		const result = await twoFactorActions.enable({ method: 'totp', password });

		setLoading(false);

		if (result.error) {
			setError(result.error.message ?? 'Failed to enable 2FA');
			return;
		}

		if (result.data?.method !== 'totp') {
			setError('Failed to generate TOTP URI');
			return;
		}
		const uri = result.data.totpURI;

		setTotpUri(uri);

		const dataUrl = await QRCode.toDataURL(uri, {
			margin: 2,
			width: 200,
		});
		setQrDataUrl(dataUrl);
		setStep('qr');
	}

	async function handleVerify(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setError('');
		setLoading(true);

		const result = await twoFactorActions.verifyTotp({ code });

		setLoading(false);

		if (result.error) {
			setError(result.error.message ?? 'Invalid code');
			return;
		}

		const codesResult = await twoFactorActions.generateBackupCodes({
			password,
		});

		if (codesResult.error) {
			toast(
				'Could not generate backup codes. You can do this later from settings.',
				{
					title: 'Warning',
					type: 'warning',
				},
			);
			onSuccess();
			handleOpenChange(false);
			return;
		}

		setBackupCodes(codesResult.data?.backupCodes ?? []);
		setStep('backup');
		onSuccess();
		toast('Two-factor authentication has been enabled.', {
			title: '2FA enabled',
			type: 'success',
		});
	}

	function getSecret(): string {
		try {
			const url = new URL(totpUri);
			return url.searchParams.get('secret') ?? '';
		} catch {
			return '';
		}
	}

	const titles = {
		backup: 'Save your backup codes',
		password: 'Enable two-factor authentication',
		qr: 'Scan QR code',
		verify: 'Verify authenticator',
	} satisfies Record<Step, string>;

	const descriptions = {
		backup: 'Store these codes somewhere safe. Each code can only be used once.',
		password: 'Enter your password to get started.',
		qr: 'Scan this QR code with your authenticator app.',
		verify: 'Enter the 6-digit code from your authenticator app.',
	} satisfies Record<Step, string>;

	return (
		<Dialog
			description={descriptions[step]}
			onOpenChange={handleOpenChange}
			open={open}
			title={titles[step]}>
			{step === 'password' && (
				<form
					className='space-y-4'
					onSubmit={handleEnable}>
					<InputField
						autoComplete='current-password'
						autoFocus
						label='Password'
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
							type='submit'>
							{loading ? 'Verifying...' : 'Continue'}
						</Button>
					</div>
				</form>
			)}

			{step === 'qr' && (
				<div className='space-y-4'>
					<div className='flex justify-center'>
						{qrDataUrl && (
							<img
								alt='TOTP QR Code'
								className='rounded-lg'
								height={200}
								src={qrDataUrl}
								width={200}
							/>
						)}
					</div>
					<div className='space-y-1'>
						<p className='text-text-muted text-xs'>
							Or enter this secret manually:
						</p>
						<div className='border-border bg-surface-secondary flex items-center justify-between rounded-lg border px-3 py-2'>
							<code className='text-text-primary text-xs break-all'>
								{getSecret()}
							</code>
							<Button
								onClick={() => {
									navigator.clipboard.writeText(getSecret());
									toast('Secret copied to clipboard.', {
										title: 'Copied',
										type: 'success',
									});
								}}
								size='sm'
								type='button'
								variant='ghost'>
								Copy
							</Button>
						</div>
					</div>
					<div className='flex justify-end'>
						<Button onClick={() => setStep('verify')}>Next</Button>
					</div>
				</div>
			)}

			{step === 'verify' && (
				<form
					className='space-y-4'
					onSubmit={handleVerify}>
					<OtpFieldInput
						autoFocus
						error={error}
						label='Authentication code'
						onChange={setCode}
						value={code}
					/>
					<div className='flex justify-end gap-2'>
						<Button
							onClick={() => {
								setStep('qr');
								setError('');
							}}
							type='button'
							variant='secondary'>
							Back
						</Button>
						<Button
							disabled={loading}
							type='submit'>
							{loading ? 'Verifying...' : 'Verify & Enable'}
						</Button>
					</div>
				</form>
			)}

			{step === 'backup' && (
				<div className='space-y-4'>
					<BackupCodesDisplay codes={backupCodes} />
					<div className='flex justify-end'>
						<DialogClose render={<Button>Done</Button>} />
					</div>
				</div>
			)}
		</Dialog>
	);
}
