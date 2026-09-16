import type { JSX } from 'react';
import { InputField } from '~/components/ui/input';

interface OtpFieldInputProps {
	autoFocus?: boolean;
	error?: string;
	label: string;
	length?: number;
	onChange?: (value: string) => void;
	value?: string;
}

/**
 * Labeled numeric one-time-code input with optional error message.
 */
export function OtpFieldInput({
	autoFocus,
	error,
	label,
	length = 6,
	onChange,
	value,
}: OtpFieldInputProps): JSX.Element {
	// TODO(@nurodev): Restore Base UI's OTPField once password-manager autofill no longer fills a single slot with the entire code.
	return (
		<InputField
			autoComplete='one-time-code'
			autoFocus={autoFocus}
			error={error}
			inputMode='numeric'
			label={label}
			maxLength={length}
			onChange={(event) =>
				onChange?.(event.target.value.replace(/\D/g, '').slice(0, length))
			}
			pattern={`[0-9]{${length}}`}
			value={value}
		/>
	);
}
