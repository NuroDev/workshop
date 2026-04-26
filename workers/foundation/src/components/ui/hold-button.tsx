import {
	type JSX,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from 'react';
import { cn } from '~/utils/cn';

type Variant = 'danger' | 'primary';

interface VariantTokens {
	base: string;
	fill: string;
	foreground: string;
	track: string;
}

const VARIANTS = {
	danger: {
		base: 'var(--color-danger)',
		fill: 'bg-danger',
		foreground: 'var(--color-danger-foreground)',
		track: 'border-danger not-disabled:hover:bg-danger/10',
	},
	primary: {
		base: 'var(--color-accent)',
		fill: 'bg-accent',
		foreground: 'var(--color-accent-foreground)',
		track: 'border-accent not-disabled:hover:bg-accent/10',
	},
} satisfies Record<Variant, VariantTokens>;

const DEFAULT_DURATION_MS = 1_500;
const RECEDE_DURATION_MS = 300;

interface HoldButtonProps {
	ariaLabel?: string;
	children: ReactNode;
	className?: string;
	disabled?: boolean;
	durationMs?: number;
	onConfirm: () => void | Promise<void>;
	variant?: Variant;
}

/**
 * Press-and-hold confirmation button. The user must keep the button pressed
 * for the full `durationMs` fill before `onConfirm` fires. Releasing before
 * the fill completes smoothly recedes the progress back to zero over
 * {@link RECEDE_DURATION_MS}.
 *
 * While `onConfirm` is in-flight the button shows a centered loading spinner
 * and stays locked — no further presses do anything. Use an artificial delay
 * on the server if you want a visible "processing" window before the action
 * completes.
 *
 * Keyboard: hold Space or Enter identically.
 */
export function HoldButton({
	ariaLabel,
	children,
	className,
	disabled = false,
	durationMs = DEFAULT_DURATION_MS,
	onConfirm,
	variant = 'primary',
}: HoldButtonProps): JSX.Element {
	const animFromRef = useRef<number>(0);
	const animStartRef = useRef<number | null>(null);
	const firedRef = useRef<boolean>(false);
	const frameRef = useRef<number | null>(null);
	const mountedRef = useRef<boolean>(true);
	const progressRef = useRef<number>(0);

	const [loading, setLoading] = useState<boolean>(false);
	const [progress, setProgress] = useState<number>(0);

	const applyProgress = useCallback((value: number): void => {
		progressRef.current = value;
		setProgress(value);
	}, []);

	const stopFrame = useCallback((): void => {
		if (frameRef.current !== null) {
			cancelAnimationFrame(frameRef.current);
			frameRef.current = null;
		}

		animStartRef.current = null;
	}, []);

	const fire = useCallback(async (): Promise<void> => {
		if (firedRef.current) return;

		firedRef.current = true;
		setLoading(true);

		try {
			await onConfirm();
		} finally {
			if (mountedRef.current) setLoading(false);
		}
	}, [onConfirm]);

	const fillTick = useCallback(
		(timestamp: number): void => {
			if (animStartRef.current === null) animStartRef.current = timestamp;

			const elapsed = timestamp - animStartRef.current;
			const ratio = Math.min(animFromRef.current + elapsed / durationMs, 1);
			applyProgress(ratio);

			if (ratio >= 1) {
				frameRef.current = null;
				animStartRef.current = null;
				void fire();
				return;
			}

			frameRef.current = requestAnimationFrame(fillTick);
		},
		[applyProgress, durationMs, fire],
	);

	const recedeTick = useCallback(
		(timestamp: number): void => {
			if (animStartRef.current === null) animStartRef.current = timestamp;

			const elapsed = timestamp - animStartRef.current;
			const delta = elapsed / RECEDE_DURATION_MS;
			const next = Math.max(animFromRef.current - delta, 0);
			applyProgress(next);

			if (next <= 0) {
				frameRef.current = null;
				animStartRef.current = null;
				return;
			}

			frameRef.current = requestAnimationFrame(recedeTick);
		},
		[applyProgress],
	);

	const begin = useCallback((): void => {
		if (disabled || firedRef.current || loading) return;

		stopFrame();
		animFromRef.current = progressRef.current;
		frameRef.current = requestAnimationFrame(fillTick);
	}, [disabled, fillTick, loading, stopFrame]);

	const release = useCallback((): void => {
		if (firedRef.current || loading) return;

		if (progressRef.current <= 0) {
			stopFrame();
			return;
		}

		stopFrame();
		animFromRef.current = progressRef.current;
		frameRef.current = requestAnimationFrame(recedeTick);
	}, [loading, recedeTick, stopFrame]);

	useEffect(
		() => () => {
			mountedRef.current = false;
			stopFrame();
		},
		[stopFrame],
	);

	function handlePointerDown(event: PointerEvent<HTMLButtonElement>): void {
		if (disabled) return;

		event.currentTarget.setPointerCapture(event.pointerId);
		begin();
	}

	function handlePointerUp(event: PointerEvent<HTMLButtonElement>): void {
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}

		release();
	}

	function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		if (disabled) return;

		if (event.repeat) return;

		if (event.key !== ' ' && event.key !== 'Enter') return;

		event.preventDefault();
		begin();
	}

	function handleKeyUp(event: KeyboardEvent<HTMLButtonElement>): void {
		if (event.key !== ' ' && event.key !== 'Enter') return;

		release();
	}

	const tokens = VARIANTS[variant];
	const stop = `${progress * 100}%`;

	return (
		<button
			aria-busy={loading}
			aria-label={ariaLabel}
			className={cn(
				'focus-ring bg-surface relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-lg border px-4 py-2 text-sm font-medium select-none disabled:cursor-not-allowed disabled:opacity-50',
				tokens.track,
				className,
			)}
			disabled={disabled || loading}
			onBlur={release}
			onKeyDown={handleKeyDown}
			onKeyUp={handleKeyUp}
			onPointerCancel={release}
			onPointerDown={handlePointerDown}
			onPointerLeave={release}
			onPointerUp={handlePointerUp}
			type='button'>
			<span
				aria-hidden='true'
				className={cn(
					'pointer-events-none absolute inset-y-0 left-0',
					tokens.fill,
				)}
				style={{ width: stop }}
			/>

			{/* Invisible spacer: reserves space so the button sizes to its text. */}
			<span className='invisible'>{children}</span>

			{loading ? (
				<span
					aria-hidden='true'
					className='absolute inset-0 flex items-center justify-center'
					style={{ color: tokens.foreground }}>
					<span className='h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent' />
				</span>
			) : (
				/* Gradient-clipped text layer. Spans the full button so the gradient
				   stop is in the same coordinate space as the fill bar — the text
				   transitions exactly when the fill edge crosses each glyph. */
				<span
					aria-hidden='true'
					className='pointer-events-none absolute inset-0 flex items-center justify-center bg-clip-text text-transparent'
					style={{
						backgroundImage: `linear-gradient(to right, ${tokens.foreground} 0%, ${tokens.foreground} ${stop}, ${tokens.base} ${stop}, ${tokens.base} 100%)`,
					}}>
					{children}
				</span>
			)}
		</button>
	);
}
