import { Menu } from '@base-ui/react/menu';
import { useNavigate } from '@tanstack/react-router';
import type { JSX } from 'react';
import LogOutIcon from '~/assets/icons/logout.svg?react';
import SettingsIcon from '~/assets/icons/settings.svg?react';
import { signOut } from '~/lib/auth/client';

interface UserMenuProps {
	user: {
		email: string;
		image?: string | null;
		name: string;
	};
}

/**
 * Avatar dropdown menu with links to settings and a sign-out action.
 */
export function UserMenu({ user }: UserMenuProps): JSX.Element {
	const navigate = useNavigate();

	async function handleSignOut(): Promise<void> {
		await signOut();
		navigate({
			to: '/',
		});
	}

	return (
		<Menu.Root>
			<Menu.Trigger className='focus-ring text-text-primary hover:bg-surface-secondary inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm'>
				{user.image ? (
					<img
						alt={user.name}
						className='h-6 w-6 rounded-full object-cover'
						src={user.image}
					/>
				) : (
					<span className='bg-accent text-accent-foreground flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium'>
						{user.name.charAt(0).toUpperCase()}
					</span>
				)}
				<span>{user.name}</span>
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner
					className='mt-1'
					align='end'>
					<Menu.Popup className='border-border bg-surface min-w-44 space-y-1 rounded-lg border p-1 shadow-lg'>
						<div className='border-border border-b px-3 py-2'>
							<p className='text-text-primary text-sm font-medium'>
								{user.name}
							</p>
							<p className='text-text-muted text-xs'>{user.email}</p>
						</div>

						<Menu.Item
							className='focus-ring text-text-primary hover:bg-surface-secondary flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm'
							onClick={() => navigate({ to: '/settings' })}>
							<SettingsIcon className='h-4 w-4' />
							Settings
						</Menu.Item>

						<Menu.Item
							className='focus-ring text-danger hover:bg-surface-secondary flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm'
							onClick={handleSignOut}>
							<LogOutIcon className='h-4 w-4' />
							Log out
						</Menu.Item>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
