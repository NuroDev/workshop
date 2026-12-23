import type { RegistryPackage } from '#/lib/package.ts';
import { rex } from '#/packages/rex/index.ts';
import { tailscale } from '#/packages/tailscale/index.ts';

export const PACKAGES: ReadonlyArray<RegistryPackage> = [tailscale, rex];
