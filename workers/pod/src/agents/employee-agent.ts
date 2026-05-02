import { Agent, callable } from 'agents';

export type AgentRole = 'ceo' | 'cmo' | 'engineer';

export type AgentStatus = 'idle' | 'thinking' | 'awaiting_approval' | 'paused';

export interface EmployeeState {
	budgetUsedCents: number;
	currentTaskId: string | null;
	lastMessage: string;
	model: string;
	name: string;
	persona: string;
	role: AgentRole;
	status: AgentStatus;
}

const INITIAL_STATE: EmployeeState = {
	budgetUsedCents: 0,
	currentTaskId: null,
	lastMessage: '',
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
			lastMessage: echoed,
			status: 'idle',
		});

		return { echoed };
	}
}
