import {
	Background,
	BackgroundVariant,
	Controls,
	type Edge,
	MiniMap,
	type Node,
	type NodeMouseHandler,
	type NodeTypes,
	ReactFlow,
	useEdgesState,
	useNodesState,
} from '@xyflow/react';
import { useEffect, useMemo, useState } from 'react';
import { AgentDrawer } from '~/components/agent-drawer';
import { OperatorMenu } from '~/components/operator-menu';
import { useAgents } from '~/hooks/use-agents';

import { AgentNode, type AgentNodeType } from './agent-node';
import { buildGraph } from './layout';
import { useEdgePulses } from './use-edge-pulses';

const nodeTypes: NodeTypes = {
	agent: AgentNode as never,
};

export function Canvas() {
	const agentsQuery = useAgents();
	const activePulses = useEdgePulses();
	const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

	const graph = useMemo(() => buildGraph(agentsQuery.data ?? []), [agentsQuery.data]);

	// Drag-aware node state. Initial positions come from `buildGraph`; once the
	// operator drags a card, the new position lives in this state until the page
	// reloads. Re-syncing from `graph.nodes` preserves any positions the operator
	// has already moved (so a 5s refetch doesn't snap cards back to their tree
	// slot) while still picking up new agents and updated card data.
	const [nodes, setNodes, onNodesChange] = useNodesState<AgentNodeType>(graph.nodes);

	useEffect(() => {
		setNodes((current) => {
			const positionsById = new Map(current.map((n) => [n.id, n.position]));
			return graph.nodes.map((next) => ({
				...next,
				position: positionsById.get(next.id) ?? next.position,
			}));
		});
	}, [graph.nodes, setNodes]);

	const baseEdges = useMemo<Array<Edge>>(() => {
		if (activePulses.size === 0) return graph.edges;

		const augmented = graph.edges.map((edge) =>
			activePulses.has(`${edge.source}__${edge.target}`)
				? {
						...edge,
						animated: true,
						style: { stroke: '#fbbf24', strokeWidth: 2 },
					}
				: edge,
		);

		// Add pulse-only edges for cross-team calls that aren't part of the
		// static org chart so they still light up.
		const knownPairs = new Set(graph.edges.map((e) => `${e.source}__${e.target}`));
		for (const key of activePulses) {
			if (knownPairs.has(key)) continue;
			const [source, target] = key.split('__');
			if (!source || !target) continue;
			augmented.push({
				animated: true,
				id: `pulse-${key}`,
				source,
				style: { stroke: '#fbbf24', strokeDasharray: '6 4', strokeWidth: 2 },
				target,
				type: 'smoothstep',
			});
		}

		return augmented;
	}, [graph.edges, activePulses]);

	const [edges, setEdges, onEdgesChange] = useEdgesState(baseEdges);

	useEffect(() => {
		setEdges(baseEdges);
	}, [baseEdges, setEdges]);

	const handleNodeClick: NodeMouseHandler<Node> = (_event, node) => {
		setSelectedAgentId(node.id);
	};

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
		<>
			<ReactFlow
				nodes={nodes}
				edges={edges}
				onNodesChange={onNodesChange}
				onEdgesChange={onEdgesChange}
				nodeTypes={nodeTypes}
				onNodeClick={handleNodeClick}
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
			<OperatorMenu />
			<AgentDrawer
				agentId={selectedAgentId}
				onClose={() => setSelectedAgentId(null)}
			/>
		</>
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
