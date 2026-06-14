import { OTPFieldPreview as OTPField } from '@base-ui/react/otp-field';
import type { JSX } from 'react';
import { cn } from '~/utils/cn';

interface OtpFieldInputProps {
	autoFocus?: boolean;
	error?: string;
	label: string;
	length?: number;
	onComplete?: (value: string) => void;
	onChange?: (value: string) => void;
	value?: string;
}

/**
 * Labeled segmented one-time-code input with optional error message.
 */
export function OtpFieldInput({
	autoFocus,
	error,
	label,
	length = 6,
	onComplete,
	onChange,
	value,
}: OtpFieldInputProps): JSX.Element {
	return (
		<div className='space-y-1'>
			<label className='text-text-secondary mb-1 block text-sm font-medium'>
				{label}
			</label>

			<OTPField.Root
				autoComplete='one-time-code'
				length={length}
				onValueChange={onChange}
				onValueComplete={onComplete}
				validationType='numeric'
				value={value}>
				<div className='flex items-center gap-2'>
					{Array.from({ length }, (_, i) => (
						<OTPField.Input
							autoFocus={autoFocus && i === 0}
							className={cn(
								'focus-ring border-border bg-surface text-text-primary flex size-10 items-center justify-center rounded-lg border text-center text-sm font-medium tabular-nums',
								error && 'border-danger',
							)}
							key={i}
						/>
					))}
				</div>
			</OTPField.Root>

			{error && <p className='text-danger mt-1 text-sm'>{error}</p>}
		</div>
	);
}
