import { ArrowsOut, type Icon, Minus, Plus } from '@phosphor-icons/react';
import { Panel, useReactFlow } from '@xyflow/react';

/**
 * Replacement for xyflow's built-in `<Controls>`. Three stacked square
 * buttons styled to match the settings gear in the top-right corner so the
 * canvas chrome reads as one cohesive set of corner controls.
 */
export function CanvasControls() {
	const reactFlow = useReactFlow();

	return (
		<Panel
			position='bottom-right'
			className='!m-4 flex flex-col gap-1.5'>
			<ControlButton
				label='Zoom in'
				icon={Plus}
				onClick={() => reactFlow.zoomIn()}
			/>
			<ControlButton
				label='Zoom out'
				icon={Minus}
				onClick={() => reactFlow.zoomOut()}
			/>
			<ControlButton
				label='Fit view'
				icon={ArrowsOut}
				onClick={() => reactFlow.fitView({ padding: 0.2 })}
			/>
		</Panel>
	);
}

function ControlButton({
	icon: Icon,
	label,
	onClick,
}: {
	icon: Icon;
	label: string;
	onClick: () => void;
}) {
	return (
		<button
			type='button'
			aria-label={label}
			title={label}
			onClick={onClick}
			className='flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900/80 text-neutral-300 shadow-lg backdrop-blur transition hover:border-neutral-700 hover:bg-neutral-800/80 hover:text-neutral-100'>
			<Icon className='h-4 w-4' />
		</button>
	);
}
