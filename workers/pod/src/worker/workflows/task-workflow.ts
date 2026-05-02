import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';

export interface TaskPayload {
	agentId: string;
	ticketId: string;
}

export interface TaskResult {
	status: 'placeholder';
	ticketId: string;
}

export class TaskWorkflow extends WorkflowEntrypoint<Env, TaskPayload> {
	override async run(
		event: WorkflowEvent<TaskPayload>,
		step: WorkflowStep,
	): Promise<TaskResult> {
		// Placeholder workflow so the binding can be deployed today.
		// Real `loadContext → plan → execute → summarize` loop lands in step 6.
		const ticketId = await step.do('echo-ticket', async () => event.payload.ticketId);

		return {
			status: 'placeholder',
			ticketId,
		};
	}
}
