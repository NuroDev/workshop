type ScheduleHandler<E> = (
	context: ExecutionContext & {
		controller: ScheduledController;
		env: E;
	},
) => void | Promise<void>;

/**
 * Creates a type-safe scheduled task handler with proper type inference.
 *
 * This is a helper function that provides better IDE autocomplete and type checking
 * when defining scheduled task handlers. It's an identity function that returns the
 * handler unchanged but with explicit type information.
 *
 * @template E - The environment bindings type (defaults to Env)
 * @param handler - The scheduled task handler function to wrap
 * @returns The same handler with explicit ScheduleHandler type
 *
 * @example
 * ```ts
 * const scrapeEventsHandler = createTaskHandler(async (context) => {
 *   const { controller, env } = context;
 *   console.info(`Running cron: ${controller.cron}`);
 *
 *   // Trigger workflow
 *   await env.WORKFLOWS.create({
 *     id: 'scrape-events',
 *     params: { tier: 's-tier' }
 *   });
 * });
 *
 * // Register with schedule controller
 * scheduleController.handler('* /30 * * * *', scrapeEventsHandler);
 * ```
 *
 * @example
 * ```ts
 * // With custom environment type
 * interface CustomEnv extends Env {
 *   MY_KV: KVNamespace;
 * }
 *
 * const customHandler = createTaskHandler<CustomEnv>(async (context) => {
 *   const value = await context.env.MY_KV.get('key');
 *   console.info(`Got value: ${value}`);
 * });
 * ```
 */
export const createTaskHandler = <E = Env>(
	handler: ScheduleHandler<E>,
): ScheduleHandler<E> => handler;

export class ScheduleController<E = Env> {
	private _jobs: Array<{
		handler: ScheduleHandler<E>;
		schedule: string;
	}> = [];

	handler = (schedule: string, handler: ScheduleHandler<E>): this => {
		this._jobs.push({ handler, schedule });
		return this;
	};

	get process(): ExportedHandlerScheduledHandler<E> {
		return async (controller, env, ctx): Promise<void> => {
			const jobs = this._jobs.filter((job) => job.schedule === controller.cron);
			if (!jobs.length)
				return console.warn(
					`No cron job found for schedule "${controller.cron}"`,
				);

			await Promise.all(
				jobs.map((job) =>
					job.handler(
						Object.assign(
							{},
							{
								controller,
								env,
							},
							ctx,
						),
					),
				),
			);
		};
	}
}
