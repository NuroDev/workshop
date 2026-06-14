import { Field } from '@base-ui/react/field';
import { Input as BaseInput } from '@base-ui/react/input';
import type { ComponentProps, JSX } from 'react';
import { cn } from '~/utils/cn';

export interface InputFieldProps extends ComponentProps<typeof BaseInput> {
	error?: string;
	label: string;
}

/**
 * Labeled text input with optional inline error message.
 */
export function InputField({
	className,
	error,
	label,
	...props
}: InputFieldProps): JSX.Element {
	return (
		<Field.Root invalid={!!error}>
			<Field.Label className='text-text-secondary mb-1 block text-sm font-medium'>
				{label}
			</Field.Label>

			<BaseInput
				className={cn(
					'focus-ring border-border bg-surface text-text-primary placeholder:text-text-muted w-full rounded-lg border px-3 py-2 text-sm',
					error && 'border-danger',
					className,
				)}
				{...props}
			/>
			{error && (
				<Field.Error
					className='text-danger mt-1 text-sm'
					match={true}>
					{error}
				</Field.Error>
			)}
		</Field.Root>
	);
}
