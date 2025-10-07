type ScheduleHandler<E> = (
	context: ExecutionContext & {
		controller: ScheduledController;
		env: E;
	},
) => void | Promise<void>;

export class ScheduleController<E = Env> {
	private _jobs: Array<{
		handler: ScheduleHandler<E>;
		schedule: string;
	}> = [];

	cron = (schedule: string, handler: ScheduleHandler<E>): this => {
		this._jobs.push({ handler, schedule });
		return this;
	};

	scheduled = async (
		controller: ScheduledController,
		env: E,
		ctx: ExecutionContext,
	): Promise<void> => {
		const jobs = this._jobs.filter((job) => job.schedule === controller.cron);
		if (!jobs.length)
			return console.warn(`No cron job found for schedule "${controller.cron}"`);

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
