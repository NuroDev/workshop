import {
	CELL_SIZE,
	MAZE_COLS,
	MAZE_ROWS,
	TANK_RADIUS,
	WALL_THICKNESS,
} from '~/game/constants';
import type { BulletSnapshot, Maze, Player, TankSnapshot } from '~/shared/protocol';

const WORLD_WIDTH = MAZE_COLS * CELL_SIZE;
const WORLD_HEIGHT = MAZE_ROWS * CELL_SIZE;

/** Render lags the latest snapshot by this much so there is always a pair of
 * snapshots to interpolate between. */
const INTERPOLATION_DELAY_MS = 75;

const BULLET_RENDER_RADIUS = 3.5;

interface Snapshot {
	bullets: Array<BulletSnapshot>;
	receivedAt: number;
	tanks: Array<TankSnapshot>;
}

export interface Renderer {
	setMaze: (maze: Maze | null) => void;
	setPlayers: (players: Array<Player>) => void;
	pushSnapshot: (tanks: Array<TankSnapshot>, bullets: Array<BulletSnapshot>) => void;
	start: () => void;
	stop: () => void;
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
	const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
	return a + diff * t;
}

function findTank(tanks: Array<TankSnapshot>, id: string): TankSnapshot | undefined {
	return tanks.find((tank) => tank.id === id);
}

/**
 * Creates a canvas renderer for the fixed `576x448` world. Interpolates tank
 * and bullet positions between the two most recent server snapshots, lagged
 * by {@link INTERPOLATION_DELAY_MS} so there is always a pair to blend.
 *
 * @param canvas - The `<canvas>` element to draw into.
 *
 * @returns Renderer controls.
 */
export function createRenderer(canvas: HTMLCanvasElement): Renderer {
	const context = canvas.getContext('2d');
	if (!context) throw new Error('2d canvas context unavailable');

	let maze: Maze | null = null;
	let players: Array<Player> = [];
	let snapshots: Array<Snapshot> = [];
	let frameHandle: number | null = null;

	function resize(): void {
		const dpr = window.devicePixelRatio || 1;
		canvas.width = WORLD_WIDTH * dpr;
		canvas.height = WORLD_HEIGHT * dpr;
		canvas.style.width = `${WORLD_WIDTH}px`;
		canvas.style.height = `${WORLD_HEIGHT}px`;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
	}

	function drawMaze(): void {
		if (!maze) return;
		context.strokeStyle = '#27272a';
		context.lineWidth = WALL_THICKNESS;
		context.lineCap = 'square';

		for (let r = 0; r < maze.hWalls.length; r++) {
			const row = maze.hWalls[r];
			if (!row) continue;
			for (let c = 0; c < row.length; c++) {
				if (row[c] !== 1) continue;
				context.beginPath();
				context.moveTo(c * CELL_SIZE, r * CELL_SIZE);
				context.lineTo((c + 1) * CELL_SIZE, r * CELL_SIZE);
				context.stroke();
			}
		}

		for (let r = 0; r < maze.vWalls.length; r++) {
			const row = maze.vWalls[r];
			if (!row) continue;
			for (let c = 0; c < row.length; c++) {
				if (row[c] !== 1) continue;
				context.beginPath();
				context.moveTo(c * CELL_SIZE, r * CELL_SIZE);
				context.lineTo(c * CELL_SIZE, (r + 1) * CELL_SIZE);
				context.stroke();
			}
		}
	}

	function drawTank(tank: {
		color: string;
		heading: number;
		x: number;
		y: number;
	}): void {
		context.save();
		context.translate(tank.x, tank.y);
		context.rotate(tank.heading);
		context.fillStyle = tank.color;
		context.beginPath();
		context.arc(0, 0, TANK_RADIUS, 0, Math.PI * 2);
		context.fill();
		context.strokeStyle = '#09090b';
		context.lineWidth = 3;
		context.beginPath();
		context.moveTo(0, 0);
		context.lineTo(TANK_RADIUS + 10, 0);
		context.stroke();
		context.restore();
	}

	function drawBullet(x: number, y: number): void {
		context.fillStyle = '#09090b';
		context.beginPath();
		context.arc(x, y, BULLET_RENDER_RADIUS, 0, Math.PI * 2);
		context.fill();
	}

	function draw(): void {
		context.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
		drawMaze();

		const renderAt = Date.now() - INTERPOLATION_DELAY_MS;
		while (snapshots.length > 2 && (snapshots[1]?.receivedAt ?? 0) <= renderAt) {
			snapshots.shift();
		}

		const from = snapshots[0];
		const to = snapshots[1] ?? snapshots[0];
		if (!from || !to) return;

		const span = to.receivedAt - from.receivedAt;
		const t =
			span > 0 ? Math.min(1, Math.max(0, (renderAt - from.receivedAt) / span)) : 1;

		for (const tank of to.tanks) {
			if (!tank.alive) continue;
			const previous = findTank(from.tanks, tank.id) ?? tank;
			const x = lerp(previous.x, tank.x, t);
			const y = lerp(previous.y, tank.y, t);
			const heading = lerpAngle(previous.heading, tank.heading, t);
			const color =
				players.find((player) => player.id === tank.id)?.color ?? '#71717a';
			drawTank({ color, heading, x, y });
		}

		for (const bullet of to.bullets) {
			const previous =
				from.bullets.find((entry) => entry.id === bullet.id) ?? bullet;
			drawBullet(lerp(previous.x, bullet.x, t), lerp(previous.y, bullet.y, t));
		}
	}

	function loop(): void {
		draw();
		frameHandle = requestAnimationFrame(loop);
	}

	window.addEventListener('resize', resize);
	resize();

	return {
		pushSnapshot(tanks, bullets) {
			snapshots.push({ bullets, receivedAt: Date.now(), tanks });
			if (snapshots.length > 8) snapshots.shift();
		},
		setMaze(nextMaze) {
			maze = nextMaze;
			snapshots = [];
		},
		setPlayers(nextPlayers) {
			players = nextPlayers;
		},
		start() {
			if (frameHandle !== null) return;
			loop();
		},
		stop() {
			if (frameHandle !== null) cancelAnimationFrame(frameHandle);
			frameHandle = null;
		},
	};
}
