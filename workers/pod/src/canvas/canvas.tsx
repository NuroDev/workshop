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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddAgentDialog } from '~/components/add-agent-dialog';
import { AgentDrawer } from '~/components/agent-drawer';
import { OperatorMenu } from '~/components/operator-menu';
import { useSetAgentParent } from '~/hooks/use-agent-mutations';
import { useAgents } from '~/hooks/use-agents';
import type { AgentRoleString } from '~/types';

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
	const [addDialogInitialRole, setAddDialogInitialRole] =
		useState<AgentRoleString | null>(null);
	const [addDialogInitialParentId, setAddDialogInitialParentId] = useState<
		string | null
	>(null);
	const [fitted, setFitted] = useState(false);
	// xyflow renders nodes with measured dimensions + computed transforms that
	// only exist in the browser, so the SSR pass produces different DOM than
	// the client pass and React aborts hydration. Render client-only.
	const [mounted, setMounted] = useState(false);
	// Track which nodes the operator has dragged manually so we keep their
	// position across refetches. Untouched nodes always pick up the freshly
	// computed position from `buildGraph` — that's what re-spreads the layout
	// when a new agent is added (otherwise the old positions persist and the
	// new card stacks on top of an existing one until the page is refreshed).
	const touchedNodes = useRef<Set<string>>(new Set());

	useEffect(() => {
		setMounted(true);
	}, []);

	const graph = useMemo(() => buildGraph(agentsQuery.data ?? []), [agentsQuery.data]);

	const [nodes, setNodes, onNodesChange] = useNodesState<AgentNodeType>(graph.nodes);

	useEffect(() => {
		setNodes((current) => {
			const positionsById = new Map(current.map((n) => [n.id, n.position]));
			return graph.nodes.map((next) => ({
				...next,
				// Only honour the prior position if the operator dragged this card
				// themselves; otherwise re-snap to the freshly computed slot so a
				// new agent doesn't stack on top of an existing one.
				position: touchedNodes.current.has(next.id)
					? (positionsById.get(next.id) ?? next.position)
					: next.position,
			}));
		});
	}, [graph.nodes, setNodes]);

	const handleNodesChange = useCallback(
		(changes: Parameters<typeof onNodesChange>[0]) => {
			for (const change of changes) {
				if (change.type === 'position' && change.dragging) {
					touchedNodes.current.add(change.id);
				}
			}
			onNodesChange(changes);
		},
		[onNodesChange],
	);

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

	const connectingFromNodeId = useRef<string | null>(null);
	const connectionLandedOnNode = useRef(false);

	function handleConnectStart(_event: unknown, params: { nodeId: string | null }) {
		connectingFromNodeId.current = params.nodeId;
		connectionLandedOnNode.current = false;
	}

	function handleConnect(connection: Connection) {
		connectionLandedOnNode.current = true;
		if (!connection.source || !connection.target) return;
		if (connection.source === connection.target) return;
		setParent.mutate({
			childId: connection.target,
			parentId: connection.source,
		});
	}

	// Drag started on a card's bottom handle and was released on the empty
	// canvas — interpret that as "I want to add a new report under this
	// agent" and pop the add-agent dialog with this node pre-filled as the
	// parent. (Releasing on another node already fires `onConnect` above
	// and updates the existing agent's parent_agent_id.)
	function handleConnectEnd() {
		const sourceId = connectingFromNodeId.current;
		const landed = connectionLandedOnNode.current;
		connectingFromNodeId.current = null;
		connectionLandedOnNode.current = false;
		if (landed || !sourceId) return;
		openAddDialog(null, sourceId);
	}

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

	function openAddDialog(
		role: AgentRoleString | null = null,
		parentId: string | null = null,
	) {
		setAddDialogInitialRole(role);
		setAddDialogInitialParentId(parentId);
		setAddDialogOpen(true);
	}

	const isEmpty = agentsQuery.data && agentsQuery.data.length === 0;

	if (!mounted && !isEmpty) {
		return (
			<div className='h-full w-full bg-neutral-950'>
				<OperatorMenu />
			</div>
		);
	}

	return (
		<>
			{isEmpty ? (
				<EmptyState onAddAgent={() => openAddDialog('ceo')} />
			) : (
				<ReactFlow
					nodes={nodes}
					edges={edges}
					onNodesChange={handleNodesChange}
					onEdgesChange={handleEdgesChange}
					onConnect={handleConnect}
					onConnectStart={handleConnectStart}
					onConnectEnd={handleConnectEnd}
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
			)}
			<OperatorMenu />
			{!isEmpty && (
				<button
					type='button'
					aria-label='Add agent'
					title='Add agent'
					onClick={() => openAddDialog()}
					className='absolute top-4 left-4 z-30 flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900/80 px-3 text-sm text-neutral-300 shadow-lg backdrop-blur transition hover:border-neutral-700 hover:bg-neutral-800/80 hover:text-neutral-100'>
					<Plus className='h-4 w-4' />
					<span>Add agent</span>
				</button>
			)}
			<AddAgentDialog
				open={addDialogOpen}
				onClose={() => setAddDialogOpen(false)}
				agents={agentsQuery.data ?? []}
				initialRole={addDialogInitialRole}
				initialParentId={addDialogInitialParentId}
			/>
			<AgentDrawer
				agentId={selectedAgentId}
				onClose={() => setSelectedAgentId(null)}
			/>
		</>
	);
}

function EmptyState({ onAddAgent }: { onAddAgent: () => void }) {
	return (
		<div className='relative flex h-full flex-col items-center justify-center gap-3 bg-neutral-950 text-center'>
			<h2 className='text-xl font-semibold text-neutral-200'>
				Welcome to your pod
			</h2>
			<p className='max-w-md text-sm text-neutral-500'>
				Start by hiring a CEO. They'll decompose your goals and (once you add more
				agents) delegate to the rest of the team.
			</p>
			<button
				type='button'
				onClick={onAddAgent}
				className='mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200'>
				<Plus className='h-4 w-4' />
				Hire your first agent
			</button>
		</div>
	);
}
