import { createRegistry } from '@nurodev/synology-registry';

import { rex } from '#/packages/rex/index.ts';
import { tailscale } from '#/packages/tailscale/index.ts';

export default createRegistry({
	packages: [rex, tailscale],
});
