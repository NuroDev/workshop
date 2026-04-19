import { createFileRoute } from '@tanstack/react-router';
import type { JSX, ReactNode } from 'react';
import { listPasskeys, listSessions } from '~/actions/auth.action';
import { listRecentExports } from '~/actions/data-export.action';
import ColorPaletteIcon from '~/assets/icons/color-palette.svg?react';
import LockIcon from '~/assets/icons/lock.svg?react';
import UserIcon from '~/assets/icons/user.svg?react';
import WrenchIcon from '~/assets/icons/wrench.svg?react';
import { PasskeyButton } from '~/components/auth/passkey-button';
import { AccentColorPicker } from '~/components/settings/accent-color-picker';
import {
	AvatarButtons,
	AvatarImage,
	AvatarUpload,
} from '~/components/settings/avatar-upload';
import { DataExportButton } from '~/components/settings/data-export-button';
import { DeleteAccountButton } from '~/components/settings/delete-account-button';
import { PasskeyList } from '~/components/settings/passkey-list';
import { ProfileEditor } from '~/components/settings/profile-editor';
import { SessionList } from '~/components/settings/session-list';
import { ThemeSwitcher } from '~/components/settings/theme-switcher';
import {
	TwoFactorActions,
	TwoFactorDescription,
	TwoFactorSettings,
} from '~/components/settings/two-factor-settings';
import { cn } from '~/utils/cn';

export const Route = createFileRoute('/_protected/settings')({
	component: SettingsPage,
	loader: async () => {
		const [passkeys, sessionsData, exports] = await Promise.all([
			listPasskeys(),
			listSessions(),
			listRecentExports(),
		]);

		return {
			exports,
			passkeys,
			sessionsData,
		};
	},
});

function SettingsPage(): JSX.Element {
	const { exports, passkeys, sessionsData } = Route.useLoaderData();
	const { session } = Route.useRouteContext();

	return (
		<div className='space-y-10'>
			<SettingsGroup
				description='Manage your profile and avatar'
				icon={<UserIcon className='h-5 w-5' />}
				title='Account'>
				<div className='grid grid-cols-1 gap-6 lg:grid-cols-6'>
					<AvatarUpload>
						<SettingsSection
							action={<AvatarButtons />}
							className='lg:col-span-2'
							description='Upload a profile picture'
							title='Avatar'>
							<AvatarImage />
						</SettingsSection>
					</AvatarUpload>

					<SettingsSection
						className='lg:col-span-4'
						description='Update your name and email address'
						title='Profile'>
						<ProfileEditor />
					</SettingsSection>
				</div>
			</SettingsGroup>

			<SettingsGroup
				description='Customize the look and feel'
				icon={<ColorPaletteIcon className='h-5 w-5' />}
				title='Appearance'>
				<div className='grid grid-cols-1 gap-6 lg:grid-cols-8'>
					<SettingsSection
						className='lg:col-span-5'
						description='Choose your preferred appearance'
						title='Theme'>
						<ThemeSwitcher />
					</SettingsSection>

					<SettingsSection
						className='lg:col-span-3'
						description='Pick a primary accent color'
						title='Accent Color'>
						<AccentColorPicker />
					</SettingsSection>
				</div>
			</SettingsGroup>

			<SettingsGroup
				description='Manage 2FA, passkeys, and active sessions'
				icon={<LockIcon className='h-5 w-5' />}
				title='Security'>
				<div className='space-y-6'>
					<TwoFactorSettings
						initialEnabled={session.user.twoFactorEnabled ?? false}>
						<SettingsSection
							action={<TwoFactorActions />}
							description='Require an authenticator app code when signing in'
							title='Two-Factor Authentication'>
							<TwoFactorDescription />
						</SettingsSection>
					</TwoFactorSettings>

					<div className='grid grid-cols-1 gap-6 lg:grid-cols-2'>
						<SettingsSection
							action={
								<PasskeyButton
									mode='register'
									size='sm'
								/>
							}
							description='Manage your passkeys for passwordless sign-in'
							title='Passkeys'>
							<PasskeyList initialPasskeys={passkeys} />
						</SettingsSection>

						<SettingsSection
							description="Active sessions for your account. Revoke any you don't recognize."
							title='Sessions'>
							<SessionList
								currentToken={sessionsData.currentToken}
								initialSessions={sessionsData.sessions}
							/>
						</SettingsSection>
					</div>
				</div>
			</SettingsGroup>

			<SettingsGroup
				description='Account management and other advanced options'
				icon={<WrenchIcon className='h-5 w-5' />}
				title='Advanced'>
				<div className='space-y-6'>
					<SettingsSection
						action={<DataExportButton exports={exports} />}
						description='Download a zip of all personal data we hold about your account. Links are emailed to you and expire after 7 days.'
						title='Export your data'
					/>

					<SettingsSection
						action={<DeleteAccountButton />}
						description='Permanently delete your account and all associated data. This cannot be undone.'
						title='Delete account'
					/>
				</div>
			</SettingsGroup>
		</div>
	);
}

interface SettingsGroupProps {
	children: ReactNode;
	description?: string;
	icon?: ReactNode;
	title: string;
}

function SettingsGroup({
	children,
	description,
	icon,
	title,
}: SettingsGroupProps): JSX.Element {
	return (
		<div>
			<div className='flex items-center gap-2'>
				{icon && <span className='text-text-secondary'>{icon}</span>}
				<h2 className='text-text-primary text-lg font-semibold'>{title}</h2>
			</div>
			{description && (
				<p className='text-text-muted mt-0.5 text-sm'>{description}</p>
			)}
			<div className='mt-4'>{children}</div>
		</div>
	);
}

interface SettingsSectionProps {
	action?: ReactNode;
	children?: ReactNode;
	className?: string;
	description: string;
	title: string;
}

function SettingsSection({
	action,
	children,
	className = '',
	description,
	title,
}: SettingsSectionProps): JSX.Element {
	return (
		<section
			className={cn(
				'border-border flex flex-col rounded-lg border p-6',
				className,
			)}>
			<div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
				<div>
					<h3 className='text-text-primary text-sm font-medium'>{title}</h3>
					<p className='text-text-muted mt-0.5 text-xs'>{description}</p>
				</div>
				{action}
			</div>
			<div className='mt-4 flex flex-1 flex-col justify-start empty:hidden'>
				{children}
			</div>
		</section>
	);
}
