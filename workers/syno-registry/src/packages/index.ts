import type { RegistryPackage } from '#/lib/package.ts';
import { rex } from '#/packages/rex/index.ts';
import { tailscale } from '#/packages/tailscale/index.ts';

/**
 * Every package this registry serves, in catalog order. To add one, describe
 * it as a {@link RegistryPackage} in `#/packages/<id>/index.ts` and list it
 * here.
 */
export const PACKAGES: ReadonlyArray<RegistryPackage> = [tailscale, rex];
