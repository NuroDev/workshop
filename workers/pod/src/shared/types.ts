/**
 * Types shared between the Worker (`src/worker/`) and the SPA (`src/client/`).
 * Keep these flat and JSON-serialisable — they round-trip over `fetch`.
 */

export type AgentRoleString = 'ceo' | 'cmo' | 'engineer';

export interface AgentSummary {
	awaitingApprovalCount: number;
	id: string;
	inFlightCount: number;
	model: string;
	name: string;
	parentAgentId: string | null;
	persona: string;
	role: AgentRoleString;
}

export interface TicketSummary {
	assigneeAgentId: string;
	body: string;
	createdAt: number;
	createdBy: string;
	id: string;
	parentTicketId: string | null;
	status: 'backlog' | 'in_progress' | 'awaiting_approval' | 'done' | 'rejected';
	title: string;
	updatedAt: number;
}

export interface TicketCommentSummary {
	authorId: string;
	authorType: 'operator' | 'agent';
	body: string;
	createdAt: number;
	id: string;
	ticketId: string;
}
