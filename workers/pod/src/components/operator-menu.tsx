import { Gear } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useSession } from '~/lib/auth/client';

/**
 * Top-right floating chip on the canvas with the operator's name and a link
 * to the settings route. Kept out of `__root.tsx` so /login doesn't render
 * it.
 */
export function OperatorMenu() {
	const session = useSession();
	if (!session.data) return null;

	const initial = (session.data.user.name || session.data.user.email)
		.charAt(0)
		.toUpperCase();

	return (
		<Link
			to='/settings'
			className='absolute top-4 right-4 z-30 flex items-center gap-2 rounded-full border border-neutral-800 bg-neutral-900/80 px-2 py-1 pr-3 text-sm text-neutral-200 shadow-lg backdrop-blur transition hover:border-neutral-700 hover:bg-neutral-800/80'>
			<span className='flex h-7 w-7 items-center justify-center rounded-full bg-neutral-700 text-xs font-medium text-neutral-100 uppercase'>
				{initial}
			</span>
			<span className='hidden truncate sm:inline'>{session.data.user.email}</span>
			<Gear className='h-4 w-4 text-neutral-400' />
		</Link>
	);
}
