import type { JSX } from 'astro/jsx-runtime';

export const ICON_PATHS = {
	'add-magic': '/icons/add-magic.svg',
	antenna: '/icons/antenna.svg',
	box: '/icons/box.svg',
	cake: '/icons/cake.svg',
	cloud: '/icons/cloud.svg',
	'code-pull-request': '/icons/code-pull-request.svg',
	database: '/icons/database.svg',
	fire: '/icons/fire.svg',
	hammer: '/icons/hammer.svg',
	industry: '/icons/industry.svg',
	markdown: '/icons/markdown.svg',
	'moon-stars': '/icons/moon-stars.svg',
	'music-note-sparkle': '/icons/music-note-sparkle.svg',
	plant: '/icons/plant.svg',
	robot: '/icons/robot.svg',
	rocket: '/icons/rocket.svg',
	server: '/icons/server.svg',
	shapes: '/icons/shapes.svg',
	sun: '/icons/sun.svg',
	'tree-palm': '/icons/tree-palm.svg',
	'volume-up': '/icons/volume-up.svg',
	'volume-xmark': '/icons/volume-xmark.svg',
	'wrench-screwdriver': '/icons/wrench-screwdriver.svg',
} as const;

export type IconName = keyof typeof ICON_PATHS;

const CONTENT_ICON_NAMES = {
	Blocks: 'shapes',
	Bot: 'robot',
	Cake: 'cake',
	Cloud: 'cloud',
	Database: 'database',
	Factory: 'industry',
	Flame: 'fire',
	Heading1: 'markdown',
	Newspaper: 'markdown',
	Package: 'box',
	Rocket: 'rocket',
	Router: 'antenna',
	Server: 'server',
	Sparkles: 'add-magic',
	Sprout: 'plant',
	TreePalm: 'tree-palm',
	Wrench: 'wrench-screwdriver',
} as const satisfies Record<string, IconName>;

interface IconProps {
	class?: string;
	name: IconName;
	title?: string;
}

/** Renders a color-inheriting mask from an individual Nucleo SVG file. */
export function Icon({ class: className, name, title }: IconProps): JSX.Element {
	const mask = `url('${ICON_PATHS[name]}') center / contain no-repeat`;

	return (
		<span
			aria-hidden={title ? undefined : true}
			aria-label={title}
			class={className}
			role={title ? 'img' : undefined}
			style={{
				WebkitMask: mask,
				backgroundColor: 'currentColor',
				mask,
			}}
			title={title}
		/>
	);
}

/** Resolves a content-configured icon name to its Nucleo asset. */
export function getContentIconName(name: string): IconName {
	const iconName = CONTENT_ICON_NAMES[name as keyof typeof CONTENT_ICON_NAMES];
	if (!iconName) throw new Error(`Unknown content icon: ${name}`);

	return iconName;
}
