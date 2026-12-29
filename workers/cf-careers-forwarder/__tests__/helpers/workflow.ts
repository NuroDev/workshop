import { introspectWorkflowInstance } from 'cloudflare:test';
import type { WorkflowInstanceIntrospector } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

const OutputSchema = z.array(z.string());

/**
 * Runs the Workflow until it completes.
 */
export async function runToCompletion(): Promise<Array<string>> {
	await using instance = await startWorkflow();
	await instance.waitForStatus('complete');

	const output = await instance.getOutput();
	return OutputSchema.parse(output);
}

/**
 * Runs the Workflow until it errors, and returns the error message of the instance.
 */
export async function runToError(): Promise<string> {
	await using instance = await startWorkflow();
	await instance.waitForStatus('errored');

	const error = await instance.getError();
	return error.message;
}

async function startWorkflow(): Promise<WorkflowInstanceIntrospector> {
	const id = crypto.randomUUID();
	const instance = await introspectWorkflowInstance(env.TEST_CAREERS_FORWARDER, id);
	await instance.modify(async (modifier) => modifier.disableRetryDelays());
	await env.TEST_CAREERS_FORWARDER.create({
		id,
	});
	return instance;
}
