import { useNavigate } from '@tanstack/react-router';
import { useHotkeys } from 'react-hotkeys-hook';

interface UseGlobalKeybindingsOptions {
	enabled: boolean;
}

/**
 * Registers global app keyboard shortcuts.
 */
export function useGlobalKeybindings({ enabled }: UseGlobalKeybindingsOptions): void {
	const navigate = useNavigate();

	useHotkeys(
		's',
		() => {
			void navigate({
				to: '/settings',
			});
		},
		{
			enabled,
			preventDefault: true,
		},
	);
}
