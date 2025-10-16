type ScheduleHandler<E> = (
	context: ExecutionContext & {
		controller: ScheduledController;
		env: E;
	},
) => void | Promise<void>;

export const defineScheduledTask = <E = Env>(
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
