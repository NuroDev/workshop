import { defineTool, type ToolDefinition } from '@flue/runtime';
import { env } from 'cloudflare:workers';

import { getObjectName, type Job } from '../contracts';
import { ReproductionSchema } from '../schemas/contracts';

/** Bind the result to the trusted job, never model-supplied issue coordinates. */
export function submitReproduction(job: Job): ToolDefinition<typeof ReproductionSchema> {
	return defineTool({
		description: 'Submit reproduction evidence and the observed outcome.',
		input: ReproductionSchema,
		name: 'submit_reproduction',
		run: async ({ data }) => {
			const agent = env.FLUE_FACTORY_AGENT.getByName(getObjectName(job));
			await agent.submitReproduction(job.delivery, data);

			return {
				output: {
					accepted: true,
				},
				terminate: true,
			};
		},
	});
}
