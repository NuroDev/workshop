import { defineTool, type ToolDefinition } from '@flue/runtime';
import { env } from 'cloudflare:workers';

import { getObjectName, type Job } from '../contracts';
import { ClassificationSchema } from '../schemas/contracts';

/** Bind the result to the trusted job, never model-supplied issue coordinates. */
export function submitClassification(
	job: Job,
): ToolDefinition<typeof ClassificationSchema> {
	return defineTool({
		description: 'Submit the completed issue classification.',
		input: ClassificationSchema,
		name: 'submit_classification',
		run: async ({ data }) => {
			const agent = env.FLUE_FACTORY_AGENT.getByName(getObjectName(job));
			await agent.submitClassification(job.delivery, data);

			return {
				output: {
					accepted: true,
				},
				terminate: true,
			};
		},
	});
}
