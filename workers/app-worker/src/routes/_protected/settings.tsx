import { createFileRoute } from '@tanstack/react-router';
import type { JSX, ReactNode } from 'react';
import { listPasskeys, listSessions } from '~/actions/auth.action';
import { PasskeyButton } from '~/components/auth/passkey-button';
import { AvatarUpload } from '~/components/settings/avatar-upload';
import { PasskeyList } from '~/components/settings/passkey-list';
import { SessionList } from '~/components/settings/session-list';
import { ThemeSwitcher } from '~/components/settings/theme-switcher';
import { cn } from '~/utils/cn';

export const Route = createFileRoute('/_protected/settings')({
	component: SettingsPage,
	loader: async () => {
		const [passkeys, sessionsData] = await Promise.all([
			listPasskeys(),
			listSessions(),
		]);

		return {
			passkeys,
			sessionsData,
		};
	},
});

function SettingsPage(): JSX.Element {
	const { passkeys, sessionsData } = Route.useLoaderData();

	return (
		<div>
			<h1 className='text-text-primary text-2xl font-bold'>Settings</h1>
			<p className='text-text-secondary mt-1 text-sm'>
				Manage your account preferences.
			</p>

			<div className='mt-8 grid grid-cols-1 gap-6 lg:grid-cols-6'>
				<SettingsSection
					className='lg:col-span-4'
					description='Choose your preferred appearance'
					title='Theme'>
					<ThemeSwitcher />
				</SettingsSection>

				<SettingsSection
					className='lg:col-span-2'
					description='Upload a profile picture'
					title='Avatar'>
					<AvatarUpload />
				</SettingsSection>

				<SettingsSection
					action={<PasskeyButton mode='register' />}
					className='lg:col-span-3'
					description='Manage your passkeys for passwordless sign-in'
					title='Passkeys'>
					<PasskeyList initialPasskeys={passkeys} />
				</SettingsSection>

				<SettingsSection
					className='lg:col-span-3'
					description="Active sessions for your account. Revoke any you don't recognize."
					title='Sessions'>
					<SessionList
						currentToken={sessionsData.currentToken}
						initialSessions={sessionsData.sessions}
					/>
				</SettingsSection>
			</div>
		</div>
	);
}

interface SettingsSectionProps {
	action?: ReactNode;
	children: ReactNode;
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
			<div className='flex flex-col items-start justify-between gap-3 sm:flex-row'>
				<div>
					<h3 className='text-text-primary text-sm font-medium'>{title}</h3>
					<p className='text-text-muted mt-0.5 text-xs'>{description}</p>
				</div>
				{action}
			</div>
			<div className='mt-4 flex flex-1 flex-col'>{children}</div>
		</section>
	);
}
