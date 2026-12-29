export const ASSETS_FOLDER = '_design';

export const DESIGNS = {
	classic: 'DESIGN_CLASSIC',
} as const;

export type Design = keyof typeof DESIGNS;

export const DEFAULT_DESIGN: Design = 'classic';

/**
 * Gets the folder that a design must build its assets into, for `build.assets` in its
 * Astro config. The gateway routes a request for an asset by this path.
 */
export function getAssetsPath(design: Design): string {
	return `${ASSETS_FOLDER}/${design}`;
}
