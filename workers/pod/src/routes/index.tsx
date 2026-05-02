import { createFileRoute, redirect } from '@tanstack/react-router';
import { Canvas } from '~/canvas/canvas';

export const Route = createFileRoute('/')({
	beforeLoad: ({ context }) => {
		if (!context.session) throw redirect({ to: '/login' });
	},
	component: Home,
});

function Home() {
	return (
		<main className='h-screen w-screen'>
			<Canvas />
		</main>
	);
}
