import type { StagedRelease } from '#/schemas/staged-release.schema.ts';
import type { TrackedRelease } from '#/schemas/tracked-release.schema.ts';

/**
 * Builds a staged version the way npm lists it.
 */
export function buildRelease(options: Partial<StagedRelease> = {}): StagedRelease {
	return {
		actor: 'nurodev',
		actorType: 'user',
		createdAt: '2026-12-30T09:00:00.000Z',
		id: 'stage-1',
		packageName: '@nurodev/vlr-gg',
		shasum: 'da39a3ee5e6b4b0d3255bfef95601890afd80709',
		status: 'staged',
		tag: 'latest',
		version: '1.2.0',
		...options,
	};
}

/**
 * Builds an entry of the tracked list.
 */
export function buildTracked(
	phase: TrackedRelease['phase'],
	options: Partial<StagedRelease> = {},
): TrackedRelease {
	return {
		phase,
		release: buildRelease(options),
	};
}
