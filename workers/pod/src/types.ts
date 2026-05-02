/**
 * Types shared between the Worker (`src/worker/`) and the SPA (`src/client/`).
 * Keep these flat and JSON-serialisable — they round-trip over `fetch`.
 */

export type AgentRoleString =
	| 'ceo'
	| 'coo'
	| 'cto'
	| 'cmo'
	| 'cfo'
	| 'product'
	| 'engineer'
	| 'designer'
	| 'sales'
	| 'operations'
	| 'support'
	| 'finance'
	| 'people'
	| 'data'
	| 'legal';

export interface AgentTaskBrief {
	id: string;
	status: TicketSummary['status'];
	title: string;
}

export interface AgentSummary {
	awaitingApprovalCount: number;
	budgetLimitCents: number | null;
	budgetSpentCents: number | null;
	id: string;
	inFlightCount: number;
	/** True when the budget gate has tripped — surfaced as a rose ring on the card. */
	isPaused: boolean;
	model: string;
	name: string;
	parentAgentId: string | null;
	persona: string;
	/** Up to N most-recent open tickets so the card can show titles inline. */
	recentTasks: ReadonlyArray<AgentTaskBrief>;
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

export interface AuditLogEntry {
	action:
		| 'llm_call'
		| 'tool_call'
		| 'delegate'
		| 'approval_request'
		| 'approval_resolved'
		| 'budget_blocked';
	agentId: string;
	costCents: number;
	createdAt: number;
	id: string;
	model: string | null;
	ticketId: string | null;
	tokensIn: number;
	tokensOut: number;
}

export interface BudgetSummary {
	currentPeriodSpentCents: number;
	monthlyLimitCents: number;
	periodStart: number;
}

export interface AgentDetail {
	agent: {
		createdAt: number;
		id: string;
		model: string;
		name: string;
		parentAgentId: string | null;
		persona: string;
		role: AgentRoleString;
	};
	audit: ReadonlyArray<AuditLogEntry>;
	budget: BudgetSummary | null;
	openTickets: ReadonlyArray<TicketSummary>;
}

export interface TicketDetail {
	comments: ReadonlyArray<TicketCommentSummary>;
	ticket: TicketSummary;
}
