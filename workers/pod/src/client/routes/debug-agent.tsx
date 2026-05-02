import { createFileRoute } from '@tanstack/react-router';
import { useAgent } from 'agents/react';
import { useState } from 'react';
import type { EmployeeAgent, EmployeeState } from '~/worker/agents/employee-agent';

export const Route = createFileRoute('/debug-agent')({
	component: DebugAgent,
});

function DebugAgent() {
	const [draft, setDraft] = useState('');

	const agent = useAgent<EmployeeAgent, EmployeeState>({
		agent: 'employee-agent',
		name: 'debug',
	});

	async function send() {
		if (!draft.trim()) return;
		await agent.stub.chat(draft);
		setDraft('');
	}

	return (
		<main className='mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-8'>
			<header>
				<h1 className='text-2xl font-semibold'>Agent state-sync smoke test</h1>
				<p className='text-sm text-neutral-400'>
					Connected to <code>/agents/employee-agent/debug</code>. The state
					below is pushed live from the DO whenever <code>setState</code> is
					called.
				</p>
			</header>

			<section className='rounded-lg border border-neutral-800 bg-neutral-900 p-4'>
				<h2 className='mb-2 text-sm font-medium tracking-wide text-neutral-400 uppercase'>
					State
				</h2>
				<pre className='overflow-auto text-xs leading-relaxed text-neutral-200'>
					{JSON.stringify(agent.state, null, 2)}
				</pre>
			</section>

			<section className='flex gap-2'>
				<input
					type='text'
					value={draft}
					onChange={(e) => setDraft(e.target.value)}
					onKeyDown={(e) => e.key === 'Enter' && send()}
					placeholder='Say something to the agent…'
					className='flex-1 rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none'
				/>
				<button
					type='button'
					onClick={send}
					className='rounded-md bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200'>
					Send
				</button>
			</section>
		</main>
	);
}
