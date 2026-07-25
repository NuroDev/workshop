export { SeatWatchWorkflow } from '~/workflows/seat-watch';

export default {
	// The worker has no public surface: discovery is cron-driven via the
	// `SEAT_WATCH` workflow binding, and `workers_dev` is off. The handler exists
	// only because a Worker needs one.
	fetch: () => new Response('Not found', { status: 404 }),
} satisfies ExportedHandler<Env>;
