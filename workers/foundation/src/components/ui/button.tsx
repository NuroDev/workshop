import { Button as BaseButton } from '@base-ui/react/button';
import type { ComponentProps, JSX } from 'react';
import { cn } from '~/utils/cn';

type Variant = 'danger' | 'ghost' | 'primary' | 'secondary';
type Size = 'lg' | 'md' | 'sm';

const VARIANT_CLASSES = {
	danger: 'bg-danger text-danger-foreground not-disabled:hover:bg-danger/75',
	ghost: 'not-disabled:hover:bg-surface-secondary text-text-secondary not-disabled:hover:text-text-primary',
	primary: 'bg-accent text-accent-foreground not-disabled:hover:bg-accent-hover',
	secondary:
		'border border-border bg-surface text-text-primary not-disabled:hover:bg-surface-secondary',
} satisfies Record<Variant, string>;

const SIZE_CLASSES = {
	lg: 'px-6 py-3 text-base',
	md: 'px-4 py-2 text-sm',
	sm: 'px-3 py-1.5 text-xs',
} satisfies Record<Size, string>;

interface ButtonProps extends ComponentProps<typeof BaseButton> {
	size?: Size;
	variant?: Variant;
}

/**
 * Styled button supporting variant and size, wrapping Base UI's Button.
 */
export function Button({
	className,
	size = 'md',
	variant = 'primary',
	...props
}: ButtonProps): JSX.Element {
	return (
		<BaseButton
			className={cn(
				'focus-ring inline-flex cursor-pointer items-center justify-center rounded-lg font-medium disabled:cursor-not-allowed disabled:opacity-50',
				VARIANT_CLASSES[variant],
				SIZE_CLASSES[size],
				className,
			)}
			{...props}
		/>
	);
}
