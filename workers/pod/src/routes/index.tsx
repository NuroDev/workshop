import { createFileRoute, redirect } from '@tanstack/react-router';
import { Canvas } from '~/canvas/canvas';
import { agentsQueryOptions } from '~/hooks/use-agents';

export const Route = createFileRoute('/')({
	beforeLoad: ({ context }) => {
		if (!context.session) throw redirect({ to: '/login' });
	},
	component: Home,
	loader: async ({ context }) => {
		// Prefetch the agents list during SSR so the canvas hydrates with data
		// already in cache — no client-side "Loading agents…" flicker.
		await context.queryClient.ensureQueryData(agentsQueryOptions);
	},
});

function Home() {
	return (
		<main className='h-screen w-screen'>
			<Canvas />
		</main>
	);
}
