import {
	Background,
	BackgroundVariant,
	Controls,
	MiniMap,
	type NodeTypes,
	ReactFlow,
} from '@xyflow/react';
import { useMemo } from 'react';
import { useAgents } from '~/client/hooks/use-agents';

import { AgentNode } from './agent-node';
import { buildGraph } from './layout';

const nodeTypes: NodeTypes = {
	agent: AgentNode as never,
};

export function Canvas() {
	const agentsQuery = useAgents();

	const graph = useMemo(() => buildGraph(agentsQuery.data ?? []), [agentsQuery.data]);

	if (agentsQuery.isLoading) {
		return (
			<div className='flex h-full items-center justify-center text-sm text-neutral-500'>
				Loading agents…
			</div>
		);
	}

	if (agentsQuery.data && agentsQuery.data.length === 0) {
		return <EmptyState />;
	}

	return (
		<ReactFlow
			nodes={graph.nodes}
			edges={graph.edges}
			nodeTypes={nodeTypes}
			fitView
			fitViewOptions={{ padding: 0.2 }}
			proOptions={{ hideAttribution: true }}
			className='bg-neutral-950'>
			<Background
				variant={BackgroundVariant.Dots}
				gap={20}
				size={1.4}
				color='#262626'
			/>
			<Controls
				position='bottom-right'
				showInteractive={false}
				className='!border-neutral-800 !bg-neutral-900/80 !text-neutral-300 backdrop-blur'
			/>
			<MiniMap
				position='bottom-left'
				pannable
				zoomable
				maskColor='rgba(10, 10, 10, 0.7)'
				className='!border !border-neutral-800 !bg-neutral-900/80 backdrop-blur'
				nodeColor={() => '#525252'}
			/>
		</ReactFlow>
	);
}

function EmptyState() {
	return (
		<div className='flex h-full flex-col items-center justify-center gap-2 text-center'>
			<h2 className='text-xl font-semibold text-neutral-200'>Empty pod</h2>
			<p className='max-w-md text-sm text-neutral-500'>
				No agents have been seeded yet. Run the seed migration to spin up the CEO,
				CMO, and Engineer rows in D1, then refresh.
			</p>
		</div>
	);
}
