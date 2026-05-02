import { buttonVariants } from '@cloudflare/kumo/components/button';
import { Gear } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useSession } from '~/lib/auth/client';

/**
 * Floating square gear button in the canvas top-right corner that links to
 * `/settings`. Styled with Kumo's `buttonVariants` so it visually matches
 * the canvas controls in the bottom-right; uses TanStack Router's `Link`
 * for SPA navigation rather than Kumo's `LinkButton` (which renders a
 * plain `<a>`).
 */
export function OperatorMenu() {
	const session = useSession();
	if (!session.data) return null;

	return (
		<Link
			to='/settings'
			aria-label='Settings'
			title={session.data.user.email}
			className={`${buttonVariants({ shape: 'square', size: 'lg', variant: 'secondary' })} absolute top-4 right-4 z-30`}>
			<Gear className='h-4 w-4' />
		</Link>
	);
}
