import { Outlet, createRootRoute } from '@tanstack/react-router';

export const Route = createRootRoute({
	component: RootLayout,
});

function RootLayout() {
	return (
		<div className='h-screen w-screen overflow-hidden bg-neutral-950 text-neutral-100'>
			<Outlet />
		</div>
	);
}
