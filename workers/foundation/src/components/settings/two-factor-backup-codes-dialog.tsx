import { type JSX, type SubmitEvent, useState } from 'react';
import DownloadIcon from '~/assets/icons/download.svg?react';
import { Button } from '~/components/ui/button';
import { Dialog, DialogClose } from '~/components/ui/dialog';
import { InputField } from '~/components/ui/input';
import { twoFactorActions } from '~/lib/auth/client';

interface TwoFactorBackupCodesDialogProps {
	onOpenChange: (open: boolean) => void;
	open: boolean;
}

/**
 * Dialog that generates a fresh set of 2FA backup codes after password
 * confirmation, then displays them for the user to save.
 */
export function TwoFactorBackupCodesDialog({
	onOpenChange,
	open,
}: TwoFactorBackupCodesDialogProps): JSX.Element {
	const [codes, setCodes] = useState<Array<string>>([]);
	const [error, setError] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
	const [password, setPassword] = useState<string>('');
	const [step, setStep] = useState<'codes' | 'password'>('password');

	function handleOpenChange(nextOpen: boolean): void {
		if (!nextOpen) {
			setCodes([]);
			setError('');
			setLoading(false);
			setPassword('');
			setStep('password');
		}

		onOpenChange(nextOpen);
	}

	async function handleGenerate(e: SubmitEvent<HTMLFormElement>): Promise<void> {
		e.preventDefault();
		setError('');
		setLoading(true);

		const result = await twoFactorActions.generateBackupCodes({ password });

		setLoading(false);

		if (result.error) {
			setError(result.error.message ?? 'Failed to generate backup codes');
			return;
		}

		setCodes(result.data?.backupCodes ?? []);
		setStep('codes');
	}

	return (
		<Dialog
			description={
				step === 'password'
					? 'Enter your password to generate new backup codes. This will invalidate any existing codes.'
					: 'Store these codes somewhere safe. Each code can only be used once.'
			}
			onOpenChange={handleOpenChange}
			open={open}
			title={step === 'password' ? 'Generate backup codes' : 'Your backup codes'}>
			{step === 'password' && (
				<form
					className='space-y-4'
					onSubmit={handleGenerate}>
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
							{loading ? 'Generating...' : 'Generate'}
						</Button>
					</div>
				</form>
			)}

			{step === 'codes' && (
				<div className='space-y-4'>
					<BackupCodesDisplay codes={codes} />
					<div className='flex justify-end'>
						<DialogClose render={<Button>Done</Button>} />
					</div>
				</div>
			)}
		</Dialog>
	);
}

interface BackupCodesDisplayProps {
	codes: Array<string>;
}

/**
 * Grid of backup codes with copy-all and download-as-text controls.
 */
export function BackupCodesDisplay({ codes }: BackupCodesDisplayProps): JSX.Element {
	function handleCopy(): void {
		navigator.clipboard.writeText(codes.join('\n'));
	}

	function handleDownload(): void {
		const blob = new Blob([codes.join('\n')], { type: 'text/plain' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'backup-codes.txt';
		a.click();
		URL.revokeObjectURL(url);
	}

	return (
		<div className='space-y-3'>
			<div className='border-border bg-surface-secondary grid grid-cols-2 gap-2 rounded-lg border p-4'>
				{codes.map((code) => (
					<code
						className='text-text-primary text-center text-sm'
						key={code}>
						{code}
					</code>
				))}
			</div>
			<div className='flex gap-2'>
				<Button
					onClick={handleCopy}
					size='sm'
					variant='secondary'>
					Copy all
				</Button>
				<Button
					className='flex items-center gap-1'
					onClick={handleDownload}
					size='sm'
					variant='secondary'>
					<DownloadIcon className='h-3 w-3' />
					<span>Download</span>
				</Button>
			</div>
		</div>
	);
}
