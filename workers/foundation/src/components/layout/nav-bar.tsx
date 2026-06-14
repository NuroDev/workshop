import { Collapsible } from '@base-ui/react/collapsible';
import {
	Link,
	useNavigate,
	useRouteContext,
	useRouterState,
} from '@tanstack/react-router';
import { useEffect, useState, type JSX } from 'react';
import HomeIcon from '~/assets/icons/home.svg?react';
import LeafIcon from '~/assets/icons/leaf.svg?react';
import LogOutIcon from '~/assets/icons/logout.svg?react';
import MenuIcon from '~/assets/icons/menu.svg?react';
import SettingsIcon from '~/assets/icons/settings.svg?react';
import XIcon from '~/assets/icons/x.svg?react';
import { UserMenu } from '~/components/layout/user-menu';
import { Button } from '~/components/ui/button';
import { signOut, useSession } from '~/lib/auth/client';

/**
 * Top navigation bar with responsive desktop links and a collapsible mobile menu.
 */
export function NavBar(): JSX.Element {
	const { session: serverSession } = useRouteContext({ from: '__root__' });
	const { data: clientSession } = useSession();
	const navigate = useNavigate();
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});

	const session = clientSession ?? serverSession;

	const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);

	// Close the mobile menu when the route changes.
	useEffect(() => {
		setIsMobileOpen(false);
	}, [pathname]);

	async function handleMobileSignOut(): Promise<void> {
		setIsMobileOpen(false);
		await signOut();
		navigate({ to: '/' });
	}

	return (
		<Collapsible.Root
			open={isMobileOpen}
			onOpenChange={setIsMobileOpen}
			render={<nav className='border-border bg-surface border-b' />}>
			<div className='mx-auto flex max-w-5xl items-center justify-between px-4 py-3'>
				<div className='flex items-center gap-6'>
					<Link
						className='focus-ring text-text-primary text-lg font-semibold'
						to='/'>
						TanStack CF
					</Link>
					<div className='hidden items-center gap-4 md:flex'>
						<Link
							activeProps={{
								className: 'text-accent',
							}}
							className='focus-ring text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 rounded-md text-sm'
							to='/'>
							<HomeIcon className='h-4 w-4' />
							Home
						</Link>
						{session && (
							<Link
								activeProps={{
									className: 'text-accent',
								}}
								className='focus-ring text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 rounded-md text-sm'
								to='/dashboard'>
								<LeafIcon className='h-4 w-4' />
								Dashboard
							</Link>
						)}
					</div>
				</div>

				<div className='hidden md:block'>
					{session ? (
						<UserMenu user={session.user} />
					) : (
						<div className='flex items-center gap-2'>
							<Link to='/login'>
								<Button
									size='sm'
									variant='ghost'>
									Log in
								</Button>
							</Link>
							<Link to='/register'>
								<Button size='sm'>Register</Button>
							</Link>
						</div>
					)}
				</div>

				<Collapsible.Trigger
					aria-label={isMobileOpen ? 'Close menu' : 'Open menu'}
					className='focus-ring text-text-primary hover:bg-surface-secondary inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg md:hidden'>
					{isMobileOpen ? (
						<XIcon className='h-5 w-5' />
					) : (
						<MenuIcon className='h-5 w-5' />
					)}
				</Collapsible.Trigger>
			</div>

			<Collapsible.Panel
				className='h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 md:hidden'
				hiddenUntilFound>
				<div className='border-border border-t'>
					<div className='mx-auto flex max-w-5xl flex-col gap-1 px-4 py-4'>
						{session && (
							<div className='border-border mb-2 flex items-center gap-3 border-b px-2 pb-4'>
								{session.user.image ? (
									<img
										alt={session.user.name}
										className='h-10 w-10 rounded-full object-cover'
										src={session.user.image}
									/>
								) : (
									<span className='bg-accent text-accent-foreground flex h-10 w-10 items-center justify-center rounded-full text-sm font-medium'>
										{session.user.name.charAt(0).toUpperCase()}
									</span>
								)}
								<div className='min-w-0'>
									<p className='text-text-primary truncate text-sm font-medium'>
										{session.user.name}
									</p>
									<p className='text-text-muted truncate text-xs'>
										{session.user.email}
									</p>
								</div>
							</div>
						)}

						<Link
							activeProps={{
								className: 'text-accent',
							}}
							className='focus-ring text-text-primary hover:bg-surface-secondary flex items-center gap-2 rounded-md px-3 py-2.5 text-sm'
							to='/'>
							<HomeIcon className='h-4 w-4' />
							Home
						</Link>
						{session && (
							<Link
								activeProps={{
									className: 'text-accent',
								}}
								className='focus-ring text-text-primary hover:bg-surface-secondary flex items-center gap-2 rounded-md px-3 py-2.5 text-sm'
								to='/dashboard'>
								<LeafIcon className='h-4 w-4' />
								Dashboard
							</Link>
						)}

						{session ? (
							<>
								<Link
									activeProps={{
										className: 'text-accent',
									}}
									className='focus-ring text-text-primary hover:bg-surface-secondary flex items-center gap-2 rounded-md px-3 py-2.5 text-sm'
									to='/settings'>
									<SettingsIcon className='h-4 w-4' />
									Settings
								</Link>
								<button
									className='focus-ring text-danger hover:bg-surface-secondary flex cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm'
									onClick={handleMobileSignOut}
									type='button'>
									<LogOutIcon className='h-4 w-4' />
									Log out
								</button>
							</>
						) : (
							<div className='mt-2 flex flex-col gap-2'>
								<Link to='/login'>
									<Button
										className='w-full'
										variant='secondary'>
										Log in
									</Button>
								</Link>
								<Link to='/register'>
									<Button className='w-full'>Register</Button>
								</Link>
							</div>
						)}
					</div>
				</div>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}
