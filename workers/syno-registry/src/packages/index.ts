import type { RegistryPackage } from '#/lib/package.ts';
import { tailscale } from '#/packages/tailscale/index.ts';

export const PACKAGES: ReadonlyArray<RegistryPackage> = [tailscale];
