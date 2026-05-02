import { Agent, type Connection, callable } from 'agents';

export type AgentRole = 'ceo' | 'cmo' | 'engineer';

export type AgentStatus = 'idle' | 'thinking' | 'awaiting_approval' | 'paused';

export interface EmployeeState {
	budgetUsedCents: number;
	currentTaskId: string | null;
	model: string;
	name: string;
	persona: string;
	role: AgentRole;
	status: AgentStatus;
}

const INITIAL_STATE: EmployeeState = {
	budgetUsedCents: 0,
	currentTaskId: null,
	model: 'anthropic/claude-opus-4-7',
	name: 'Unnamed',
	persona: '',
	role: 'engineer',
	status: 'idle',
};

export class EmployeeAgent extends Agent<Env, EmployeeState> {
	override initialState = INITIAL_STATE;

	@callable()
	async chat(message: string): Promise<{ echoed: string }> {
		// Placeholder so the SPA can verify state-sync end-to-end.
		// Real implementation arrives with the AI Gateway client + TaskWorkflow.
		this.setState({
			...this.state,
			status: 'thinking',
		});

		const echoed = `(${this.state.name} heard) ${message}`;

		this.setState({
			...this.state,
			status: 'idle',
		});

		return { echoed };
	}

	override async onConnect(_connection: Connection): Promise<void> {
		// Reserved for per-connection setup; nothing to do for now.
	}
}
