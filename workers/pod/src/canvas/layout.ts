import type { Edge } from '@xyflow/react';
import type { AgentSummary } from '~/types';

import type { AgentNodeType } from './agent-node';

const NODE_WIDTH = 256;
// Generous sibling gap so smoothstep edges branch cleanly from the parent's
// bottom-center down to each child's top-center (vs. the cramped overlap that
// happens when siblings sit directly under the parent).
const HORIZONTAL_GAP = 200;
const VERTICAL_GAP = 220;

/**
 * Lay agents out as a top-down tree based on `parent_agent_id`. The CEO sits
 * at the root; each subsequent depth gets its own row, and siblings spread
 * horizontally around the centre. Good enough for the seed three; swap for
 * dagre / elk-js once the org grows past five or so nodes (see
 * `plans/roadmap.md` Open questions).
 */
export function buildGraph(agents: ReadonlyArray<AgentSummary>): {
	edges: Array<Edge>;
	nodes: Array<AgentNodeType>;
} {
	const childrenByParent = new Map<string | null, Array<AgentSummary>>();
	for (const agent of agents) {
		const key = agent.parentAgentId ?? null;
		const list = childrenByParent.get(key) ?? [];
		list.push(agent);
		childrenByParent.set(key, list);
	}

	const positions = new Map<string, { x: number; y: number }>();
	function place(parentId: string | null, depth: number, leftEdge: number): number {
		const children = childrenByParent.get(parentId) ?? [];
		let cursor = leftEdge;
		for (const child of children) {
			const subtreeStart = cursor;
			const consumed = place(child.id, depth + 1, cursor);
			const subtreeWidth = Math.max(consumed, NODE_WIDTH + HORIZONTAL_GAP);
			positions.set(child.id, {
				x: subtreeStart + (subtreeWidth - NODE_WIDTH) / 2,
				y: depth * VERTICAL_GAP,
			});
			cursor = subtreeStart + subtreeWidth;
		}
		return cursor - leftEdge;
	}
	place(null, 0, 0);

	const nodes: Array<AgentNodeType> = agents.map((agent) => ({
		data: { ...agent, isPaused: agent.isPaused },
		id: agent.id,
		position: positions.get(agent.id) ?? { x: 0, y: 0 },
		type: 'agent',
	}));

	const edges: Array<Edge> = agents
		.filter((agent) => agent.parentAgentId)
		.map((agent) => ({
			animated: false,
			id: `${agent.parentAgentId}__${agent.id}`,
			source: agent.parentAgentId as string,
			style: { stroke: '#404040', strokeWidth: 1.5 },
			target: agent.id,
			type: 'smoothstep',
		}));

	return { edges, nodes };
}
