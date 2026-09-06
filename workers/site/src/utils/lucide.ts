import {
	Blocks,
	Bot,
	Cake,
	Cloud,
	Database,
	Factory,
	Flame,
	Heading1,
	Newspaper,
	Package,
	Rocket,
	Router,
	Server,
	Sparkles,
	Sprout,
	TreePalm,
	Wrench,
} from 'lucide-preact';
import type { LucideIcon } from 'lucide-preact';

const LUCIDE_ICONS: Record<string, LucideIcon> = {
	Blocks,
	Bot,
	Cake,
	Cloud,
	Database,
	Factory,
	Flame,
	Heading1,
	Newspaper,
	Package,
	Rocket,
	Router,
	Server,
	Sparkles,
	Sprout,
	TreePalm,
	Wrench,
};

/**
 * Gets a statically imported Lucide icon by its content-configured name.
 */
export function getLucideIcon(name: string): LucideIcon {
	const icon = LUCIDE_ICONS[name];
	if (!icon) throw new Error(`Unknown Lucide icon: ${name}`);

	return icon;
}
