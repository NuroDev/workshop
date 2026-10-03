import { Select as BaseSelect } from '@base-ui/react/select';
import type { JSX } from 'react';

import ChevronDownIcon from '#assets/icons/monitor.svg?react';

interface SelectOption {
	label: string;
	value: string;
}

interface SelectProps {
	label?: string;
	onValueChange?: (value: string | null) => void;
	options: Array<SelectOption>;
	value?: string;
}

/**
 * Labeled dropdown select built on Base UI's Select.
 */
export function Select({
	label,
	onValueChange,
	options,
	value,
}: SelectProps): JSX.Element {
	return (
		<div>
			{label && (
				<label className='text-text-secondary mb-1 block text-sm font-medium'>
					{label}
				</label>
			)}
			<BaseSelect.Root
				onValueChange={onValueChange}
				value={value}>
				<BaseSelect.Trigger className='focus-ring border-border bg-surface text-text-primary hover:bg-surface-secondary inline-flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm'>
					<BaseSelect.Value />
					<BaseSelect.Icon className='text-text-muted'>
						<ChevronDownIcon />
					</BaseSelect.Icon>
				</BaseSelect.Trigger>
				<BaseSelect.Portal>
					<BaseSelect.Positioner>
						<BaseSelect.Popup className='border-border bg-surface rounded-lg border p-1 shadow-lg'>
							{options.map((option) => (
								<BaseSelect.Item
									className='text-text-primary data-highlighted:bg-surface-secondary cursor-pointer rounded-md px-3 py-2 text-sm'
									key={option.value}
									value={option.value}>
									<BaseSelect.ItemText>
										{option.label}
									</BaseSelect.ItemText>
									<BaseSelect.ItemIndicator className='text-accent ml-auto'>
										&#10003;
									</BaseSelect.ItemIndicator>
								</BaseSelect.Item>
							))}
						</BaseSelect.Popup>
					</BaseSelect.Positioner>
				</BaseSelect.Portal>
			</BaseSelect.Root>
		</div>
	);
}
