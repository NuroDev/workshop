export const ASSETS_FOLDER = '_design';

export const DESIGNS = {
	classic: 'DESIGN_CLASSIC',
} as const;

export type Design = keyof typeof DESIGNS;

export const DEFAULT_DESIGN: Design = 'classic';
