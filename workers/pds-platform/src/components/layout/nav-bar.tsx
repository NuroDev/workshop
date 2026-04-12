import { Link, useRouteContext } from '@tanstack/react-router';
import type { JSX } from 'react';
import { UserMenu } from '~/components/layout/user-menu';
import { Button } from '~/components/ui/button';
import { useSession } from '~/lib/auth/client';

export function NavBar(): JSX.Element {
	const { session: serverSession } = useRouteContext({ from: '__root__' });
	const { data: clientSession } = useSession();

	const session = clientSession ?? serverSession;

	return (
		<nav className='border-border bg-surface border-b'>
			<div className='mx-auto flex max-w-5xl items-center justify-between px-4 py-3'>
				<div className='flex items-center gap-6'>
					<Link
						className='focus-ring text-text-primary text-lg font-semibold'
						to='/'>
						TanStack CF
					</Link>
					<div className='flex items-center gap-4'>
						<Link
							activeProps={{
								className: 'text-accent',
							}}
							className='focus-ring text-text-secondary hover:text-text-primary rounded-md text-sm'
							to='/'>
							Home
						</Link>
						{session && (
							<Link
								activeProps={{
									className: 'text-accent',
								}}
								className='focus-ring text-text-secondary hover:text-text-primary rounded-md text-sm'
								to='/dashboard'>
								Dashboard
							</Link>
						)}
					</div>
				</div>

				<div>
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
			</div>
		</nav>
	);
}
