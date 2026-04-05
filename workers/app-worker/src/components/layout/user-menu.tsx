import { Menu } from '@base-ui/react/menu';
import { useNavigate } from '@tanstack/react-router';
import type { JSX } from 'react';
import { signOut } from '~/lib/auth-client';

interface UserMenuProps {
	user: {
		email: string;
		image?: string | null;
		name: string;
	};
}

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
				<Menu.Positioner align='end'>
					<Menu.Popup className='border-border bg-surface min-w-44 space-y-1 rounded-lg border p-1 shadow-lg'>
						<div className='border-border border-b px-3 py-2'>
							<p className='text-text-primary text-sm font-medium'>
								{user.name}
							</p>
							<p className='text-text-muted text-xs'>{user.email}</p>
						</div>

						<Menu.Item
							className='focus-ring text-text-primary hover:bg-surface-secondary cursor-pointer rounded-md px-3 py-2 text-sm'
							onClick={() => navigate({ to: '/settings' })}>
							Settings
						</Menu.Item>

						<Menu.Item
							className='focus-ring text-danger hover:bg-surface-secondary cursor-pointer rounded-md px-3 py-2 text-sm'
							onClick={handleSignOut}>
							Log out
						</Menu.Item>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
