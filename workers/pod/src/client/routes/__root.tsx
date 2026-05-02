import { Outlet, createRootRoute } from '@tanstack/react-router';
import { SignInGate } from '~/client/components/sign-in-gate';

export const Route = createRootRoute({
	component: RootLayout,
});

function RootLayout() {
	return (
		<div className='h-screen w-screen overflow-hidden bg-neutral-950 text-neutral-100'>
			<SignInGate>
				<Outlet />
			</SignInGate>
		</div>
	);
}
