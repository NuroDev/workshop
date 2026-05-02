import { createFileRoute } from '@tanstack/react-router';
import { Canvas } from '~/client/canvas/canvas';

export const Route = createFileRoute('/')({
	component: Home,
});

function Home() {
	return (
		<main className='h-screen w-screen'>
			<Canvas />
		</main>
	);
}
