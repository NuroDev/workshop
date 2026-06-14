import { type JSX, type ReactNode, createContext, useContext, useState } from 'react';
import DownloadIcon from '~/assets/icons/download.svg?react';
import UnlockIcon from '~/assets/icons/unlock.svg?react';
import { Button } from '~/components/ui/button';

import { TwoFactorBackupCodesDialog } from './two-factor-backup-codes-dialog';
import { TwoFactorDisableDialog } from './two-factor-disable-dialog';
import { TwoFactorEnableDialog } from './two-factor-enable-dialog';

interface TwoFactorContextValue {
	enabled: boolean;
	setBackupOpen: (open: boolean) => void;
	setDisableOpen: (open: boolean) => void;
	setEnableOpen: (open: boolean) => void;
}

const TwoFactorContext = createContext<TwoFactorContextValue | null>(null);

function useTwoFactor(): TwoFactorContextValue {
	const ctx = useContext(TwoFactorContext);
	if (!ctx) throw new Error('useTwoFactor must be used within TwoFactorSettings');
	return ctx;
}

interface TwoFactorSettingsProps {
	children: ReactNode;
	initialEnabled: boolean;
}

/**
 * Provides two-factor state and hosts the enable/disable/backup-code dialogs
 * for its descendant action components.
 */
export function TwoFactorSettings({
	children,
	initialEnabled,
}: TwoFactorSettingsProps): JSX.Element {
	const [backupOpen, setBackupOpen] = useState<boolean>(false);
	const [disableOpen, setDisableOpen] = useState<boolean>(false);
	const [enabled, setEnabled] = useState<boolean>(initialEnabled);
	const [enableOpen, setEnableOpen] = useState<boolean>(false);

	return (
		<TwoFactorContext.Provider
			value={{ enabled, setBackupOpen, setDisableOpen, setEnableOpen }}>
			{children}
			<TwoFactorEnableDialog
				onOpenChange={setEnableOpen}
				onSuccess={() => setEnabled(true)}
				open={enableOpen}
			/>
			<TwoFactorBackupCodesDialog
				onOpenChange={setBackupOpen}
				open={backupOpen}
			/>
			<TwoFactorDisableDialog
				onOpenChange={setDisableOpen}
				onSuccess={() => setEnabled(false)}
				open={disableOpen}
			/>
		</TwoFactorContext.Provider>
	);
}

/**
 * Renders the enable button, or the backup-codes and disable buttons,
 * depending on whether 2FA is currently enabled.
 */
export function TwoFactorActions(): JSX.Element {
	const { enabled, setBackupOpen, setDisableOpen, setEnableOpen } = useTwoFactor();

	if (!enabled) {
		return (
			<Button
				onClick={() => setEnableOpen(true)}
				size='sm'>
				Enable 2FA
			</Button>
		);
	}

	return (
		<div className='flex flex-col gap-2 *:flex-1 sm:flex-row sm:*:flex-initial'>
			<Button
				className='flex items-center gap-2'
				onClick={() => setBackupOpen(true)}
				size='sm'
				variant='secondary'>
				<DownloadIcon className='h-3 w-3' />
				<span>Backup codes</span>
			</Button>
			<Button
				className='flex items-center gap-2'
				onClick={() => setDisableOpen(true)}
				size='sm'
				variant='danger'>
				<UnlockIcon className='h-3 w-3' />
				<span>Disable 2FA</span>
			</Button>
		</div>
	);
}

/**
 * Explanatory copy shown only while 2FA is disabled.
 */
export function TwoFactorDescription(): JSX.Element | null {
	const { enabled } = useTwoFactor();

	if (enabled) return null;

	return (
		<p className='text-text-muted text-sm'>
			Add an extra layer of security by requiring a code from your authenticator app
			when signing in.
		</p>
	);
}
