import { defineTool, type ToolDefinition } from '@flue/runtime';
import { env } from 'cloudflare:workers';

import { getObjectName, type Job } from '../contracts';
import { createGitHub, getLabels } from '../github';
import { EmptySchema } from '../schemas/contracts';

/** Fetch labels only for the issue's currently authorized job. */
export function githubLabels(job: Job): ToolDefinition<typeof EmptySchema> {
	return defineTool({
		description: `Fetch all existing repository labels with descriptions, including every page.`,
		input: EmptySchema,
		name: 'github_labels',
		run: async () => {
			const agent = env.FLUE_FACTORY_AGENT.getByName(getObjectName(job));
			const active = await agent.getJob(job.delivery);

			const github = await createGitHub(active);
			const labels = await getLabels(github);

			return {
				output: labels,
			};
		},
	});
}
