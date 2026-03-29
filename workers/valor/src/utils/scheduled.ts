export interface ScheduledExecutionContext<E> extends ExecutionContext {
	/**
	 * The scheduled controller that triggered this execution.
	 */
	controller: ScheduledController;
	/**
	 * The environment bindings available to the worker.
	 */
	env: E;
}

export type ScheduleHandler<Env = Cloudflare.Env> = (
	context: ScheduledExecutionContext<Env>,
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
 * const handler = defineTask(async (c) => {
 *   console.info(`Running cron: ${c.controller.cron}`);
 *   // ...
 * });
 *
 * // Register with schedule controller
 * scheduleController.handler('* /30 * * * *', handler);
 * ```
 *
 * @example
 * ```ts
 * // With custom environment type
 * interface CustomEnv extends Env {
 *   MY_KV: KVNamespace;
 * }
 *
 * const customHandler = defineTask<CustomEnv>(async (context) => {
 *   const value = await context.env.MY_KV.get('key');
 *   console.info(`Got value: ${value}`);
 * });
 * ```
 */
export const defineTask = <Env = Cloudflare.Env>(
	handler: ScheduleHandler<Env>,
): ScheduleHandler<Env> => handler;

/**
 * Controller for managing and executing scheduled tasks in Cloudflare Workers.
 *
 * This class provides a fluent API for registering cron job handlers and automatically
 * matches them to the appropriate cron schedule at runtime. Multiple handlers can be
 * registered for the same schedule and will be executed in parallel.
 *
 * @template Env - The environment bindings type (defaults to Env)
 *
 * @example
 * ```ts
 * // Create a schedule controller
 * const scheduleController = new ScheduleController<Env>();
 *
 * // Register handlers for different schedules
 * scheduleController
 * 	.handler('* /30 * * * *', async (context) => {
 * 		console.info('Running every 30 minutes');
 * 		// ...
 * 	})
 *
 * 	.handler('0 0 * * *', async (context) => {
 * 		console.info('Running daily at midnight');
 * 		// ...
 * 	});
 *
 * // Export the processor in your worker
 * export default {
 *   scheduled: scheduleController.process
 * };
 * ```
 *
 * @example
 * ```ts
 * // Multiple handlers for the same schedule run in parallel
 * scheduleController
 *   .handler('* /30 * * * *', sendAnalyticsHandler)
 *   .handler('* /30 * * * *', pruneCacheHandler);
 * ```
 */
export class ScheduleController<Env = Cloudflare.Env> {
	private _jobs: Map<string, Array<ScheduleHandler<Env>>> = new Map();

	/**
	 * Registers a scheduled task handler for a specific cron schedule.
	 *
	 * Multiple handlers can be registered for the same schedule - they will all
	 * execute in parallel when the cron triggers.
	 *
	 * @param schedule - Cron expression (e.g., '* /30 * * * *' for every 30 minutes)
	 * @param handler - The handler function to execute when the cron triggers
	 * @returns The ScheduleController instance for method chaining
	 *
	 * @example
	 * ```ts
	 * scheduleController.handler('0 * * * *', () => { ... });
	 * ```
	 */
	handler = (schedule: string, handler: ScheduleHandler<Env>): this => {
		const existingHandlers = this._jobs.get(schedule) ?? [];
		this._jobs.set(schedule, existingHandlers.concat(handler));
		return this;
	};

	/**
	 * Gets the Cloudflare Workers scheduled event handler.
	 *
	 * This getter returns a function compatible with Cloudflare Workers'
	 * `ExportedHandlerScheduledHandler` interface. When a cron trigger fires,
	 * it matches the cron expression to registered handlers and executes all
	 * matching handlers in parallel.
	 *
	 * If no handlers match the triggered cron schedule, a warning is logged.
	 *
	 * @returns A scheduled event handler for Cloudflare Workers
	 *
	 * @example
	 * ```ts
	 * // In your worker's main file (src/index.ts)
	 * const scheduleController = new ScheduleController();
	 *
	 * // Register handlers...
	 * scheduleController.handler('* /30 * * * *', () => { ... });
	 *
	 * // Export for Cloudflare Workers
	 * export default {
	 *   scheduled: scheduleController.process
	 * };
	 * ```
	 */
	get process(): ExportedHandlerScheduledHandler<Env> {
		return async (controller, env, ctx): Promise<void> => {
			const jobs = this._jobs.get(controller.cron) ?? [];
			if (!jobs.length)
				return console.warn(
					`No cron job found for schedule "${controller.cron}"`,
				);

			const handlerContext = Object.assign(
				{},
				{
					controller,
					env,
				},
				ctx,
			) satisfies ScheduledExecutionContext<Env>;

			await Promise.all(
				jobs.map((handler) =>
					handler(handlerContext as ScheduledExecutionContext<Env>),
				),
			);
		};
	}
}
