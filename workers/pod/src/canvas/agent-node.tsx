import { LayerCard } from '@cloudflare/kumo/components/layer-card';
import { CaretDown, ClipboardText } from '@phosphor-icons/react';
import { Handle, type Node, type NodeProps, Position } from '@xyflow/react';
import { type MouseEvent, useState } from 'react';
import { AGENT_TEMPLATES } from '~/agents/templates';
import type { AgentSummary, AgentTaskBrief } from '~/types';

export interface AgentNodeData extends AgentSummary {
	[key: string]: unknown;
}

export type AgentNodeType = Node<AgentNodeData, 'agent'>;

/**
 * Agent card rendered as a Kumo `LayerCard` so it inherits the design
 * system's elevation + ring tokens. Layout:
 *
 *   ┌─ Secondary: role pill + status dot
 *   │
 *   ├─ Primary:   name + model
 *   │
 *   └─ Secondary: active-tasks footer (click to expand list)
 */
export function AgentNode({ data }: NodeProps<AgentNodeType>) {
	const template = AGENT_TEMPLATES[data.role];
	const Icon = template.icon;
	const [expanded, setExpanded] = useState(false);

	const tasks = data.inFlightCount + data.awaitingApprovalCount;
	const canExpand = data.recentTasks.length > 0;

	function toggleExpanded(event: MouseEvent) {
		event.stopPropagation();
		setExpanded((v) => !v);
	}

	return (
		<div className='relative w-64'>
			<Handle
				type='target'
				position={Position.Top}
				className='!border-neutral-900 !bg-neutral-700'
			/>

			<LayerCard
				className={
					data.isPaused
						? 'ring-1 !ring-rose-500/60'
						: 'group-hover:!ring-kumo-line-strong transition'
				}>
				<LayerCard.Secondary>
					<Icon
						weight='fill'
						className={`h-4 w-4 ${template.accent}`}
					/>
					<span className='text-xs font-medium tracking-wide uppercase'>
						{template.label}
					</span>
					<div className='ml-auto'>
						<StatusDot
							awaiting={data.awaitingApprovalCount}
							inFlight={data.inFlightCount}
							paused={data.isPaused}
						/>
					</div>
				</LayerCard.Secondary>

				<LayerCard.Primary>
					<h3 className='text-kumo-default truncate text-sm font-semibold'>
						{data.name}
					</h3>
					<p className='text-kumo-subtle truncate text-[11px]'>{data.model}</p>
				</LayerCard.Primary>

				<LayerCard.Secondary className='!p-0'>
					<button
						type='button'
						disabled={!canExpand}
						onClick={canExpand ? toggleExpanded : undefined}
						className={[
							'flex w-full items-center gap-2 px-4 py-3 text-xs',
							canExpand
								? 'cursor-pointer hover:text-kumo-default'
								: 'cursor-default',
						].join(' ')}>
						<ClipboardText className='h-3.5 w-3.5' />
						<span>{tasks === 0 ? 'No active tasks' : `${tasks} active`}</span>
						{data.awaitingApprovalCount > 0 && (
							<span className='ml-auto rounded-full bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-300'>
								{data.awaitingApprovalCount} awaiting you
							</span>
						)}
						{canExpand && (
							<CaretDown
								className={`${data.awaitingApprovalCount > 0 ? '' : 'ml-auto'} h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
							/>
						)}
					</button>
				</LayerCard.Secondary>

				{expanded && canExpand && (
					<LayerCard.Secondary className='!flex-col !items-stretch !gap-1 !pt-0 !pb-3'>
						{data.recentTasks.map((task) => (
							<div
								key={task.id}
								className='text-kumo-default hover:bg-kumo-tint flex items-center gap-2 rounded-md px-2 py-1.5 text-xs'>
								<TaskStatusDot status={task.status} />
								<span className='truncate'>{task.title}</span>
							</div>
						))}
					</LayerCard.Secondary>
				)}
			</LayerCard>

			<Handle
				type='source'
				position={Position.Bottom}
				className='!border-neutral-900 !bg-neutral-700'
			/>
		</div>
	);
}

function TaskStatusDot({ status }: { status: AgentTaskBrief['status'] }) {
	const color: Record<AgentTaskBrief['status'], string> = {
		awaiting_approval: 'bg-amber-300',
		backlog: 'bg-neutral-600',
		done: 'bg-emerald-400',
		in_progress: 'bg-sky-400 animate-pulse',
		rejected: 'bg-rose-400',
	};
	return <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${color[status]}`} />;
}

function StatusDot({
	awaiting,
	inFlight,
	paused,
}: {
	awaiting: number;
	inFlight: number;
	paused?: boolean;
}) {
	if (paused)
		return (
			<Dot
				color='bg-rose-400'
				label='Paused'
			/>
		);
	if (awaiting > 0)
		return (
			<Dot
				color='bg-amber-300'
				label='Awaiting approval'
			/>
		);
	if (inFlight > 0)
		return (
			<Dot
				color='bg-sky-400 animate-pulse'
				label='Working'
			/>
		);
	return (
		<Dot
			color='bg-neutral-600'
			label='Idle'
		/>
	);
}

function Dot({ color, label }: { color: string; label: string }) {
	return (
		<span
			title={label}
			className='text-kumo-subtle flex items-center gap-1.5 text-[10px] tracking-wide uppercase'>
			<span className={`h-1.5 w-1.5 rounded-full ${color}`} />
			{label}
		</span>
	);
}
