import type { RegistryPackage } from '#/lib/package.ts';
import { tailscale } from '#/packages/tailscale/index.ts';

/**
 * Every package the registry serves, in the order of the catalog.
 */
export const PACKAGES: ReadonlyArray<RegistryPackage> = [tailscale];
