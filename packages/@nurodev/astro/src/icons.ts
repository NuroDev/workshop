import type { SvgComponent } from 'astro/types';

const modules = import.meta.glob<SvgComponent>('#/icons/*.svg', {
	eager: true,
	import: 'default',
});

export const icons = Object.fromEntries(
	Object.entries(modules).map(([path, icon]) => [
		path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
		icon,
	]),
);
