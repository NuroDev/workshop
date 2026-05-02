import { PaperPlaneTilt, Trash, X } from '@phosphor-icons/react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { AGENT_TEMPLATES } from '~/agents/templates';
import { useAgentDetail } from '~/hooks/use-agent-detail';
import { useDeleteAgent, useUpdateAgent } from '~/hooks/use-agent-mutations';
import { useCreateTicket } from '~/hooks/use-ticket';
import { AVAILABLE_MODELS } from '~/llm/models';
import type { AuditLogEntry, TicketSummary } from '~/types';

export interface AgentDrawerProps {
	agentId: string | null;
	onClose: () => void;
}

export function AgentDrawer({ agentId, onClose }: AgentDrawerProps) {
	const detail = useAgentDetail(agentId);

	const open = agentId !== null;

	return (
		<aside
			aria-hidden={!open}
			className={[
				'fixed top-0 right-0 z-30 h-screen w-[28rem] border-l border-neutral-800 bg-neutral-950/95 text-neutral-100 shadow-2xl backdrop-blur',
				'transform transition-transform duration-200 ease-out',
				open ? 'translate-x-0' : 'translate-x-full',
			].join(' ')}>
			{detail.data ? (
				<DrawerContent
					agentDetail={detail.data}
					onClose={onClose}
				/>
			) : (
				<div className='flex h-full items-center justify-center text-sm text-neutral-500'>
					{detail.isLoading ? 'Loading…' : 'Select an agent'}
				</div>
			)}
		</aside>
	);
}

function DrawerContent({
	agentDetail,
	onClose,
}: {
	agentDetail: NonNullable<ReturnType<typeof useAgentDetail>['data']>;
	onClose: () => void;
}) {
	const { agent, audit, budget, openTickets } = agentDetail;
	const template = AGENT_TEMPLATES[agent.role];
	const Icon = template.icon;
	const remove = useDeleteAgent();

	async function handleDelete() {
		const confirmed = window.confirm(
			`Delete ${agent.name}? Open tickets stay in the database; the agent is removed from the canvas.`,
		);
		if (!confirmed) return;
		await remove.mutateAsync(agent.id);
		onClose();
	}

	return (
		<div className='flex h-full flex-col overflow-hidden'>
			<header className='flex items-start justify-between border-b border-neutral-800 px-5 py-4'>
				<div className='flex items-start gap-3'>
					<Icon
						weight='fill'
						className={`h-5 w-5 ${template.accent} mt-0.5`}
					/>
					<div>
						<p className='text-xs font-medium tracking-wide text-neutral-400 uppercase'>
							{template.label}
						</p>
						<h2 className='text-base font-semibold'>{agent.name}</h2>
					</div>
				</div>
				<button
					type='button'
					onClick={onClose}
					aria-label='Close drawer'
					className='rounded-md p-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100'>
					<X className='h-4 w-4' />
				</button>
			</header>

			<div className='flex-1 overflow-y-auto px-5 py-4'>
				<ModelSection
					agentId={agent.id}
					currentModel={agent.model}
				/>
				<AssignTicketSection agentId={agent.id} />
				<BudgetSection budget={budget} />
				<TicketsSection tickets={openTickets} />
				<AuditSection audit={audit} />
				<PersonaSection persona={agent.persona} />
				<Section title='Danger zone'>
					<button
						type='button'
						disabled={remove.isPending}
						onClick={handleDelete}
						className='inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-50'>
						<Trash className='h-4 w-4' />
						{remove.isPending ? 'Removing…' : 'Delete agent'}
					</button>
					{remove.error && (
						<p className='mt-2 text-xs text-rose-300'>
							{remove.error.message}
						</p>
					)}
				</Section>
			</div>
		</div>
	);
}

function ModelSection({
	agentId,
	currentModel,
}: {
	agentId: string;
	currentModel: string;
}) {
	const update = useUpdateAgent();
	const knownModel = AVAILABLE_MODELS.find((m) => m.id === currentModel);

	function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
		const next = event.target.value;
		if (next === currentModel) return;
		update.mutate({ id: agentId, model: next });
	}

	return (
		<Section title='Model'>
			<select
				value={currentModel}
				disabled={update.isPending}
				onChange={handleChange}
				className='w-full cursor-pointer rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-600 focus:outline-none disabled:opacity-50'>
				{!knownModel && (
					<option value={currentModel}>{currentModel} (unknown)</option>
				)}
				{['Anthropic', 'Workers AI'].map((provider) => (
					<optgroup
						key={provider}
						label={provider}>
						{AVAILABLE_MODELS.filter((m) => m.provider === provider).map(
							(m) => (
								<option
									key={m.id}
									value={m.id}>
									{m.label}
								</option>
							),
						)}
					</optgroup>
				))}
			</select>
			{knownModel && (
				<p className='mt-1.5 text-[11px] text-neutral-500'>
					{knownModel.description}
				</p>
			)}
			{update.error && (
				<p className='mt-2 text-xs text-rose-300'>{update.error.message}</p>
			)}
		</Section>
	);
}

function AssignTicketSection({ agentId }: { agentId: string }) {
	const navigate = useNavigate();
	const create = useCreateTicket();
	const [title, setTitle] = useState('');
	const [body, setBody] = useState('');

	async function submit(event: React.FormEvent) {
		event.preventDefault();
		if (!title.trim()) return;
		const result = await create.mutateAsync({
			assigneeAgentId: agentId,
			body: body.trim() || undefined,
			title: title.trim(),
		});
		setTitle('');
		setBody('');
		await navigate({ params: { id: result.ticketId }, to: '/tickets/$id' });
	}

	return (
		<Section title='Assign new ticket'>
			<form
				onSubmit={submit}
				className='flex flex-col gap-2'>
				<input
					type='text'
					value={title}
					onChange={(e) => setTitle(e.target.value)}
					placeholder='What should they work on?'
					required
					className='rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm focus:border-neutral-600 focus:outline-none'
				/>
				<textarea
					value={body}
					onChange={(e) => setBody(e.target.value)}
					placeholder='Optional context, constraints, or success criteria…'
					rows={3}
					className='rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm focus:border-neutral-600 focus:outline-none'
				/>
				{create.error && (
					<p className='text-xs text-rose-300'>{create.error.message}</p>
				)}
				<button
					type='submit'
					disabled={create.isPending || !title.trim()}
					className='inline-flex items-center justify-center gap-1.5 rounded-md bg-neutral-100 px-3 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-200 disabled:opacity-50'>
					<PaperPlaneTilt className='h-4 w-4' />
					{create.isPending ? 'Assigning…' : 'Assign + open ticket'}
				</button>
			</form>
		</Section>
	);
}

function BudgetSection({
	budget,
}: {
	budget: { currentPeriodSpentCents: number; monthlyLimitCents: number } | null;
}) {
	if (!budget) {
		return (
			<Section title='Budget'>
				<p className='text-xs text-neutral-500'>
					No budget configured (unlimited).
				</p>
			</Section>
		);
	}

	const ratio = Math.min(1, budget.currentPeriodSpentCents / budget.monthlyLimitCents);
	const isOver = budget.currentPeriodSpentCents >= budget.monthlyLimitCents;

	return (
		<Section title='Budget'>
			<div className='flex items-baseline justify-between text-xs text-neutral-400'>
				<span>${(budget.currentPeriodSpentCents / 100).toFixed(2)} spent</span>
				<span>${(budget.monthlyLimitCents / 100).toFixed(2)} cap</span>
			</div>
			<div className='mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-800'>
				<div
					className={`h-full ${isOver ? 'bg-rose-400' : 'bg-emerald-400'}`}
					style={{ width: `${ratio * 100}%` }}
				/>
			</div>
		</Section>
	);
}

function TicketsSection({ tickets }: { tickets: ReadonlyArray<TicketSummary> }) {
	return (
		<Section title={`Open tickets (${tickets.length})`}>
			{tickets.length === 0 ? (
				<p className='text-xs text-neutral-500'>Nothing in flight.</p>
			) : (
				<ul className='flex flex-col gap-1.5'>
					{tickets.map((ticket) => (
						<li key={ticket.id}>
							<Link
								to='/tickets/$id'
								params={{ id: ticket.id }}
								className='block rounded-md border border-neutral-800 bg-neutral-900/60 px-3 py-2 text-sm transition hover:border-neutral-700'>
								<div className='flex items-start justify-between gap-2'>
									<span className='truncate'>{ticket.title}</span>
									<StatusPill status={ticket.status} />
								</div>
							</Link>
						</li>
					))}
				</ul>
			)}
		</Section>
	);
}

function AuditSection({ audit }: { audit: ReadonlyArray<AuditLogEntry> }) {
	return (
		<Section title='Recent activity'>
			{audit.length === 0 ? (
				<p className='text-xs text-neutral-500'>No actions yet.</p>
			) : (
				<ul className='flex flex-col gap-1 font-mono text-[11px] text-neutral-400'>
					{audit.map((entry) => (
						<li
							key={entry.id}
							className='flex items-center justify-between gap-2 border-b border-neutral-900 py-1 last:border-b-0'>
							<span className='truncate'>
								<span className='text-neutral-500'>
									{new Date(entry.createdAt).toLocaleTimeString()}
								</span>{' '}
								{entry.action}
							</span>
							<span className='shrink-0 text-neutral-500'>
								{entry.tokensIn}→{entry.tokensOut} ·{' '}
								{(entry.costCents / 100).toFixed(3)}¢
							</span>
						</li>
					))}
				</ul>
			)}
		</Section>
	);
}

function PersonaSection({ persona }: { persona: string }) {
	return (
		<Section title='Persona'>
			<pre className='rounded-md border border-neutral-800 bg-neutral-900/60 p-3 text-[11px] leading-relaxed whitespace-pre-wrap text-neutral-300'>
				{persona || '— no custom persona; falls back to a role-derived prompt —'}
			</pre>
		</Section>
	);
}

function Section({ children, title }: { children: React.ReactNode; title: string }) {
	return (
		<section className='mb-5'>
			<h3 className='mb-1.5 text-xs font-medium tracking-wide text-neutral-500 uppercase'>
				{title}
			</h3>
			{children}
		</section>
	);
}

function StatusPill({ status }: { status: TicketSummary['status'] }) {
	const style: Record<TicketSummary['status'], string> = {
		awaiting_approval: 'bg-amber-400/10 text-amber-300',
		backlog: 'bg-neutral-700/40 text-neutral-300',
		done: 'bg-emerald-400/10 text-emerald-300',
		in_progress: 'bg-sky-400/10 text-sky-300',
		rejected: 'bg-rose-400/10 text-rose-300',
	};
	return (
		<span
			className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase ${style[status]}`}>
			{status.replace('_', ' ')}
		</span>
	);
}
