import { Gear } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useSession } from '~/lib/auth/client';

/**
 * Floating square gear button in the canvas top-right corner that links to
 * `/settings`. Kept out of `__root.tsx` so `/login` doesn't render it.
 */
export function OperatorMenu() {
	const session = useSession();
	if (!session.data) return null;

	return (
		<Link
			to='/settings'
			aria-label='Settings'
			title={session.data.user.email}
			className='absolute top-4 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900/80 text-neutral-300 shadow-lg backdrop-blur transition hover:border-neutral-700 hover:bg-neutral-800/80 hover:text-neutral-100'>
			<Gear className='h-4 w-4' />
		</Link>
	);
}
