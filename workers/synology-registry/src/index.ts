import { createRegistry } from '@nurodev/synology-registry';
import { createLogger } from '@nurodev/workers-utils/logger';

import { rex } from '#/packages/rex/index.ts';
import { tailscale } from '#/packages/tailscale/index.ts';

createLogger({
	category: 'synology-registry',
	loggers: {},
	lowestLevel: 'info',
});

export default createRegistry({
	packages: [rex, tailscale],
});
