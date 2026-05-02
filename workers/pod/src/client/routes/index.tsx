import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';

export const Route = createFileRoute('/')({
	component: ScaffoldHome,
});

function ScaffoldHome() {
	const [health, setHealth] = useState<string>('not checked');

	async function ping() {
		const response = await fetch('/api/health');
		const body = (await response.json()) as { ok: boolean; gateway: string };
		setHealth(`ok=${String(body.ok)} gateway=${body.gateway}`);
	}

	return (
		<main className='flex min-h-screen flex-col items-center justify-center gap-4 p-8'>
			<h1 className='text-3xl font-semibold'>pod scaffold</h1>
			<p className='text-neutral-400'>
				Vite + Cloudflare plugin + TanStack Router are wired up. Canvas UI lands
				in step 8.
			</p>
			<button
				type='button'
				className='rounded-md bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200'
				onClick={ping}>
				Ping /api/health
			</button>
			<p className='font-mono text-sm text-neutral-500'>{health}</p>
			<Link
				to='/debug-agent'
				className='text-sm text-neutral-400 underline-offset-4 hover:text-neutral-200 hover:underline'>
				Open the agent state-sync smoke test →
			</Link>
		</main>
	);
}
