import type { JSX } from 'astro/jsx-runtime';
import { cn } from 'cnfast';

export interface CardProps {
	children: JSX.Element;
	title: string;
	id: string;
}

/** Widget section shared by the building and music presence views. */
export function Card({ children, id, title }: CardProps): JSX.Element {
	return (
		<section
			aria-label={title}
			class={cn(
				'flex min-h-16 min-w-0 items-center',
				id === 'building' &&
					'border-b border-gray-200 sm:border-r sm:border-b-0 dark:border-gray-800',
			)}
			id={id}>
			{children}
		</section>
	);
}
