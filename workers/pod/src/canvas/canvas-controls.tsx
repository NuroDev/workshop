import { Button } from '@cloudflare/kumo/components/button';
import { ArrowsOut, Minus, Plus } from '@phosphor-icons/react';
import { Panel, useReactFlow } from '@xyflow/react';

/**
 * Replacement for xyflow's built-in `<Controls>` styled with Kumo Buttons so
 * the canvas chrome matches the rest of pod's UI. Wired to the same imperative
 * API (`zoomIn`, `zoomOut`, `fitView`) via `useReactFlow`.
 */
export function CanvasControls() {
	const reactFlow = useReactFlow();

	return (
		<Panel
			position='bottom-right'
			className='!m-4 flex flex-col gap-1'>
			<Button
				variant='secondary'
				shape='square'
				size='sm'
				icon={Plus}
				aria-label='Zoom in'
				onClick={() => reactFlow.zoomIn()}
			/>
			<Button
				variant='secondary'
				shape='square'
				size='sm'
				icon={Minus}
				aria-label='Zoom out'
				onClick={() => reactFlow.zoomOut()}
			/>
			<Button
				variant='secondary'
				shape='square'
				size='sm'
				icon={ArrowsOut}
				aria-label='Fit view'
				onClick={() => reactFlow.fitView({ padding: 0.2 })}
			/>
		</Panel>
	);
}
