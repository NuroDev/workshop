import { createFormHook, createFormHookContexts } from '@tanstack/react-form';
import type { JSX } from 'react';
import { InputField, type InputFieldProps } from '~/components/ui/input';

const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

type FormInputFieldProps = Omit<
	InputFieldProps,
	'error' | 'onBlur' | 'onChange' | 'value'
>;

function FormInputField({ label, ...props }: FormInputFieldProps): JSX.Element {
	const field = useFieldContext<string>();
	return (
		<InputField
			error={
				field.state.meta.errors[0]
					? typeof field.state.meta.errors[0] === 'string'
						? field.state.meta.errors[0]
						: (field.state.meta.errors[0] as { message?: string }).message
					: undefined
			}
			label={label}
			onBlur={field.handleBlur}
			onChange={(e) => field.handleChange(e.target.value)}
			value={field.state.value}
			{...props}
		/>
	);
}

export const { useAppForm } = createFormHook({
	fieldComponents: { FormInputField },
	fieldContext,
	formComponents: {},
	formContext,
});
