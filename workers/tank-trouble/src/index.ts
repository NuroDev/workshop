import { TankRoom } from '~/durable-objects/tank-room';
import { app } from '~/router';

export { TankRoom };

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
