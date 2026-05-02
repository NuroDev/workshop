import { Brain, CaretDown, ClipboardText, Crown, Megaphone } from '@phosphor-icons/react';
import { Handle, type Node, type NodeProps, Position } from '@xyflow/react';
import { type MouseEvent, useState } from 'react';
import type { AgentSummary, AgentTaskBrief } from '~/types';

export interface AgentNodeData extends AgentSummary {
	[key: string]: unknown;
}

export type AgentNodeType = Node<AgentNodeData, 'agent'>;

const ROLE_META: Record<
	AgentSummary['role'],
	{ accent: string; icon: typeof Crown; label: string }
> = {
	ceo: { accent: 'text-amber-400', icon: Crown, label: 'CEO' },
	cmo: { accent: 'text-fuchsia-400', icon: Megaphone, label: 'CMO' },
	engineer: { accent: 'text-emerald-400', icon: Brain, label: 'Engineer' },
};

export function AgentNode({ data }: NodeProps<AgentNodeType>) {
	const meta = ROLE_META[data.role];
	const Icon = meta.icon;
	const [expanded, setExpanded] = useState(false);

	const tasks = data.inFlightCount + data.awaitingApprovalCount;
	const canExpand = data.recentTasks.length > 0;

	function toggleExpanded(event: MouseEvent) {
		event.stopPropagation();
		setExpanded((v) => !v);
	}

	return (
		<div
			className={[
				'group relative w-64 rounded-xl border bg-neutral-900/80 backdrop-blur',
				'shadow-[0_8px_32px_-12px_rgba(0,0,0,0.6)]',
				data.isPaused
					? 'border-rose-500/60 ring-1 ring-rose-500/20'
					: 'border-neutral-800 hover:border-neutral-700',
			].join(' ')}>
			<Handle
				type='target'
				position={Position.Top}
				className='!border-neutral-900 !bg-neutral-700'
			/>

			<header className='flex items-center justify-between border-b border-neutral-800 px-4 py-3'>
				<div className='flex items-center gap-2'>
					<Icon
						weight='fill'
						className={`h-4 w-4 ${meta.accent}`}
					/>
					<span className='text-xs font-medium tracking-wide text-neutral-400 uppercase'>
						{meta.label}
					</span>
				</div>
				<StatusDot
					awaiting={data.awaitingApprovalCount}
					inFlight={data.inFlightCount}
					paused={data.isPaused}
				/>
			</header>

			<div className='px-4 py-3'>
				<h3 className='truncate text-sm font-semibold text-neutral-100'>
					{data.name}
				</h3>
				<p className='mt-0.5 truncate text-[11px] text-neutral-500'>
					{data.model}
				</p>
			</div>

			<div className='border-t border-neutral-800'>
				<button
					type='button'
					disabled={!canExpand}
					onClick={canExpand ? toggleExpanded : undefined}
					className={[
						'flex w-full items-center gap-2 px-4 py-2.5 text-xs text-neutral-400',
						canExpand
							? 'cursor-pointer hover:bg-neutral-800/40 hover:text-neutral-200'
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

				{expanded && canExpand && (
					<ul className='border-t border-neutral-900 px-2 pt-1.5 pb-2'>
						{data.recentTasks.map((task) => (
							<li
								key={task.id}
								className='flex items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-neutral-800/60'>
								<TaskStatusDot status={task.status} />
								<span className='truncate text-neutral-200'>
									{task.title}
								</span>
							</li>
						))}
					</ul>
				)}
			</div>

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
			className='flex items-center gap-1.5 text-[10px] tracking-wide text-neutral-500 uppercase'>
			<span className={`h-1.5 w-1.5 rounded-full ${color}`} />
			{label}
		</span>
	);
}
