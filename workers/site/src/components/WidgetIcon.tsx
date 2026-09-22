import type { JSX } from 'astro/jsx-runtime';
import type { LucideIcon } from 'lucide-preact';
import { useLayoutEffect, useState } from 'preact/hooks';

interface WidgetIconProps {
	crossOrigin?: 'anonymous';
	icon: LucideIcon;
	imageAlt: string;
	imageSrc?: string;
}

/** Crossfade the fallback icon and the latest available widget image. */
export function WidgetIcon({
	crossOrigin,
	icon: Icon,
	imageAlt,
	imageSrc,
}: WidgetIconProps): JSX.Element {
	const [lastImage, setLastImage] = useState<{ alt: string; src: string } | null>(
		imageSrc ? { alt: imageAlt, src: imageSrc } : null,
	);
	useLayoutEffect(() => {
		if (imageSrc) setLastImage({ alt: imageAlt, src: imageSrc });
	}, [imageAlt, imageSrc]);
	const shownImage = imageSrc ? { alt: imageAlt, src: imageSrc } : lastImage;

	return (
		<div
			class='group relative flex h-16 w-16 shrink-0 items-center justify-center border-r border-gray-200 dark:border-gray-800'
			data-active={Boolean(imageSrc)}>
			<Icon
				aria-hidden={true}
				class='h-6 w-6 transform-gpu text-gray-400 transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform] group-data-[active=true]:scale-85 group-data-[active=true]:opacity-0 motion-reduce:transition-none dark:text-gray-200'
			/>
			<img
				alt={shownImage?.alt ?? ''}
				aria-hidden={!imageSrc}
				class='absolute h-10 w-10 scale-85 transform-gpu opacity-0 transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform] group-data-[active=true]:scale-100 group-data-[active=true]:opacity-100 motion-reduce:transition-none'
				crossorigin={crossOrigin}
				referrerpolicy='no-referrer'
				src={shownImage?.src}
			/>
		</div>
	);
}
