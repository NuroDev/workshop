import { Plus } from '@phosphor-icons/react';
import {
	Background,
	BackgroundVariant,
	type Connection,
	type Edge,
	type EdgeChange,
	type Node,
	type NodeMouseHandler,
	type NodeTypes,
	ReactFlow,
	useEdgesState,
	useNodesState,
} from '@xyflow/react';
import { useEffect, useMemo, useState } from 'react';
import { AddAgentDialog } from '~/components/add-agent-dialog';
import { AgentDrawer } from '~/components/agent-drawer';
import { OperatorMenu } from '~/components/operator-menu';
import { useSetAgentParent } from '~/hooks/use-agent-mutations';
import { useAgents } from '~/hooks/use-agents';

import { AgentNode, type AgentNodeType } from './agent-node';
import { CanvasControls } from './canvas-controls';
import { buildGraph } from './layout';
import { useEdgePulses } from './use-edge-pulses';

const nodeTypes: NodeTypes = {
	agent: AgentNode as never,
};

export function Canvas() {
	const agentsQuery = useAgents();
	const activePulses = useEdgePulses();
	const setParent = useSetAgentParent();
	const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
	const [addDialogOpen, setAddDialogOpen] = useState(false);
	// xyflow renders once at zoom=1 and then snaps to `fitView` after measuring
	// the viewport — visible as a flicker in the dotted background. Stay hidden
	// until the first fit lands so the operator only ever sees the final zoom.
	const [fitted, setFitted] = useState(false);
	// xyflow renders nodes with measured dimensions + computed transforms that
	// only exist in the browser, so the SSR pass produces different DOM than
	// the client pass and React aborts hydration. Render client-only.
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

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

	// Dragged a connection between two cards: source's bottom handle to target's
	// top handle, meaning "target reports to source." Persist via the server
	// function; xyflow optimistically renders the edge in the meantime.
	function handleConnect(connection: Connection) {
		if (!connection.source || !connection.target) return;
		if (connection.source === connection.target) return;
		setParent.mutate({
			childId: connection.target,
			parentId: connection.source,
		});
	}

	// Pressing delete on a selected manager-report edge: clear the child's
	// parent_agent_id. The pulse-only / cross-team dashed edges (id starting
	// with `pulse-`) are ephemeral and don't have a corresponding parent
	// relationship to update.
	function handleEdgesChange(changes: Array<EdgeChange>) {
		for (const change of changes) {
			if (change.type === 'remove') {
				const edge = edges.find((e) => e.id === change.id);
				if (!edge || edge.id.startsWith('pulse-')) continue;
				setParent.mutate({ childId: edge.target, parentId: null });
			}
		}
		onEdgesChange(changes);
	}

	if (!mounted) {
		// SSR / first paint: render the dark canvas surface only. The operator
		// menu still mounts so the chrome doesn't flicker in.
		return (
			<div className='h-full w-full bg-neutral-950'>
				<OperatorMenu />
			</div>
		);
	}

	return (
		<>
			<ReactFlow
				nodes={nodes}
				edges={edges}
				onNodesChange={onNodesChange}
				onEdgesChange={handleEdgesChange}
				onConnect={handleConnect}
				nodeTypes={nodeTypes}
				onNodeClick={handleNodeClick}
				fitView
				fitViewOptions={{ padding: 0.2 }}
				onInit={(rf) => {
					rf.fitView({ duration: 0, padding: 0.2 });
					requestAnimationFrame(() => setFitted(true));
				}}
				proOptions={{ hideAttribution: true }}
				style={{ visibility: fitted ? 'visible' : 'hidden' }}
				className='bg-neutral-950'>
				<Background
					variant={BackgroundVariant.Dots}
					gap={20}
					size={1.4}
					color='#262626'
				/>
				<CanvasControls />
			</ReactFlow>
			<OperatorMenu />
			<button
				type='button'
				aria-label='Add agent'
				title='Add agent'
				onClick={() => setAddDialogOpen(true)}
				className='absolute top-4 left-4 z-30 flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900/80 px-3 text-sm text-neutral-300 shadow-lg backdrop-blur transition hover:border-neutral-700 hover:bg-neutral-800/80 hover:text-neutral-100'>
				<Plus className='h-4 w-4' />
				<span>Add agent</span>
			</button>
			<AddAgentDialog
				open={addDialogOpen}
				onClose={() => setAddDialogOpen(false)}
				agents={agentsQuery.data ?? []}
			/>
			<AgentDrawer
				agentId={selectedAgentId}
				onClose={() => setSelectedAgentId(null)}
			/>
		</>
	);
}
