import { ArrowLeft } from '@phosphor-icons/react';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useTicket, useTicketDecision } from '~/hooks/use-ticket';
import type { TicketCommentSummary, TicketSummary } from '~/types';

export const Route = createFileRoute('/tickets/$id')({
	component: TicketPage,
});

function TicketPage() {
	const { id } = Route.useParams();
	const ticketQuery = useTicket(id);
	const decision = useTicketDecision(id);
	const [note, setNote] = useState('');

	if (ticketQuery.isLoading) {
		return <Centered>Loading ticket…</Centered>;
	}
	if (!ticketQuery.data) {
		return <Centered>Ticket not found.</Centered>;
	}

	const { comments, ticket } = ticketQuery.data;

	return (
		<main className='h-full overflow-y-auto'>
			<div className='mx-auto flex max-w-3xl flex-col gap-6 px-6 py-8'>
				<Link
					to='/'
					className='inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-300'>
					<ArrowLeft className='h-3 w-3' /> back to canvas
				</Link>

				<header>
					<div className='flex items-center gap-2'>
						<StatusPill status={ticket.status} />
						<span className='text-xs text-neutral-500'>
							created {new Date(ticket.createdAt).toLocaleString()}
						</span>
					</div>
					<h1 className='mt-2 text-2xl font-semibold'>{ticket.title}</h1>
					{ticket.body && (
						<p className='mt-2 text-sm leading-relaxed whitespace-pre-wrap text-neutral-300'>
							{ticket.body}
						</p>
					)}
				</header>

				<section className='flex flex-col gap-3'>
					{comments.map((comment) => (
						<CommentBubble
							key={comment.id}
							comment={comment}
						/>
					))}
					{comments.length === 0 && (
						<p className='text-sm text-neutral-500'>
							No comments yet — the workflow will post one once the LLM call
							resolves.
						</p>
					)}
				</section>

				{ticket.status === 'awaiting_approval' && (
					<section className='rounded-lg border border-amber-400/30 bg-amber-400/5 p-4'>
						<h2 className='text-sm font-medium text-amber-200'>
							Decision required
						</h2>
						<textarea
							value={note}
							onChange={(e) => setNote(e.target.value)}
							placeholder='Optional note attached to your decision…'
							className='mt-3 w-full rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm focus:border-neutral-600 focus:outline-none'
							rows={3}
						/>
						<div className='mt-3 flex justify-end gap-2'>
							<button
								type='button'
								disabled={decision.isPending}
								onClick={() =>
									decision.mutate({
										kind: 'reject',
										note: note || undefined,
									})
								}
								className='rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-300 hover:bg-neutral-800 disabled:opacity-50'>
								Reject
							</button>
							<button
								type='button'
								disabled={decision.isPending}
								onClick={() =>
									decision.mutate({
										kind: 'approve',
										note: note || undefined,
									})
								}
								className='rounded-md bg-amber-300 px-3 py-1.5 text-sm font-medium text-neutral-950 hover:bg-amber-200 disabled:opacity-50'>
								Approve
							</button>
						</div>
					</section>
				)}
			</div>
		</main>
	);
}

function CommentBubble({ comment }: { comment: TicketCommentSummary }) {
	const isOperator = comment.authorType === 'operator';
	return (
		<div
			className={`flex flex-col gap-1 rounded-lg border px-4 py-3 text-sm ${
				isOperator
					? 'max-w-[85%] self-end border-amber-400/30 bg-amber-400/5'
					: 'max-w-[85%] self-start border-neutral-800 bg-neutral-900/60'
			}`}>
			<div className='flex items-baseline justify-between gap-3'>
				<span className='text-[11px] font-medium tracking-wide text-neutral-500 uppercase'>
					{isOperator ? 'You' : 'Agent'}
				</span>
				<span className='text-[11px] text-neutral-500'>
					{new Date(comment.createdAt).toLocaleTimeString()}
				</span>
			</div>
			<p className='whitespace-pre-wrap text-neutral-200'>{comment.body}</p>
		</div>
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
			className={`rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase ${style[status]}`}>
			{status.replace('_', ' ')}
		</span>
	);
}

function Centered({ children }: { children: React.ReactNode }) {
	return (
		<div className='flex h-full items-center justify-center text-sm text-neutral-500'>
			{children}
		</div>
	);
}
