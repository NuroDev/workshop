import { defineTool, type ToolDefinition } from '@flue/runtime';
import { env } from 'cloudflare:workers';

import { getObjectName, type Job } from '../contracts';
import { FixSchema } from '../schemas/contracts';

/** Bind the result to the trusted job, never model-supplied issue coordinates. */
export function submitFix(job: Job): ToolDefinition<typeof FixSchema> {
	return defineTool({
		description: `Submit verified candidate file paths and before/after test evidence.`,
		input: FixSchema,
		name: 'submit_fix',
		run: async ({ data }) => {
			const agent = env.FLUE_FACTORY_AGENT.getByName(getObjectName(job));
			await agent.submitFix(job.delivery, data);

			return {
				output: {
					accepted: true,
				},
				terminate: true,
			};
		},
	});
}
